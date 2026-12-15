import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/**
 * Buku besar kredit token AI. Saldo user = penjumlahan kolom `delta`
 * (positif = pembelian, negatif = pemakaian).
 */
@Schema({ collection: 'ai_credit_ledger', timestamps: true })
export class AiCreditLedger {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: Number, required: true })
  delta!: number;

  @Prop({
    type: String,
    enum: ['purchase', 'consume', 'adjust'],
    required: true,
  })
  reason!: string;

  @Prop({ type: String, default: '' })
  orderId?: string;

  @Prop({ type: String, default: '' })
  note?: string;
}

export type AiCreditLedgerDocument = HydratedDocument<
  AiCreditLedger,
  { createdAt: Date; updatedAt: Date }
>;
export const AiCreditLedgerSchema = SchemaFactory.createForClass(AiCreditLedger);
AiCreditLedgerSchema.index({ userId: 1, createdAt: -1 });
