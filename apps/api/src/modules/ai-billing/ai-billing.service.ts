import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { createHash, randomUUID } from 'node:crypto';
import midtransClientDefault from 'midtrans-client';
type SnapInstance = {
  httpClient: { http_client: { defaults: { timeout: number } } };
  createTransaction: (
    payload: Record<string, unknown>,
  ) => Promise<{ token?: string; redirect_url?: string }>;
};
const midtransClient = midtransClientDefault as unknown as {
  Snap: new (opts: {
    isProduction: boolean;
    serverKey: string;
    clientKey?: string;
  }) => SnapInstance;
};
import {
  AiCreditLedger,
  AiCreditLedgerDocument,
} from './ai-credit-ledger.schema.js';
import { AiOrder, AiOrderDocument } from './ai-order.schema.js';
import {
  AiSubscription,
  AiSubscriptionDocument,
} from './ai-subscription.schema.js';
import { AiUsageDaily, AiUsageDailyDocument } from './ai-usage.schema.js';
import {
  AiPricingSettings,
  AiPricingSettingsDocument,
  type AiSubscriptionPlan,
  type AiTopupProduct,
} from './ai-pricing.schema.js';
import { UsersService } from '../users/users.service.js';
import { InvoicesService } from '../invoices/invoices.service.js';
import {
  canTransitionPayment,
  midtransStatus,
  verifyMidtransSignature,
} from '../../common/payments/midtrans.utils.js';
import type { PaymentWebhookInput } from '../payments/payments.schemas.js';

export interface AiProduct {
  id: string;
  /** subscription = langganan Pro, topup = isi saldo uang (IDR). */
  kind: 'subscription' | 'topup';
  label: string;
  /** Total dibayar (termasuk pajak untuk langganan). */
  price: number;
  /** subscription: durasi hari; topup: nominal saldo (IDR). */
  amount: number;
  balance?: number;
  /** Subtotal sebelum pajak (langganan). */
  subtotal?: number;
  /** Pajak (langganan). */
  tax?: number;
  /** Persentase pajak yang diterapkan. */
  taxPercent?: number;
  /** Harga sebelum diskon (langganan), untuk tampilan coret. */
  originalPrice?: number;
  /** Label diskon/promo. */
  discountLabel?: string;
  /** Durasi hari (langganan), alias amount. */
  durationDays?: number;
}

export interface AiPricingDto {
  currency: string;
  inputPer1M: number;
  outputPer1M: number;
  cachePer1M: number;
  topupProducts: AiTopupProduct[];
  /** Nominal minimum top-up saldo custom (IDR). */
  minTopupAmount: number;
  subscriptionPlans: AiSubscriptionPlan[];
  taxPercent: number;
}

export interface TokenBreakdown {
  inputTokens: number;
  outputTokens: number;
  cacheTokens: number;
  totalTokens: number;
}

export interface AiUsageDto {
  plan: 'free' | 'pro';
  pro: { active: boolean; expiresAt: Date | null };
  /** Saldo uang (IDR). */
  balance: number;
  /** @deprecated alias untuk balance (kompatibilitas klien lama). */
  credits: number;
  free: { usedToday: number; limit: number; remaining: number };
  tokensUsedToday: number;
  tokenBreakdownToday: TokenBreakdown;
  costUsedToday: number;
  pricing: AiPricingDto;
  canUse: boolean;
  blockReason: 'free_limit_reached' | 'insufficient_balance' | null;
}

export interface AiConsumeResult {
  usage: AiUsageDto;
  plan: 'free' | 'pro';
  breakdown: TokenBreakdown;
  cost: number;
  fromBalance: boolean;
}

const PRO_SUBSCRIPTION_DAYS = 30;
const PRO_YEARLY_SUBSCRIPTION_DAYS = 365;
const TOKEN_OVERHEAD_PER_ATTACHMENT = 150;

const DEFAULT_TOPUP_PRODUCTS: AiTopupProduct[] = [
  { id: 'topup_25k', label: 'Top-up Rp25.000', amount: 25000, price: 25000 },
  { id: 'topup_50k', label: 'Top-up Rp50.000', amount: 50000, price: 50000 },
  {
    id: 'topup_100k',
    label: 'Top-up Rp100.000',
    amount: 100000,
    price: 100000,
  },
];

const DEFAULT_SUBSCRIPTION_PLANS: AiSubscriptionPlan[] = [];

@Injectable()
export class AiBillingService {
  constructor(
    @InjectModel(AiOrder.name)
    private readonly orderModel: Model<AiOrderDocument>,
    @InjectModel(AiSubscription.name)
    private readonly subscriptionModel: Model<AiSubscriptionDocument>,
    @InjectModel(AiCreditLedger.name)
    private readonly ledgerModel: Model<AiCreditLedgerDocument>,
    @InjectModel(AiUsageDaily.name)
    private readonly usageModel: Model<AiUsageDailyDocument>,
    @InjectModel(AiPricingSettings.name)
    private readonly pricingModel: Model<AiPricingSettingsDocument>,
    private readonly usersService: UsersService,
    private readonly invoices: InvoicesService,
    private readonly config: ConfigService,
  ) {}

  private get serverKey(): string {
    return this.config.get<string>('payments.serverKey') ?? '';
  }

  private get gatewayConfigured(): boolean {
    return this.serverKey.length > 0;
  }

  private get proMonthlyPrice(): number {
    return this.config.get<number>('ai.proMonthlyPrice') ?? 49_000;
  }

  private get proYearlyPrice(): number {
    return this.config.get<number>('ai.proYearlyPrice') ?? 490_000;
  }

  private todayKey(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private sanitizeTopups(list: unknown): AiTopupProduct[] {
    if (!Array.isArray(list) || list.length === 0)
      return DEFAULT_TOPUP_PRODUCTS;
    const cleaned = list
      .map((x) => x as Record<string, unknown>)
      .filter((x) => x && typeof x.id === 'string')
      .map((x) => ({
        id: String(x.id).trim(),
        label: String(x.label ?? x.id).trim() || String(x.id),
        amount: Math.max(0, Number(x.amount ?? x.price ?? 0)),
        price: Math.max(0, Number(x.price ?? x.amount ?? 0)),
      }))
      .filter((x) => x.id && x.amount > 0 && x.price > 0);
    return cleaned.length ? cleaned : DEFAULT_TOPUP_PRODUCTS;
  }

  private sanitizeSubscriptionPlans(list: unknown): AiSubscriptionPlan[] {
    if (!Array.isArray(list)) return DEFAULT_SUBSCRIPTION_PLANS;
    const cleaned = list
      .map((x) => x as Record<string, unknown>)
      .filter((x) => x && typeof x.id === 'string')
      .map((x) => {
        const original = x.originalPrice;
        return {
          id: String(x.id).trim(),
          label: String(x.label ?? x.id).trim() || String(x.id),
          durationDays: Math.max(1, Math.round(Number(x.durationDays ?? 30))),
          price: Math.max(0, Number(x.price ?? 0)),
          ...(original !== undefined && original !== null && original !== ''
            ? { originalPrice: Math.max(0, Number(original)) }
            : {}),
          ...(x.discountLabel
            ? { discountLabel: String(x.discountLabel).trim().slice(0, 60) }
            : {}),
        };
      })
      .filter((x) => x.id && x.durationDays > 0 && x.price > 0);
    return cleaned;
  }

  async getPricingSettings(): Promise<AiPricingDto> {
    let doc = await this.pricingModel.findOne({ key: 'default' }).exec();
    if (!doc) {
      doc = await this.pricingModel.create({
        key: 'default',
        currency: 'IDR',
        inputPer1M: 150000,
        outputPer1M: 75000,
        cachePer1M: 30000,
        topupProducts: DEFAULT_TOPUP_PRODUCTS,
        minTopupAmount: 10000,
        subscriptionPlans: DEFAULT_SUBSCRIPTION_PLANS,
        taxPercent: 0,
      });
    }
    return {
      currency: doc.currency || 'IDR',
      inputPer1M: Number(doc.inputPer1M ?? 150000),
      outputPer1M: Number(doc.outputPer1M ?? 75000),
      cachePer1M: Number(doc.cachePer1M ?? 30000),
      topupProducts: this.sanitizeTopups(doc.topupProducts),
      minTopupAmount: Math.max(
        0,
        Math.round(Number(doc.minTopupAmount ?? 10000)),
      ),
      subscriptionPlans: this.sanitizeSubscriptionPlans(doc.subscriptionPlans),
      taxPercent: Math.max(0, Math.min(100, Number(doc.taxPercent ?? 0))),
    };
  }

  async updatePricingSettings(input: {
    currency?: string;
    inputPer1M?: number;
    outputPer1M?: number;
    cachePer1M?: number;
    topupProducts?: AiTopupProduct[];
    minTopupAmount?: number;
    subscriptionPlans?: AiSubscriptionPlan[];
    taxPercent?: number;
  }): Promise<AiPricingDto> {
    const $set: Record<string, unknown> = {};
    if (input.currency !== undefined)
      $set.currency = String(input.currency).trim() || 'IDR';
    if (input.inputPer1M !== undefined)
      $set.inputPer1M = Math.max(0, Number(input.inputPer1M));
    if (input.outputPer1M !== undefined)
      $set.outputPer1M = Math.max(0, Number(input.outputPer1M));
    if (input.cachePer1M !== undefined)
      $set.cachePer1M = Math.max(0, Number(input.cachePer1M));
    if (input.topupProducts !== undefined)
      $set.topupProducts = this.sanitizeTopups(input.topupProducts);
    if (input.minTopupAmount !== undefined)
      $set.minTopupAmount = Math.max(
        0,
        Math.round(Number(input.minTopupAmount)),
      );
    if (input.subscriptionPlans !== undefined)
      $set.subscriptionPlans = this.sanitizeSubscriptionPlans(
        input.subscriptionPlans,
      );
    if (input.taxPercent !== undefined)
      $set.taxPercent = Math.max(0, Math.min(100, Number(input.taxPercent)));
    await this.pricingModel
      .updateOne(
        { key: 'default' },
        { $set, $setOnInsert: { key: 'default' } },
        { upsert: true },
      )
      .exec();
    return this.getPricingSettings();
  }

  async listProducts(): Promise<AiProduct[]> {
    const pricing = await this.getPricingSettings();
    const taxPercent = pricing.taxPercent ?? 0;
    let subscriptionProducts: AiProduct[];

    if (pricing.subscriptionPlans && pricing.subscriptionPlans.length > 0) {
      subscriptionProducts = pricing.subscriptionPlans.map((plan) => {
        const subtotal = Math.max(0, Number(plan.price));
        const tax = Math.round(subtotal * (taxPercent / 100));
        const total = subtotal + tax;
        return {
          id: plan.id,
          kind: 'subscription' as const,
          label: plan.label,
          price: total,
          amount: plan.durationDays,
          durationDays: plan.durationDays,
          subtotal,
          tax,
          taxPercent,
          ...(plan.originalPrice && plan.originalPrice > subtotal
            ? { originalPrice: plan.originalPrice }
            : {}),
          ...(plan.discountLabel ? { discountLabel: plan.discountLabel } : {}),
        };
      });
    } else {
      // Fallback legacy: bulanan/tahunan dari env/config bila admin belum mengatur paket.
      subscriptionProducts = [
        {
          id: 'pro_monthly',
          kind: 'subscription',
          label: 'Pro Bulanan',
          price: this.proMonthlyPrice,
          amount: PRO_SUBSCRIPTION_DAYS,
          durationDays: PRO_SUBSCRIPTION_DAYS,
          subtotal: this.proMonthlyPrice,
          tax: 0,
          taxPercent: 0,
        },
        {
          id: 'pro_yearly',
          kind: 'subscription',
          label: 'Pro Tahunan',
          price: this.proYearlyPrice,
          amount: PRO_YEARLY_SUBSCRIPTION_DAYS,
          durationDays: PRO_YEARLY_SUBSCRIPTION_DAYS,
          subtotal: this.proYearlyPrice,
          tax: 0,
          taxPercent: 0,
        },
      ];
    }

    return [
      ...subscriptionProducts,
      ...pricing.topupProducts.map((p) => ({
        id: p.id,
        kind: 'topup' as const,
        label: p.label,
        price: p.price,
        amount: p.amount,
        balance: p.amount,
      })),
    ];
  }

  private findProduct(
    productId: string,
    products: AiProduct[],
  ): AiProduct | null {
    return products.find((p) => p.id === productId) ?? null;
  }

  /**
   * Estimasi rincian token (input/output/cache).
   * Tanpa LLM nyata: input dari prompt+lampiran, output estimasi dari panjang prompt,
   * cache 0. Biaya akhir dihitung dari rincian ini.
   */
  estimateTokenBreakdown(
    text: string,
    attachments?: Array<{ name: string; size: number }>,
    replyText?: string,
  ): TokenBreakdown {
    const inputTokens = Math.max(
      1,
      Math.ceil(
        (text.length +
          (attachments?.length ?? 0) * TOKEN_OVERHEAD_PER_ATTACHMENT) /
          4,
      ),
    );
    const outputTokens = replyText
      ? Math.max(1, Math.ceil(replyText.length / 4))
      : Math.max(32, Math.min(1024, Math.ceil(inputTokens * 0.8)));
    const cacheTokens = 0;
    return {
      inputTokens,
      outputTokens,
      cacheTokens,
      totalTokens: inputTokens + outputTokens + cacheTokens,
    };
  }

  costFor(breakdown: TokenBreakdown, pricing: AiPricingDto): number {
    const cost =
      (breakdown.inputTokens / 1_000_000) * pricing.inputPer1M +
      (breakdown.outputTokens / 1_000_000) * pricing.outputPer1M +
      (breakdown.cacheTokens / 1_000_000) * pricing.cachePer1M;
    // Simpan presisi wajar (6 desimal) agar saldo tidak cepat drift.
    return Math.round(cost * 1_000_000) / 1_000_000;
  }

  private async getBalance(userId: string): Promise<number> {
    const ledgerAgg = await this.ledgerModel
      .aggregate<{ bal: number }>([
        { $match: { userId } },
        { $group: { _id: null, bal: { $sum: '$delta' } } },
      ])
      .exec();
    const bal = ledgerAgg[0]?.bal ?? 0;
    return Math.round(bal * 1_000_000) / 1_000_000;
  }

  async getUsage(userId: string): Promise<AiUsageDto> {
    const today = this.todayKey();
    const [sub, balance, usageToday, pricing] = await Promise.all([
      this.subscriptionModel.findOne({ userId }).exec(),
      this.getBalance(userId),
      this.usageModel.findOne({ userId, date: today }).exec(),
      this.getPricingSettings(),
    ]);
    const now = Date.now();
    const proActive =
      !!sub && sub.status === 'active' && sub.expiresAt.getTime() > now;
    const freeLimit = this.config.get<number>('ai.freeDailyMessages') ?? 20;
    const usedToday = usageToday?.userMessages ?? 0;
    const tokenBreakdownToday: TokenBreakdown = {
      inputTokens: usageToday?.inputTokens ?? 0,
      outputTokens: usageToday?.outputTokens ?? 0,
      cacheTokens: usageToday?.cacheTokens ?? 0,
      totalTokens: usageToday?.tokensUsed ?? 0,
    };
    const canUseFree = usedToday < freeLimit;
    const canUse = proActive || canUseFree || balance > 0;
    let blockReason: AiUsageDto['blockReason'] = null;
    if (!canUse) {
      blockReason =
        balance <= 0 ? 'insufficient_balance' : 'free_limit_reached';
    }
    return {
      plan: proActive ? 'pro' : 'free',
      pro: {
        active: proActive,
        expiresAt: proActive && sub ? sub.expiresAt : null,
      },
      balance,
      credits: balance,
      free: {
        usedToday,
        limit: freeLimit,
        remaining: Math.max(0, freeLimit - usedToday),
      },
      tokensUsedToday: usageToday?.tokensUsed ?? 0,
      tokenBreakdownToday,
      costUsedToday: usageToday?.costUsed ?? 0,
      pricing,
      canUse,
      blockReason,
    };
  }

  /**
   * Konsumsi 1 pesan:
   * - Pro: tidak potong saldo (tetap catat token/biaya).
   * - Free kuota harian: tidak potong saldo.
   * - Selain itu: potong biaya (input+output+cache per 1M) dari saldo.
   */
  async consumeForMessage(
    userId: string,
    text: string,
    attachments?: Array<{ name: string; size: number }>,
    replyText?: string,
  ): Promise<AiConsumeResult> {
    const [usage, pricing] = await Promise.all([
      this.getUsage(userId),
      this.getPricingSettings(),
    ]);
    const breakdown = this.estimateTokenBreakdown(text, attachments, replyText);
    const cost = this.costFor(breakdown, pricing);
    const today = this.todayKey();

    if (usage.plan === 'pro') {
      await this.recordUsage(userId, today, breakdown, cost, false);
      const fresh = await this.getUsage(userId);
      return { usage: fresh, plan: 'pro', breakdown, cost, fromBalance: false };
    }
    if (usage.free.usedToday < usage.free.limit) {
      // Klaim kuota ATOMIK (anti-race): filter userMessages < limit dievaluasi
      // saat operasi berjalan — dua request paralel di batas tidak bisa lolos
      // keduanya, karena yang kedua mencocokkan nilai yang sudah dinaikkan.
      const claimed = await this.usageModel
        .findOneAndUpdate(
          { userId, date: today, userMessages: { $lt: usage.free.limit } },
          {
            $inc: {
              tokensUsed: breakdown.totalTokens,
              inputTokens: breakdown.inputTokens,
              outputTokens: breakdown.outputTokens,
              cacheTokens: breakdown.cacheTokens,
              costUsed: cost,
              userMessages: 1,
            },
          },
          { upsert: true, new: true },
        )
        .exec();
      if (claimed) {
        const fresh = await this.getUsage(userId);
        return {
          usage: fresh,
          plan: 'free',
          breakdown,
          cost,
          fromBalance: false,
        };
      }
      // upsert race saat entri pertama hari itu — treat sebagai terklaim
      await this.recordUsage(userId, today, breakdown, cost, true);
      const fresh = await this.getUsage(userId);
      return {
        usage: fresh,
        plan: 'free',
        breakdown,
        cost,
        fromBalance: false,
      };
    }
    if (usage.balance >= cost || usage.balance > 0) {
      // Potong biaya aktual (estimasi); jika saldo kurang dari cost tapi >0,
      // tolak agar tidak minus.
      if (usage.balance < cost) {
        throw new HttpException(
          {
            message:
              'Saldo tidak cukup untuk perkiraan biaya pesan ini. Silakan top-up saldo.',
            code: 'INSUFFICIENT_BALANCE',
            reason: 'insufficient_balance',
            required: cost,
            balance: usage.balance,
          },
          402,
        );
      }
      await this.ledgerModel.create({
        userId,
        delta: -cost,
        reason: 'consume',
        note: `AI in:${breakdown.inputTokens} out:${breakdown.outputTokens} cache:${breakdown.cacheTokens}`,
      });
      // Invariant saldo non-negatif: bila dua debit paralel membuat saldo minus,
      // kembalikan (kompensasi) dan tolak request ini.
      const balanceAfter = await this.getBalance(userId);
      if (balanceAfter < 0) {
        await this.ledgerModel.create({
          userId,
          delta: cost,
          reason: 'refund-race',
          note: 'Kompensasi debit paralel (saldo tidak cukup)',
        });
        throw new HttpException(
          {
            message:
              'Saldo tidak cukup untuk perkiraan biaya pesan ini. Silakan top-up saldo.',
            code: 'INSUFFICIENT_BALANCE',
            reason: 'insufficient_balance',
            required: cost,
            balance: 0,
          },
          402,
        );
      }
      await this.recordUsage(userId, today, breakdown, cost, false);
      const fresh = await this.getUsage(userId);
      return { usage: fresh, plan: 'free', breakdown, cost, fromBalance: true };
    }
    throw new HttpException(
      {
        message:
          'Kuota harian gratis habis dan saldo tidak mencukupi. Top-up saldo atau aktifkan Pro untuk melanjutkan.',
        code: 'QUOTA_EXCEEDED',
        reason: 'free_limit_reached',
      },
      402,
    );
  }

  private async recordUsage(
    userId: string,
    date: string,
    breakdown: TokenBreakdown,
    cost: number,
    countMessage = true,
  ): Promise<void> {
    await this.usageModel
      .updateOne(
        { userId, date },
        {
          $inc: {
            tokensUsed: breakdown.totalTokens,
            inputTokens: breakdown.inputTokens,
            outputTokens: breakdown.outputTokens,
            cacheTokens: breakdown.cacheTokens,
            costUsed: cost,
            ...(countMessage ? { userMessages: 1 } : {}),
          },
        },
        { upsert: true },
      )
      .exec();
  }

  async checkout(
    userId: string,
    productId: string,
    customAmount?: number,
  ): Promise<{
    orderId: string;
    token: string | null;
    redirectUrl: string | null;
    mock: boolean;
    grossAmount: number;
    product: AiProduct;
  }> {
    const [products, pricing] = await Promise.all([
      this.listProducts(),
      this.getPricingSettings(),
    ]);
    let product = this.findProduct(productId, products);
    if (productId === 'topup_custom') {
      const amount = Math.round(Number(customAmount));
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new BadRequestException('Nominal top-up tidak valid');
      }
      if (amount < pricing.minTopupAmount) {
        throw new BadRequestException(
          `Nominal minimum top-up adalah ${pricing.minTopupAmount} ${pricing.currency}`,
        );
      }
      const labelAmount = new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: pricing.currency || 'IDR',
        maximumFractionDigits: 0,
      }).format(amount);
      product = {
        id: 'topup_custom',
        kind: 'topup',
        label: `Top-up saldo ${labelAmount}`,
        price: amount,
        amount,
        balance: amount,
      };
    }
    if (!product) throw new NotFoundException('Produk tidak dikenal');
    const orderId = `ai-${productId}-${userId.slice(-6)}-${Date.now()}`;
    const appUrl =
      this.config.get<string>('ai.appUrl') ?? 'http://localhost:5174';
    let snapToken: string | null = null;
    let redirectUrl: string | null = null;
    if (this.gatewayConfigured) {
      const user = await this.usersService.findById(userId);
      const snap = new midtransClient.Snap({
        isProduction: !this.config.get<boolean>('payments.isSandbox'),
        serverKey: this.serverKey,
        clientKey:
          this.config.get<string>('payments.clientKey') ?? this.serverKey,
      });
      const param = {
        transaction_details: {
          order_id: orderId,
          gross_amount: product.price,
        },
        item_details: [
          {
            id: product.id,
            price: product.price,
            quantity: 1,
            name: product.label.slice(0, 50),
          },
        ],
        customer_details: {
          first_name: user?.name ?? 'Pengguna',
          email: user?.email ?? '',
        },
        callbacks: {
          finish: `${appUrl}/billing/finish`,
          error: `${appUrl}/billing/finish`,
          unfinish: `${appUrl}/billing/finish`,
        },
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
    await this.orderModel.create({
      userId,
      productId,
      productLabel: product.label,
      productKind: product.kind,
      productAmount: product.amount,
      orderId,
      grossAmount: product.price,
      status: 'pending',
      snapToken: snapToken ?? '',
      redirectUrl: redirectUrl ?? '',
    });
    return {
      orderId,
      token: snapToken,
      redirectUrl,
      mock: !this.gatewayConfigured,
      grossAmount: product.price,
      product,
    };
  }

  /** Webhook Midtrans: dipanggil dari payments controller saat orderId `ai-`. */
  async handleWebhook(
    body: PaymentWebhookInput,
  ): Promise<{ handled: boolean; reason?: string }> {
    if (!this.verifySignature(body))
      throw new ForbiddenException('Signature webhook tidak valid');
    const order = await this.orderModel
      .findOne({ orderId: body.order_id })
      .exec();
    if (!order) return { handled: false, reason: 'order AI tidak dikenal' };
    if (
      !/^\d+(?:\.\d{1,2})?$/.test(body.gross_amount) ||
      Number(body.gross_amount) !== order.grossAmount
    )
      throw new BadRequestException('Nominal pembayaran tidak sesuai pesanan');
    const mapped = midtransStatus(body);
    if (!mapped)
      return {
        handled: false,
        reason: `status ${body.transaction_status} diabaikan`,
      };
    if (order.status === 'settlement' && mapped === 'settlement') {
      await this.completeSettlement(order);
    } else if (canTransitionPayment(order.status, mapped)) {
      const updated = await this.orderModel
        .findOneAndUpdate(
          { _id: order._id, status: order.status },
          {
            $set: {
              status: mapped,
              paymentType: body.payment_type ?? order.paymentType,
              webhookPayload: body,
              ...(mapped === 'settlement'
                ? {
                    settledAt: order.settledAt ?? new Date(),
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
      if (mapped === 'settlement') await this.completeSettlement(updated);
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

  /** Settlement tanpa webhook (mode mock di pengembangan). */
  async devSettle(userId: string, orderId: string): Promise<AiOrderDocument> {
    if (this.gatewayConfigured || process.env.NODE_ENV === 'production')
      throw new BadRequestException(
        'Endpoint pengembangan hanya untuk mode mock',
      );
    const order = await this.orderModel.findOne({ orderId }).exec();
    if (!order) throw new NotFoundException('Pesanan tidak ditemukan');
    if (order.userId !== userId)
      throw new ForbiddenException('Pesanan bukan milik Anda');
    if (order.status === 'settlement') await this.completeSettlement(order);
    if (order.status !== 'pending') return order;
    const updated = await this.orderModel
      .findOneAndUpdate(
        { _id: order._id, status: 'pending' },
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
    await this.completeSettlement(updated);
    return updated;
  }

  private async applySettlement(order: AiOrderDocument): Promise<void> {
    const products = await this.listProducts();
    let product = this.findProduct(order.productId, products);
    if (!product && order.productId === 'topup_custom') {
      product = {
        id: 'topup_custom',
        kind: 'topup',
        label: 'Top-up saldo custom',
        price: order.grossAmount,
        amount: order.grossAmount,
        balance: order.grossAmount,
      };
    }
    if (order.productKind && order.productAmount !== undefined) {
      product = {
        id: order.productId,
        kind: order.productKind,
        label: order.productLabel || order.productId,
        price: order.grossAmount,
        amount: order.productAmount,
      };
    }
    if (!product)
      throw new ServiceUnavailableException(
        'Data produk pembayaran belum tersedia',
      );
    if (product.kind === 'subscription') {
      await this.extendProSubscription(
        order.userId,
        order.orderId,
        product.amount,
      );
    } else if (product.kind === 'topup') {
      // Top-up saldo uang (IDR), bukan jumlah token tetap.
      const creditAmount =
        order.productId === 'topup_custom' ? order.grossAmount : product.amount;
      await this.ledgerModel
        .updateOne(
          { _id: order._id },
          {
            $setOnInsert: {
              userId: order.userId,
              delta: creditAmount,
              reason: 'purchase',
              orderId: order.orderId,
              note: product.label,
            },
          },
          { upsert: true },
        )
        .exec();
    }
  }

  private async completeSettlement(order: AiOrderDocument): Promise<void> {
    if (order.fulfillmentPending) {
      const lease = randomUUID();
      const claimed = await this.orderModel
        .findOneAndUpdate(
          {
            _id: order._id,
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
        await this.orderModel
          .updateOne(
            { _id: order._id, fulfillmentLease: lease },
            {
              $set: { fulfillmentPending: false },
              $unset: { fulfillmentLease: 1, fulfillmentLeaseUntil: 1 },
            },
          )
          .exec();
      } catch (error) {
        await this.orderModel
          .updateOne(
            { _id: order._id, fulfillmentLease: lease },
            {
              $unset: { fulfillmentLease: 1, fulfillmentLeaseUntil: 1 },
            },
          )
          .exec();
        throw error;
      }
    }
    const user = await this.usersService.findById(order.userId);
    if (!user || !order.settledAt)
      throw new ServiceUnavailableException('Data invoice belum tersedia');
    const product =
      order.productLabel ||
      this.findProduct(order.productId, await this.listProducts())?.label ||
      order.productId;
    await this.invoices.issuePaid({
      orderId: order.orderId,
      userId: order.userId,
      buyerName: user.name,
      buyerEmail: user.email,
      itemTitle: product,
      amount: order.grossAmount,
      discountAmount: 0,
      paymentType: order.paymentType || 'Midtrans',
      paidAt: order.settledAt,
      mock: order.paymentType === 'mock',
    });
  }

  private async extendProSubscription(
    userId: string,
    orderId: string,
    days = PRO_SUBSCRIPTION_DAYS,
  ): Promise<void> {
    const now = new Date();
    const filter = { userId, appliedOrderIds: { $ne: orderId } };
    const pipeline = [
      {
        $set: {
          userId,
          plan: 'pro',
          status: 'active',
          lastOrderId: orderId,
          startedAt: {
            $cond: [{ $gt: ['$expiresAt', now] }, '$startedAt', now],
          },
          expiresAt: {
            $add: [
              { $max: [{ $ifNull: ['$expiresAt', now] }, now] },
              days * 86_400_000,
            ],
          },
          appliedOrderIds: {
            $setUnion: [{ $ifNull: ['$appliedOrderIds', []] }, [orderId]],
          },
        },
      },
    ];
    try {
      await this.subscriptionModel
        .updateOne(filter, pipeline, { upsert: true, updatePipeline: true })
        .exec();
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      // An existing user may already contain this order, or another order created the subscription concurrently.
      await this.subscriptionModel
        .updateOne(filter, pipeline, { updatePipeline: true })
        .exec();
    }
  }

  async ordersMine(userId: string): Promise<Array<Record<string, unknown>>> {
    const rows = await this.orderModel
      .find({ userId })
      .sort({ createdAt: -1 })
      .limit(20)
      .select('-webhookPayload')
      .lean()
      .exec() as unknown as Array<Record<string, any>>;
    const numbers = await this.invoices.numbersFor(
      rows.map((row) => row.orderId),
    );
    return rows.map((r) => ({
      id: String(r._id),
      productId: r.productId,
      orderId: r.orderId,
      invoiceNumber: numbers.get(r.orderId),
      grossAmount: r.grossAmount,
      status: r.status,
      paymentType: r.paymentType || undefined,
      settledAt: r.settledAt,
      createdAt: r.createdAt,
    }));
  }
}
