import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'auth_otps', versionKey: false, timestamps: true })
export class AuthOtp {
  @Prop({ type: String, required: true, lowercase: true, trim: true, index: true })
  email!: string;

  @Prop({ type: String, required: true })
  codeHash!: string;

  @Prop({ type: String, required: true, default: 'register' })
  purpose!: string;

  @Prop({ type: Date, required: true, expires: 0 })
  expiresAt!: Date;

  @Prop({ type: Number, default: 0 })
  attempts!: number;
}

export type AuthOtpDocument = HydratedDocument<AuthOtp>;
export const AuthOtpsSchema = SchemaFactory.createForClass(AuthOtp);

AuthOtpsSchema.index({ email: 1, purpose: 1 });

