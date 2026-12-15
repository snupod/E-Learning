import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'refresh_sessions', versionKey: false })
export class RefreshSession {
  @Prop({ type: String, required: true, index: true })
  userId!: string;

  @Prop({ type: String, required: true, unique: true })
  tokenHash!: string;

  @Prop({ type: Date, required: true, expires: 0 })
  expiresAt!: Date;

  @Prop({ type: String, default: '' })
  userAgent?: string;
}

export type RefreshSessionDocument = HydratedDocument<RefreshSession>;
export const RefreshSessionsSchema =
  SchemaFactory.createForClass(RefreshSession);
