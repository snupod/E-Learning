import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export interface DiscussionReplyEntry {
  userId: string;
  body: string;
  parentReplyId?: string;
  createdAt?: Date;
}

@Schema({ collection: 'discussion_threads', timestamps: true })
export class DiscussionThread {
  @Prop({ type: String, required: true })
  courseId!: string;

  @Prop({ type: String })
  lectureId?: string;

  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 3,
    maxlength: 2000,
  })
  body!: string;

  @Prop({
    type: [
      {
        userId: { type: String, required: true },
        body: {
          type: String,
          required: true,
          trim: true,
          minlength: 2,
          maxlength: 2000,
        },
        parentReplyId: { type: String },
        createdAt: { type: Date, default: () => new Date() },
      },
    ],
    default: [],
  })
  replies!: DiscussionReplyEntry[];
}

export type DiscussionThreadDocument = HydratedDocument<
  DiscussionThread,
  { createdAt: Date; updatedAt: Date }
>;
export const DiscussionsSchema = SchemaFactory.createForClass(DiscussionThread);
DiscussionsSchema.index({ courseId: 1, createdAt: -1 });
DiscussionsSchema.index({ lectureId: 1 });
