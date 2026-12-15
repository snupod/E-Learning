import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'announcements', timestamps: true })
export class Announcement {
  @Prop({ type: String, required: true, index: true })
  courseId!: string;

  @Prop({ type: String, required: true })
  authorId!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 160 })
  title!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 5000 })
  body!: string;
}

export type AnnouncementDocument = HydratedDocument<
  Announcement,
  { createdAt: Date; updatedAt: Date }
>;
export const AnnouncementSchema = SchemaFactory.createForClass(Announcement);
AnnouncementSchema.index({ courseId: 1, createdAt: -1 });
