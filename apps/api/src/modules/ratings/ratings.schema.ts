import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'ratings', timestamps: true })
export class Rating {
  @Prop({ type: String, required: true })
  courseId!: string;

  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: Number, required: true, min: 1, max: 5 })
  rating!: number;

  @Prop({ type: String, trim: true, maxlength: 1000 })
  review?: string;

  @Prop({ type: String, trim: true, maxlength: 1000, default: '' })
  mentorReply?: string;

  @Prop({ type: Date })
  repliedAt?: Date;
}

export type RatingDocument = HydratedDocument<
  Rating,
  { createdAt: Date; updatedAt: Date }
>;
export const RatingsSchema = SchemaFactory.createForClass(Rating);
RatingsSchema.index({ userId: 1, courseId: 1 }, { unique: true });
RatingsSchema.index({ courseId: 1, createdAt: -1 });
