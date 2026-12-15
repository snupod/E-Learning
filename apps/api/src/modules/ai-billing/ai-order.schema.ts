import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/** Pesanan pembelian AI (langganan Pro / paket token) — orderId berawalan `ai-`. */
@Schema({ collection: 'ai_orders', timestamps: true })
export class AiOrder {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  /** 'pro_monthly' atau id paket token, mis. 'tokens_50k'. */
  @Prop({ type: String, required: true })
  productId!: string;

  @Prop({ type: String })
  productLabel?: string;

  @Prop({ type: String, enum: ['subscription', 'topup'] })
  productKind?: 'subscription' | 'topup';

  @Prop({ type: Number })
  productAmount?: number;

  @Prop({ type: String, required: true })
  orderId!: string;

  @Prop({ type: Number, required: true, min: 0 })
  grossAmount!: number;

  @Prop({
    type: String,
    enum: ['pending', 'settlement', 'expire', 'cancel', 'deny', 'refund'],
    required: true,
    default: 'pending',
  })
  status!: string;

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
}

export type AiOrderDocument = HydratedDocument<
  AiOrder,
  { createdAt: Date; updatedAt: Date }
>;
export const AiOrdersSchema = SchemaFactory.createForClass(AiOrder);
AiOrdersSchema.index({ orderId: 1 }, { unique: true });
AiOrdersSchema.index({ userId: 1, createdAt: -1 });
