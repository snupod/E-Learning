import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'notes', timestamps: true })
export class Note {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true })
  courseId!: string;

  @Prop({ type: String, required: true })
  lectureId!: string;

  @Prop({ type: String, trim: true, maxlength: 10000, default: '' })
  body!: string;
}

export type NoteDocument = HydratedDocument<
  Note,
  { createdAt: Date; updatedAt: Date }
>;
export const NoteSchema = SchemaFactory.createForClass(Note);
NoteSchema.index({ userId: 1, courseId: 1, lectureId: 1 }, { unique: true });
NoteSchema.index({ userId: 1, courseId: 1, updatedAt: -1 });
