import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'email_challenges', versionKey: false })
export class EmailChallenge {
  @Prop({ type: String, required: true, unique: true })
  tokenHash!: string;

  @Prop({ type: String, required: true })
  email!: string;

  @Prop({ type: String, required: true })
  codeHash!: string;

  @Prop({ type: String })
  name?: string;

  @Prop({ type: String })
  passwordHash?: string;

  @Prop({ type: String })
  googleSubject?: string;

  @Prop({ type: String })
  userId?: string;

  @Prop({ type: Number, required: true, default: 0 })
  attempts!: number;

  @Prop({ type: Number, required: true, default: 1 })
  sendCount!: number;

  @Prop({ type: Date, required: true })
  codeExpiresAt!: Date;

  @Prop({ type: Date, required: true })
  resendAvailableAt!: Date;

  @Prop({ type: Date, required: true, expires: 0 })
  expiresAt!: Date;
}

export type EmailChallengeDocument = HydratedDocument<EmailChallenge>;
export const EmailChallengesSchema =
  SchemaFactory.createForClass(EmailChallenge);
