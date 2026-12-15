import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'payout_requests', timestamps: true })
export class PayoutRequest {
  @Prop({ type: String, required: true })
  mentorId!: string;

  @Prop({ type: Number, required: true, min: 0 })
  amount!: number;

  @Prop({
    type: String,
    enum: ['pending', 'paid', 'rejected'],
    required: true,
    default: 'pending',
  })
  status!: 'pending' | 'paid' | 'rejected';

  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 5,
    maxlength: 200,
  })
  bankInfo!: string;

  @Prop({ type: String, default: '', trim: true, maxlength: 300 })
  adminNote?: string;

  @Prop({ type: String, default: '' })
  processedBy?: string;

  @Prop({ type: Date })
  processedAt?: Date;
}

export type PayoutRequestDocument = HydratedDocument<
  PayoutRequest,
  { createdAt: Date; updatedAt: Date }
>;
export const PayoutsSchema = SchemaFactory.createForClass(PayoutRequest);
PayoutsSchema.index({ mentorId: 1, createdAt: -1 });
PayoutsSchema.index({ status: 1, createdAt: -1 });
