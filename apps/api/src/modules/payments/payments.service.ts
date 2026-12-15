import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { createHash, randomUUID } from 'node:crypto';
import midtransClientDefault from 'midtrans-client';
import type { ReadDocument } from '../../common/utils/read-document.js';
import { pembayaranSukses } from '../../telemetry/business-metrics.js';
type SnapInstance = {
  httpClient: { http_client: { defaults: { timeout: number } } };
  createTransaction: (
    payload: Record<string, unknown>,
  ) => Promise<{ token?: string; redirect_url?: string }>;
};
type MidtransStatusResponse = {
  status_code?: string;
  transaction_status?: string;
  fraud_status?: string;
  gross_amount?: string;
  payment_type?: string;
};
const midtransClient = midtransClientDefault as unknown as {
  Snap: new (opts: {
    isProduction: boolean;
    serverKey: string;
    clientKey?: string;
  }) => SnapInstance;
};
import {
  EarningsLedger,
  EarningsLedgerDocument,
  Transaction,
  TransactionDocument,
} from './payment.schema.js';
import { Course, CourseDocument } from '../courses/course.schema.js';
import { EnrollmentsService } from '../enrollments/enrollments.service.js';
import { InvoicesService } from '../invoices/invoices.service.js';
import {
  canTransitionPayment,
  midtransStatus,
  verifyMidtransSignature,
} from '../../common/payments/midtrans.utils.js';
import { UsersService } from '../users/users.service.js';
import { CoursesService } from '../courses/courses.service.js';
import { CouponsService } from '../coupons/coupons.service.js';
import type {
  CreatePaymentInput,
  ListPaymentsQuery,
  PaymentWebhookInput,
} from './payments.schemas.js';

export interface CreatePaymentResult {
  settled?: boolean;
  orderId: string;
  token: string | null;
  redirectUrl: string | null;
  mock: boolean;
  grossAmount: number;
  discountAmount: number;
}

export interface PaymentDto {
  id: string;
  userId: string;
  user?: { id: string; name: string; email: string };
  courseId: string;
  courseTitle?: string;
  mentorId: string;
  orderId: string;
  grossAmount: number;
  couponCode?: string;
  discountAmount: number;
  status: string;
  /** Settlement saja: true berarti enrollment/ledger belum selesai dibuat. */
  fulfillmentPending?: boolean;
  snapToken?: string;
  redirectUrl?: string;
  paymentType?: string;
  settledAt?: Date;
  createdAt?: Date;
  invoiceNumber?: string;
}

/** Transaksi untuk dibaca (lean) — payload webhook besar ikut dikecualikan dari query list. */
type TxnRead = ReadDocument<TransactionDocument>;

export function toPaymentDto(
  doc: TxnRead,
  extras: Partial<PaymentDto> = {},
): PaymentDto {
  return {
    id: String(doc._id),
    userId: doc.userId,
    courseId: doc.courseId,
    mentorId: doc.mentorId,
    orderId: doc.orderId,
    grossAmount: doc.grossAmount,
    couponCode: doc.couponCode || undefined,
    discountAmount: doc.discountAmount ?? 0,
    status: doc.status as string,
    fulfillmentPending:
      doc.status === 'settlement' && Boolean(doc.fulfillmentPending),
    snapToken: doc.snapToken || undefined,
    redirectUrl: doc.redirectUrl || undefined,
    paymentType: doc.paymentType || undefined,
    settledAt: doc.settledAt,
    createdAt: doc.createdAt,
    ...extras,
  };
}

@Injectable()
export class PaymentsService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(PaymentsService.name);
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;

  constructor(
    @InjectModel(Transaction.name)
    private readonly transactionModel: Model<TransactionDocument>,
    @InjectModel(EarningsLedger.name)
    private readonly ledgerModel: Model<EarningsLedgerDocument>,
    @InjectModel(Course.name)
    private readonly courseModel: Model<CourseDocument>,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly coursesService: CoursesService,
    private readonly usersService: UsersService,
    private readonly invoices: InvoicesService,
    private readonly couponsService: CouponsService,
    private readonly config: ConfigService,
  ) {}

  private get serverKey(): string {
    return this.config.get<string>('payments.serverKey') ?? '';
  }

  private get gatewayConfigured(): boolean {
    return (
      this.serverKey.length > 0 &&
      !this.config.get<boolean>('payments.mockEnabled')
    );
  }

  onApplicationBootstrap(): void {
    this.scheduleReconcile(15_000);
  }

  onModuleDestroy(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
  }

  /** Job rekonsiliasi berkala: sinkronkan transaksi pending yang webhook-nya terlewat. */
  private scheduleReconcile(delay: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      void this.reconcilePending()
        .catch(() =>
          this.logger.warn('Rekonsiliasi pembayaran gagal; dicoba ulang'),
        )
        .finally(() => this.scheduleReconcile(60_000));
    }, delay);
    this.timer.unref();
  }

  async create(
    userId: string,
    input: CreatePaymentInput,
  ): Promise<CreatePaymentResult> {
    const course = await this.coursesService.findById(input.courseId);
    if (!course || course.status !== 'published')
      throw new NotFoundException('Course tidak ditemukan');
    if (course.price <= 0)
      throw new BadRequestException('Course gratis, cukup enroll langsung');
    try {
      await this.enrollmentsService.loadEnrollment(userId, input.courseId);
      throw new ConflictException('Anda sudah terdaftar di course ini');
    } catch (e) {
      if (e instanceof ConflictException) throw e;
    }
    const coupon = input.couponCode
      ? await this.couponsService.validateForUse(
          input.couponCode,
          course.price,
          String(course._id),
        )
      : null;
    const finalPrice = coupon ? coupon.finalPrice : course.price;
    const orderId = `lms-${String(course._id).slice(-6)}-${userId.slice(-6)}-${Date.now()}`;
    let snapToken: string | null = null;
    let redirectUrl: string | null = null;
    if (this.gatewayConfigured && finalPrice > 0) {
      const user = await this.usersService.findById(userId);
      const snap = new midtransClient.Snap({
        isProduction: !this.config.get<boolean>('payments.isSandbox'),
        serverKey: this.serverKey,
        clientKey:
          this.config.get<string>('payments.clientKey') ?? this.serverKey,
      });
      const appUrl =
        this.config.get<string>('payments.appUrl') ?? 'http://localhost:5173';
      const expiryHours =
        Number(this.config.get<number>('payments.expiryHours') ?? 24) || 24;
      const param = {
        transaction_details: { order_id: orderId, gross_amount: finalPrice },
        customer_details: {
          first_name: user?.name ?? 'Siswa',
          email: user?.email ?? '',
        },
        // Tanpa callbacks.finish Snap akan me-redirect ke default https://example.com/
        callbacks: {
          finish: `${appUrl}/payment/finish`,
          error: `${appUrl}/payment/finish`,
          unfinish: `${appUrl}/payment/finish`,
        },
        expiry: { unit: 'hours', duration: expiryHours },
      } as unknown as Parameters<(typeof snap)['createTransaction']>[0];
      snap.httpClient.http_client.defaults.timeout = 5000;
      const rnd = await snap.createTransaction(param).catch(() => {
        throw new ServiceUnavailableException(
          'Gateway pembayaran belum dapat dihubungi. Coba lagi.',
        );
      });
      snapToken = rnd.token ?? null;
      redirectUrl = rnd.redirect_url ?? null;
    }
    const transaction = await this.transactionModel.create({
      userId,
      courseId: String(course._id),
      mentorId: course.mentorId,
      orderId,
      grossAmount: finalPrice,
      couponCode: input.couponCode?.toUpperCase() ?? '',
      discountAmount: coupon?.discountAmount ?? 0,
      status: finalPrice === 0 ? 'settlement' : 'pending',
      ...(finalPrice === 0
        ? {
            paymentType: 'coupon',
            settledAt: new Date(),
            fulfillmentPending: true,
          }
        : {}),
      snapToken: snapToken ?? '',
      redirectUrl: redirectUrl ?? '',
    });
    if (finalPrice === 0) await this.completeSettlement(transaction);
    return {
      settled: finalPrice === 0,
      orderId,
      token: snapToken,
      redirectUrl,
      mock: !this.gatewayConfigured,
      grossAmount: finalPrice,
      discountAmount: coupon?.discountAmount ?? 0,
    };
  }

  async handleWebhook(
    body: PaymentWebhookInput,
  ): Promise<{ handled: boolean; reason?: string }> {
    const valid = this.verifySignature(body);
    if (!valid) throw new ForbiddenException('Signature webhook tidak valid');
    const txn = await this.transactionModel
      .findOne({ orderId: body.order_id })
      .lean()
      .exec();
    if (!txn) return { handled: false, reason: 'order tidak dikenal' };
    if (
      !/^\d+(?:\.\d{1,2})?$/.test(body.gross_amount) ||
      Number(body.gross_amount) !== txn.grossAmount
    )
      throw new BadRequestException('Nominal pembayaran tidak sesuai pesanan');
    return this.applyNotification(txn, body);
  }

  /** Terapkan status Midtrans ke transaksi + jalankan fulfillment saat settlement. */
  private async applyNotification(
    txn: TxnRead,
    body: PaymentWebhookInput,
  ): Promise<{ handled: boolean; reason?: string }> {
    const mapped = midtransStatus(body);
    if (!mapped)
      return {
        handled: false,
        reason: `status ${body.transaction_status} diabaikan`,
      };
    if (txn.status === 'settlement' && mapped === 'settlement') {
      await this.completeSettlement(txn);
    } else if (canTransitionPayment(txn.status, mapped)) {
      const updated = await this.transactionModel
        .findOneAndUpdate(
          { _id: txn._id, status: txn.status },
          {
            $set: {
              status: mapped,
              paymentType: body.payment_type ?? txn.paymentType,
              webhookPayload: body,
              ...(mapped === 'settlement'
                ? {
                    settledAt: txn.settledAt ?? new Date(),
                    fulfillmentPending: true,
                  }
                : {}),
            },
          },
          { returnDocument: 'after' },
        )
        .exec();
      if (!updated)
        throw new ServiceUnavailableException(
          'Status sedang diperbarui; ulangi notifikasi',
        );
      if (mapped === 'settlement') {
        pembayaranSukses.add(1, { gateway: 'midtrans' });
        await this.completeSettlement(updated);
      }
    }
    return { handled: true };
  }

  verifySignature(body: PaymentWebhookInput): boolean {
    return verifyMidtransSignature(body, this.serverKey);
  }

  signatureFor(orderId: string, statusCode: string, gross: string): string {
    return createHash('sha512')
      .update(`${orderId}${statusCode}${gross}${this.serverKey}`)
      .digest('hex');
  }

  /**
   * Sinkronisasi berkala (jalur cadangan bila webhook Midtrans terlewat): pesanan
   * pending ditanyakan ke Midtrans, dan settlement yang fulfillment-nya gagal
   * di tengah jalan dicoba ulang. Mode mock: cukup kedaluwarsa sesuai batas waktu.
   */
  private async reconcilePending(): Promise<void> {
    // Jeda awal memberi kesempatan webhook yang sedang di antre tiba lebih dulu.
    const cutoff = new Date(Date.now() - 30_000);
    const rows = await this.transactionModel
      .find({
        $or: [
          { status: 'settlement', fulfillmentPending: true },
          {
            status: 'pending',
            createdAt: { $lte: cutoff },
            // Pesanan baru ditanyakan tiap putaran; yang sudah lama tiap 15 menit.
            $or: [
              { createdAt: { $gte: new Date(Date.now() - 30 * 60_000) } },
              { lastSyncedAt: { $exists: false } },
              { lastSyncedAt: { $lte: new Date(Date.now() - 15 * 60_000) } },
            ],
          },
        ],
      })
      .sort({ createdAt: 1 })
      .limit(50)
      .select('-webhookPayload')
      .lean()
      .exec();
    for (const txn of rows)
      await this.refreshQuietly(txn as unknown as TxnRead);
  }

  /**
   * Segarkan satu transaksi dari sumber kebenarannya: Midtrans (gateway) atau
   * batas waktu (mode mock). Idempoten; dipakai job rekonsiliasi dan sinkronisasi on-demand.
   */
  private async refresh(txn: TxnRead): Promise<void> {
    if (txn.status === 'settlement') {
      if (txn.fulfillmentPending) await this.completeSettlement(txn);
      return;
    }
    if (txn.status !== 'pending') return;
    if (this.gatewayConfigured) await this.syncWithGateway(txn);
    else await this.expireIfStale(txn);
  }

  /** refresh() yang tak melempar — untuk loop latar belakang & sinkronisasi banyak pesanan. */
  private async refreshQuietly(txn: TxnRead): Promise<void> {
    try {
      await this.refresh(txn);
    } catch (error) {
      this.logger.warn(
        `Sinkronisasi ${txn.orderId} gagal: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async syncWithGateway(txn: TxnRead): Promise<void> {
    const remote = await this.fetchMidtransStatus(txn.orderId);
    await this.transactionModel
      .updateOne(
        { _id: txn._id, status: 'pending' },
        { $set: { lastSyncedAt: new Date() } },
      )
      .exec();
    // Verifikasi nominal sebelum mempercayai status dari Midtrans.
    if (
      !remote ||
      !/^\d+(?:\.\d{1,2})?$/.test(remote.gross_amount ?? '') ||
      Number(remote.gross_amount) !== txn.grossAmount
    )
      return;
    if (remote.transaction_status !== 'pending')
      await this.applyNotification(txn, remote as PaymentWebhookInput);
    else await this.expireIfStale(txn);
  }

  /** Tandai pending → expire bila sudah lewat batas waktu pembayaran. */
  private async expireIfStale(txn: TxnRead): Promise<void> {
    // Toleransi 5 menit agar tidak mendahului penutupan transaksi di sisi Midtrans.
    const age = Date.now() - new Date(txn.createdAt).getTime();
    const expiryMs =
      (Number(this.config.get<number>('payments.expiryHours') ?? 24) || 24) *
      3_600_000;
    if (age <= expiryMs + 5 * 60_000) return;
    await this.transactionModel
      .findOneAndUpdate(
        { _id: txn._id, status: 'pending' },
        { $set: { status: 'expire' } },
      )
      .exec();
  }

  private async fetchMidtransStatus(
    orderId: string,
  ): Promise<MidtransStatusResponse | null> {
    const base = this.config.get<boolean>('payments.isSandbox')
      ? 'https://api.sandbox.midtrans.com'
      : 'https://api.midtrans.com';
    try {
      const res = await fetch(
        `${base}/v2/${encodeURIComponent(orderId)}/status`,
        {
          signal: AbortSignal.timeout(5000),
          headers: {
            Authorization: `Basic ${Buffer.from(`${this.serverKey}:`).toString('base64')}`,
          },
        },
      );
      if (!res.ok) return null;
      return (await res.json()) as MidtransStatusResponse;
    } catch {
      return null;
    }
  }

  private async applySettlement(txn: TxnRead): Promise<void> {
    let grant = true;
    try {
      await this.enrollmentsService.loadEnrollment(txn.userId, txn.courseId);
      grant = false;
    } catch (error) {
      if (
        !(error instanceof NotFoundException) &&
        !(error instanceof ForbiddenException)
      )
        throw error;
      grant = true;
    }
    if (grant) {
      await this.enrollmentsService
        .enroll(txn.userId, txn.courseId, 'purchased')
        .catch((error: unknown) => {
          if (!(error instanceof ConflictException)) throw error;
        });
    }
    {
      const feePercent = Number(
        this.config.get<number>('payments.platformFeePercent') ?? 10,
      );
      const gross = txn.grossAmount;
      const fee = Math.round((gross * feePercent) / 100);
      const result = await this.ledgerModel
        .updateOne(
          { transactionId: String(txn._id) },
          {
            $setOnInsert: {
              transactionId: String(txn._id),
              mentorId: txn.mentorId,
              gross,
              platformFeePercent: feePercent,
              net: gross - fee,
              settledAt: new Date(),
            },
          },
          { upsert: true },
        )
        .exec();
      if (result.upsertedCount && txn.couponCode)
        await this.couponsService.markUsed(txn.couponCode);
    }
  }

  private async completeSettlement(txn: TxnRead): Promise<void> {
    if (txn.fulfillmentPending) {
      const lease = randomUUID();
      const claimed = await this.transactionModel
        .findOneAndUpdate(
          {
            _id: txn._id,
            status: 'settlement',
            fulfillmentPending: true,
            $or: [
              { fulfillmentLeaseUntil: null },
              { fulfillmentLeaseUntil: { $lte: new Date() } },
            ],
          },
          {
            $set: {
              fulfillmentLease: lease,
              fulfillmentLeaseUntil: new Date(Date.now() + 120_000),
            },
          },
          { returnDocument: 'after' },
        )
        .exec();
      if (!claimed)
        throw new ServiceUnavailableException(
          'Pembayaran sedang diproses; ulangi notifikasi',
        );
      try {
        await this.applySettlement(claimed);
        await this.transactionModel
          .updateOne(
            { _id: txn._id, fulfillmentLease: lease },
            {
              $set: { fulfillmentPending: false },
              $unset: { fulfillmentLease: 1, fulfillmentLeaseUntil: 1 },
            },
          )
          .exec();
      } catch (error) {
        await this.transactionModel
          .updateOne(
            { _id: txn._id, fulfillmentLease: lease },
            {
              $unset: { fulfillmentLease: 1, fulfillmentLeaseUntil: 1 },
            },
          )
          .exec();
        throw error;
      }
    }
    const course = await this.coursesService.findById(txn.courseId);
    const user = await this.usersService.findById(txn.userId);
    if (!course || !user || !txn.settledAt)
      throw new ServiceUnavailableException('Data invoice belum tersedia');
    await this.invoices.issuePaid({
      orderId: txn.orderId,
      userId: txn.userId,
      buyerName: user.name,
      buyerEmail: user.email,
      itemTitle: course.title,
      amount: txn.grossAmount,
      discountAmount: txn.discountAmount ?? 0,
      paymentType: txn.paymentType || 'Midtrans',
      paidAt: txn.settledAt,
      mock: txn.paymentType === 'mock',
    });
  }

  /**
   * Sinkronisasi on-demand satu pesanan (halaman finish): status ditanyakan langsung
   * ke Midtrans dan langsung diterapkan, tanpa menunggu webhook/job.
   */
  async syncOrder(orderId: string, userId: string): Promise<PaymentDto> {
    const txn = await this.transactionModel
      .findOne({ orderId, userId })
      .select('-webhookPayload')
      .lean()
      .exec();
    if (!txn) throw new NotFoundException('Transaksi tidak ditemukan');
    await this.refresh(txn as unknown as TxnRead);
    const fresh = await this.transactionModel
      .findById(txn._id)
      .select('-webhookPayload')
      .lean()
      .exec();
    if (!fresh) throw new NotFoundException('Transaksi tidak ditemukan');
    const [dto] = await this.toDtos([fresh as unknown as TxnRead]);
    return dto;
  }

  /** Sinkronisasi on-demand semua pesanan pending satu course (halaman detail course). */
  async syncCourse(userId: string, courseId: string): Promise<PaymentDto[]> {
    const pending = await this.transactionModel
      .find({ userId, courseId, status: 'pending' })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('-webhookPayload')
      .lean()
      .exec();
    for (const txn of pending)
      await this.refreshQuietly(txn as unknown as TxnRead);
    const rows = await this.transactionModel
      .find({ _id: { $in: pending.map((t) => t._id) } })
      .sort({ createdAt: -1 })
      .select('-webhookPayload')
      .lean()
      .exec();
    return this.toDtos(rows as unknown as TxnRead[]);
  }

  /** DTO lengkap dengan nomor invoice + judul course (satu query per daftar). */
  private async toDtos(rows: TxnRead[]): Promise<PaymentDto[]> {
    const numbers = await this.invoices.numbersFor(
      rows.map((row) => row.orderId),
    );
    const courseIds = [
      ...new Set(
        rows.map((r) => r.courseId).filter((id) => Types.ObjectId.isValid(id)),
      ),
    ];
    const courses = await this.courseModel
      .find({ _id: { $in: courseIds } })
      .select('title')
      .lean()
      .exec();
    const titleOf = new Map(courses.map((c) => [String(c._id), c.title]));
    return rows.map((r) =>
      toPaymentDto(r, {
        invoiceNumber: numbers.get(r.orderId),
        courseTitle: titleOf.get(r.courseId),
      }),
    );
  }

  async devSettle(orderId: string, userId: string): Promise<PaymentDto> {
    if (this.gatewayConfigured || process.env.NODE_ENV === 'production')
      throw new BadRequestException(
        'Endpoint pengembangan hanya untuk mode mock',
      );
    const txn = await this.transactionModel
      .findOne({ orderId, userId })
      .select('-webhookPayload')
      .lean()
      .exec();
    if (!txn) throw new NotFoundException('Transaksi tidak ditemukan');
    if (txn.status === 'settlement')
      await this.completeSettlement(txn as unknown as TxnRead);
    if (txn.status !== 'pending')
      return toPaymentDto(txn as unknown as TxnRead);
    const updated = await this.transactionModel
      .findOneAndUpdate(
        { _id: txn._id, status: 'pending' },
        {
          $set: {
            status: 'settlement',
            settledAt: new Date(),
            paymentType: 'mock',
            fulfillmentPending: true,
          },
        },
        { returnDocument: 'after' },
      )
      .exec();
    if (!updated)
      throw new ServiceUnavailableException('Pembayaran sedang diproses');
    pembayaranSukses.add(1, { gateway: 'mock' });
    await this.completeSettlement(updated as unknown as TxnRead);
    return toPaymentDto(updated as unknown as TxnRead);
  }

  async listMine(
    userId: string,
    query: ListPaymentsQuery,
  ): Promise<{ items: PaymentDto[]; total: number }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const cond: Record<string, unknown> = { userId };
    if (query.status) cond.status = query.status;
    const [rows, total] = await Promise.all([
      this.transactionModel
        .find(cond)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('-webhookPayload')
        .lean()
        .exec(),
      this.transactionModel.countDocuments(cond).exec(),
    ]);
    return {
      items: await this.toDtos(rows as unknown as TxnRead[]),
      total,
    };
  }

  async listAdmin(
    query: ListPaymentsQuery,
  ): Promise<{ items: PaymentDto[]; total: number }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const cond: Record<string, unknown> = {};
    if (query.status) cond.status = query.status;
    if (query.q)
      cond.orderId = {
        $regex: new RegExp(query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
      };
    const [rows, total] = await Promise.all([
      this.transactionModel
        .find(cond)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('-webhookPayload')
        .lean()
        .exec(),
      this.transactionModel.countDocuments(cond).exec(),
    ]);
    const numbers = await this.invoices.numbersFor(
      rows.map((row) => row.orderId),
    );
    // Batch nama user + judul course sekali — hindari 2N lookup per halaman.
    const [people, courses] = await Promise.all([
      this.usersService.findByIds([...new Set(rows.map((r) => r.userId))]),
      this.coursesService.findByIds([
        ...new Set(
          rows.map((r) => r.courseId).filter((id) => Types.ObjectId.isValid(id)),
        ),
      ]),
    ]);
    const userById = new Map(people.map((u) => [u.id, u]));
    const titleById = new Map(courses.map((c) => [c.id, c.title]));
    const items = rows.map((r) =>
      toPaymentDto(r as unknown as TxnRead, {
        invoiceNumber: numbers.get(r.orderId),
        user: userById.get(r.userId)
          ? {
              id: r.userId,
              name: userById.get(r.userId)!.name,
              email: userById.get(r.userId)!.email,
            }
          : undefined,
        courseTitle: titleById.get(r.courseId),
      }),
    );
    return { items, total };
  }

  async mentorEarnings(mentorId: string): Promise<{
    items: Array<{
      orderId: string;
      gross: number;
      fee: number;
      net: number;
      settledAt?: Date;
    }>;
    summary: { gross: number; net: number; count: number };
  }> {
    const rows = await this.ledgerModel
      .find({ mentorId })
      .sort({ createdAt: -1 })
      .limit(100)
      .select('transactionId gross net platformFeePercent settledAt')
      .lean()
      .exec();
    const transactions = await this.transactionModel
      .find({ _id: { $in: rows.map((row) => row.transactionId) } })
      .select('orderId')
      .lean()
      .exec();
    const orderIds = new Map(
      transactions.map((txn) => [String(txn._id), txn.orderId]),
    );
    const expand = rows.map((row) => {
      return {
        orderId: orderIds.get(row.transactionId) ?? '',
        gross: row.gross,
        fee: Math.round((row.gross * row.platformFeePercent) / 100),
        net: row.net,
        settledAt: row.settledAt,
      };
    });
    const summary = rows.reduce(
      (acc, row) => ({
        gross: acc.gross + row.gross,
        net: acc.net + row.net,
        count: acc.count + 1,
      }),
      { gross: 0, net: 0, count: 0 },
    );
    return { items: expand, summary };
  }

  async *exportMentorEarningsCsv(mentorId: string): AsyncGenerator<string> {
    yield '\uFEFForder_id,settled_at,gross,fee,net\r\n';
    const cursor = this.ledgerModel
      .find({ mentorId })
      .select('transactionId gross platformFeePercent net settledAt')
      .sort({ settledAt: -1, _id: -1 })
      .lean()
      .cursor({ batchSize: 200 });
    const lines = async (
      rows: Array<{
        transactionId: string;
        gross: number;
        platformFeePercent: number;
        net: number;
        settledAt?: Date;
      }>,
    ) => {
      const transactions = await this.transactionModel
        .find({ _id: { $in: rows.map((row) => row.transactionId) } })
        .select('orderId')
        .lean()
        .exec();
      const orders = new Map(
        transactions.map((txn) => [String(txn._id), txn.orderId]),
      );
      return rows
        .map(
          (row) =>
            [
              orders.get(row.transactionId) ?? '',
              row.settledAt?.toISOString() ?? '',
              row.gross,
              Math.round((row.gross * row.platformFeePercent) / 100),
              row.net,
            ]
              .map((value) => `"${String(value).replace(/"/g, '""')}"`)
              .join(',') + '\r\n',
        )
        .join('');
    };
    try {
      let batch: Array<{
        transactionId: string;
        gross: number;
        platformFeePercent: number;
        net: number;
        settledAt?: Date;
      }> = [];
      for await (const row of cursor) {
        batch.push(row);
        if (batch.length === 200) {
          yield await lines(batch);
          batch = [];
        }
      }
      if (batch.length) yield await lines(batch);
    } finally {
      await cursor.close();
    }
  }

  /** Analitik pengajar: ringkasan total + rincian per kursus. */
  async mentorAnalytics(mentorId: string): Promise<{
    totals: {
      courses: number;
      published: number;
      students: number;
      netRevenue: number;
      avgRating: number;
    };
    perCourse: Array<{
      id: string;
      title: string;
      status: string;
      studentsCount: number;
      price: number;
      isFree: boolean;
      netRevenue: number;
      ratingAvg: number;
      ratingCount: number;
    }>;
  }> {
    const [courses, ledgerRows] = await Promise.all([
      this.courseModel
        .find({ mentorId })
        .select('title status studentsCount price ratingAvg ratingCount')
        .sort({ createdAt: -1 })
        .lean()
        .exec(),
      this.ledgerModel
        .find({ mentorId })
        .select('transactionId net')
        .lean()
        .exec(),
    ]);
    const txnIds = ledgerRows.map((l) => l.transactionId);
    const txns =
      txnIds.length > 0
        ? await this.transactionModel
            .find({ _id: { $in: txnIds } })
            .select('courseId')
            .lean()
            .exec()
        : [];
    const courseOfTxn = new Map(txns.map((t) => [String(t._id), t.courseId]));
    const netByCourse = new Map<string, number>();
    for (const row of ledgerRows) {
      const courseId = courseOfTxn.get(row.transactionId);
      if (courseId)
        netByCourse.set(courseId, (netByCourse.get(courseId) ?? 0) + row.net);
    }
    const ratedCourses = courses.filter((c) => (c.ratingCount ?? 0) > 0);
    const perCourse = courses.map((c) => ({
      id: String(c._id),
      title: c.title,
      status: c.status as string,
      studentsCount: c.studentsCount ?? 0,
      price: c.price,
      isFree: c.price <= 0,
      netRevenue: netByCourse.get(String(c._id)) ?? 0,
      ratingAvg: c.ratingAvg ?? 0,
      ratingCount: c.ratingCount ?? 0,
    }));
    return {
      totals: {
        courses: courses.length,
        published: courses.filter((c) => c.status === 'published').length,
        students: courses.reduce((acc, c) => acc + (c.studentsCount ?? 0), 0),
        netRevenue: ledgerRows.reduce((acc, row) => acc + row.net, 0),
        avgRating:
          ratedCourses.length > 0
            ? Math.round(
                (ratedCourses.reduce((acc, c) => acc + (c.ratingAvg ?? 0), 0) /
                  ratedCourses.length) *
                  10,
              ) / 10
            : 0,
      },
      perCourse,
    };
  }

  async findById(id: string) {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.transactionModel
      .findById(id)
      .select('-webhookPayload')
      .lean()
      .exec();
  }
}
