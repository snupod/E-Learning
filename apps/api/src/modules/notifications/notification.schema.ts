import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ _id: false })
export class NotificationRef {
  @Prop({ type: String, default: '' })
  kind?: string;

  @Prop({ type: String, default: '' })
  id?: string;

  @Prop({ type: String, default: '' })
  courseId?: string;
}

@Schema({ collection: 'notifications', timestamps: true })
export class Notification {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 80 })
  type!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 160 })
  title!: string;

  @Prop({ type: String, trim: true, maxlength: 1000, default: '' })
  body?: string;

  @Prop({ type: NotificationRef, default: () => ({}) })
  ref?: NotificationRef;

  @Prop({ type: Date, default: null })
  readAt?: Date | null;
}

export type NotificationDocument = HydratedDocument<
  Notification,
  { createdAt: Date; updatedAt: Date }
>;
export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });
