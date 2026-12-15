import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/** Langganan Pro AI per user — satu dokumen, diperpanjang tiap settlement. */
@Schema({ collection: 'ai_subscriptions', timestamps: true })
export class AiSubscription {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: String, enum: ['pro'], required: true, default: 'pro' })
  plan!: string;

  @Prop({
    type: String,
    enum: ['active', 'expired'],
    required: true,
    default: 'active',
  })
  status!: string;

  @Prop({ type: Date, required: true })
  startedAt!: Date;

  @Prop({ type: Date, required: true })
  expiresAt!: Date;

  @Prop({ type: String, default: '' })
  lastOrderId?: string;

  @Prop({ type: [String], default: [] })
  appliedOrderIds!: string[];
}

export type AiSubscriptionDocument = HydratedDocument<AiSubscription>;
export const AiSubscriptionsSchema =
  SchemaFactory.createForClass(AiSubscription);
