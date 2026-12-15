import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'payment_invoices', timestamps: true })
export class Invoice {
  @Prop({ type: String, required: true, unique: true })
  orderId!: string;

  @Prop({ type: String, required: true, unique: true })
  number!: string;

  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true })
  buyerName!: string;

  @Prop({ type: String, required: true })
  buyerEmail!: string;

  @Prop({ type: String, required: true })
  itemTitle!: string;

  @Prop({ type: Number, required: true, min: 0 })
  amount!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  discountAmount!: number;

  @Prop({ type: String, required: true })
  paymentType!: string;

  @Prop({ type: Date, required: true })
  paidAt!: Date;

  @Prop({ type: Boolean, default: false })
  mock!: boolean;

  @Prop({ type: Date })
  emailedAt?: Date;

  @Prop({ type: Date, default: () => new Date(0), index: true })
  emailRetryAt!: Date;

  @Prop({ type: String })
  emailLease?: string;
}

export type InvoiceDocument = HydratedDocument<Invoice>;
export const InvoicesSchema = SchemaFactory.createForClass(Invoice);
