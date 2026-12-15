import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/** Rekap pemakaian harian per user untuk kuota Free dan statistik. */
@Schema({ collection: 'ai_usage_daily', versionKey: false })
export class AiUsageDaily {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  /** Tanggal UTC 'YYYY-MM-DD'. */
  @Prop({ type: String, required: true })
  date!: string;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  userMessages!: number;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  tokensUsed!: number;

  /** Rincian token harian (untuk pricing per 1M: input/output/cache). */
  @Prop({ type: Number, required: true, default: 0, min: 0 })
  inputTokens!: number;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  outputTokens!: number;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  cacheTokens!: number;

  /** Total biaya terpakai hari ini (IDR, bisa desimal kecil). */
  @Prop({ type: Number, required: true, default: 0, min: 0 })
  costUsed!: number;
}

export type AiUsageDailyDocument = HydratedDocument<AiUsageDaily>;
export const AiUsageDailySchema = SchemaFactory.createForClass(AiUsageDaily);
AiUsageDailySchema.index({ userId: 1, date: 1 }, { unique: true });
