import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import type { TransactionStatus } from '../../shared/index.js';

@Schema({ collection: 'transactions', timestamps: true })
export class Transaction {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true })
  courseId!: string;

  @Prop({ type: String, required: true })
  mentorId!: string;

  @Prop({ type: String, required: true })
  orderId!: string;

  @Prop({ type: Number, required: true, min: 0 })
  grossAmount!: number;

  @Prop({ type: String, default: '', uppercase: true })
  couponCode?: string;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  discountAmount!: number;

  @Prop({
    type: String,
    enum: ['pending', 'settlement', 'expire', 'cancel', 'deny', 'refund'],
    required: true,
    default: 'pending',
  })
  status!: TransactionStatus;

  @Prop({ type: String, default: '' })
  snapToken?: string;

  @Prop({ type: String, default: '' })
  redirectUrl?: string;

  @Prop({ type: String, default: '' })
  paymentType?: string;

  @Prop({ type: Object })
  webhookPayload?: Record<string, unknown>;

  @Prop({ type: Date })
  settledAt?: Date;

  @Prop({ type: Boolean, default: false })
  fulfillmentPending!: boolean;

  @Prop({ type: String })
  fulfillmentLease?: string;

  @Prop({ type: Date })
  fulfillmentLeaseUntil?: Date;

  /** Kapan terakhir kali status ditanyakan ke Midtrans (mengatur jeda job rekonsiliasi). */
  @Prop({ type: Date })
  lastSyncedAt?: Date;
}

export type TransactionDocument = HydratedDocument<
  Transaction,
  { createdAt: Date; updatedAt: Date }
>;
export type EarningsLedgerDocument = HydratedDocument<EarningsLedger>;

export const TransactionsSchema = SchemaFactory.createForClass(Transaction);
TransactionsSchema.index({ orderId: 1 }, { unique: true });
TransactionsSchema.index({ userId: 1, createdAt: -1 });
TransactionsSchema.index({ status: 1, createdAt: -1 });

@Schema({ collection: 'earnings_ledger', timestamps: true })
export class EarningsLedger {
  @Prop({ type: String, required: true, unique: true })
  transactionId!: string;

  @Prop({ type: String, required: true })
  mentorId!: string;

  @Prop({ type: Number, required: true, min: 0 })
  gross!: number;

  @Prop({ type: Number, required: true, min: 0, max: 100 })
  platformFeePercent!: number;

  @Prop({ type: Number, required: true, min: 0 })
  net!: number;

  @Prop({ type: Date })
  settledAt?: Date;
}

export const EarningsLedgerSchema =
  SchemaFactory.createForClass(EarningsLedger);
EarningsLedgerSchema.index({ mentorId: 1, createdAt: -1 });
