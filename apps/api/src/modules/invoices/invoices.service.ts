import {
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { createHash, randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import { MailerService } from '../../common/mail/mailer.service.js';
import { Invoice, InvoiceDocument } from './invoice.schema.js';
import {
  renderInvoicePdf,
  renderInvoicePdfStream,
  rupiah,
} from './invoice-pdf.utils.js';

export type PaidInvoiceInput = Pick<
  Invoice,
  | 'orderId'
  | 'userId'
  | 'buyerName'
  | 'buyerEmail'
  | 'itemTitle'
  | 'amount'
  | 'discountAmount'
  | 'paymentType'
  | 'paidAt'
  | 'mock'
>;
const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char]!,
  );

@Injectable()
export class InvoicesService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(InvoicesService.name);
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;
  private readonly deliveries = new Set<Promise<void>>();

  constructor(
    @InjectModel(Invoice.name) private readonly model: Model<InvoiceDocument>,
    private readonly mailer: MailerService,
  ) {}

  onApplicationBootstrap(): void {
    this.schedule(0);
  }
  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    await Promise.all(this.deliveries);
  }

  private queueSend(orderId: string): Promise<void> {
    const delivery = this.sendEmail(orderId)
      .catch(() =>
        this.logger.warn('Email invoice tertunda; akan dicoba ulang'),
      )
      .finally(() => this.deliveries.delete(delivery));
    this.deliveries.add(delivery);
    return delivery;
  }

  private schedule(delay: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      void this.retryEmails()
        .catch(() => this.logger.warn('Pengiriman invoice akan dicoba ulang'))
        .finally(() => this.schedule(60_000));
    }, delay);
    this.timer.unref();
  }

  async issuePaid(input: PaidInvoiceInput): Promise<InvoiceDocument> {
    const number = `INV-${createHash('sha256').update(input.orderId).digest('hex').slice(0, 24).toUpperCase()}`;
    let invoice: InvoiceDocument | null;
    try {
      invoice = await this.model
        .findOneAndUpdate(
          { orderId: input.orderId },
          { $setOnInsert: { ...input, number, emailRetryAt: new Date(0) } },
          { upsert: true, returnDocument: 'after' },
        )
        .exec();
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      invoice = await this.model.findOne({ orderId: input.orderId }).exec();
    }
    if (!invoice) throw new Error('Invoice gagal disimpan');
    // SMTP delivery is independent of payment completion; the persistent queue retries failures.
    void this.queueSend(input.orderId);
    return invoice;
  }

  async numbersFor(orderIds: string[]): Promise<Map<string, string>> {
    if (!orderIds.length) return new Map();
    const rows = await this.model
      .find({ orderId: { $in: orderIds } })
      .select('orderId number')
      .lean()
      .exec();
    return new Map(rows.map((row) => [row.orderId, row.number]));
  }

  /** Unduhan PDF mengalir (StreamableFile) — PDF tidak disangga utuh di RAM. */
  async download(
    orderId: string,
    user: { id: string; role: string },
  ): Promise<{ filename: string; stream: Readable }> {
    const invoice = await this.model
      .findOne({
        orderId,
        ...(user.role === 'admin' ? {} : { userId: user.id }),
      })
      .select(
        'number orderId mock paidAt paymentType buyerName buyerEmail itemTitle amount discountAmount',
      )
      .lean()
      .exec();
    if (!invoice) throw new NotFoundException('Invoice tidak ditemukan');
    return {
      filename: `${invoice.number}.pdf`,
      stream: renderInvoicePdfStream(invoice as unknown as Invoice),
    };
  }

  async retryEmails(): Promise<void> {
    const rows = await this.model
      .find({ emailedAt: null, emailRetryAt: { $lte: new Date() } })
      .select('orderId')
      .sort({ emailRetryAt: 1 })
      .limit(20)
      .lean()
      .exec();
    for (const row of rows) {
      if (this.stopped) break;
      await this.queueSend(row.orderId);
    }
  }

  private async sendEmail(orderId: string): Promise<void> {
    const lease = randomUUID();
    const invoice = await this.model
      .findOneAndUpdate(
        { orderId, emailedAt: null, emailRetryAt: { $lte: new Date() } },
        {
          $set: {
            emailLease: lease,
            emailRetryAt: new Date(Date.now() + 5 * 60_000),
          },
        },
        { returnDocument: 'after' },
      )
      .exec();
    if (!invoice) return;
    try {
      const pdf = await renderInvoicePdf(invoice);
      await this.mailer.send(
        invoice.buyerEmail,
        `${invoice.mock ? '[SIMULASI] ' : ''}Pembayaran berhasil - ${invoice.number}`,
        `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#12233b"><h1 style="color:#2f57ef">MediVista</h1><h2>Pembayaran berhasil</h2><p>Halo ${escapeHtml(invoice.buyerName)},</p><p>Pembayaran <strong>${escapeHtml(invoice.itemTitle)}</strong> telah dikonfirmasi.</p><p>Nomor invoice: <strong>${invoice.number}</strong><br>Nomor pesanan: ${escapeHtml(invoice.orderId)}<br>Total dibayar: <strong>${rupiah(invoice.amount)}</strong><br>Status: <strong>${invoice.mock ? 'LUNAS - SIMULASI' : 'LUNAS'}</strong></p><p>Invoice PDF terlampir. Anda juga dapat mengunduhnya dari riwayat transaksi.</p></div>`,
        true,
        [
          {
            filename: `${invoice.number}.pdf`,
            content: pdf,
            contentType: 'application/pdf',
          },
        ],
      );
      await this.model
        .updateOne(
          { orderId, emailLease: lease },
          {
            $set: { emailedAt: new Date() },
            $unset: { emailLease: 1 },
          },
        )
        .exec();
    } catch {
      await this.model
        .updateOne(
          { orderId, emailLease: lease },
          {
            $set: { emailRetryAt: new Date(Date.now() + 60_000) },
            $unset: { emailLease: 1 },
          },
        )
        .exec();
      this.logger.warn('Email invoice gagal; akan dicoba ulang');
    }
  }
}
