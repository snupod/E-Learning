import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export interface AiAttachment {
  name: string;
  size: number;
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  text: string;
  attachments?: AiAttachment[];
  createdAt: Date;
}

/** Sesi percakapan AI workspace milik satu user. */
@Schema({ collection: 'ai_sessions', timestamps: true })
export class AiSession {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, enum: ['documents', 'medical'], required: true })
  tool!: string;

  @Prop({ type: String, required: true, default: 'Percakapan baru' })
  title!: string;

  @Prop({
    type: [
      {
        role: { type: String, enum: ['user', 'assistant'], required: true },
        text: { type: String, required: true },
        attachments: [{ name: String, size: Number }],
        createdAt: { type: Date, default: Date.now },
      },
    ],
    default: [],
  })
  messages!: AiChatMessage[];
}

export type AiSessionDocument = HydratedDocument<
  AiSession,
  { createdAt: Date; updatedAt: Date }
>;
export const AiSessionsSchema = SchemaFactory.createForClass(AiSession);
AiSessionsSchema.index({ userId: 1, updatedAt: -1 });
