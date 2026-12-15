import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'coupons', timestamps: true })
export class Coupon {
  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 3,
    maxlength: 40,
    uppercase: true,
  })
  code!: string;

  /** Pemilik kupon (mentor). Kupon hanya berlaku untuk kursus milik mentor ini. */
  @Prop({ type: String, required: true })
  mentorId!: string;

  /** Cakupan: kupon HANYA berlaku untuk kursus-kursus ini (bukan semua kursus). */
  @Prop({ type: [String], required: true, default: [] })
  courseIds!: string[];

  @Prop({ type: String, enum: ['percent', 'fixed'], required: true })
  discountType!: 'percent' | 'fixed';

  @Prop({ type: Number, required: true, min: 1 })
  discountValue!: number;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  maxUses!: number;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  usedCount!: number;

  @Prop({ type: Date })
  validUntil?: Date;

  @Prop({ type: Boolean, required: true, default: true })
  isActive!: boolean;
}

export type CouponDocument = HydratedDocument<
  Coupon,
  { createdAt: Date; updatedAt: Date }
>;
export const CouponsSchema = SchemaFactory.createForClass(Coupon);
CouponsSchema.index({ code: 1 }, { unique: true });
CouponsSchema.index({ mentorId: 1 });
