import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/**
 * Token SSO sekali-pakai untuk menukar sesi LMS menjadi sesi aplikasi
 * ekosistem (mis. AI Tools) yang berjalan di domain berbeda.
 * Token disimpan ter-hash (sha256), berumur pendek (TTL index MongoDB),
 * dan langsung ditandai terpakai saat ditukar.
 */
@Schema({ collection: 'sso_tokens', versionKey: false })
export class SsoToken {
  @Prop({ type: String, required: true, unique: true })
  tokenHash!: string;

  @Prop({ type: String, required: true, index: true })
  userId!: string;

  /** Identifikasi aplikasi penerima, mis. 'ai-tools'. */
  @Prop({ type: String, required: true, default: 'ai-tools' })
  appId!: string;

  @Prop({ type: Date, required: true, expires: 0 })
  expiresAt!: Date;

  @Prop({ type: Date })
  usedAt?: Date;

  @Prop({ type: String, default: '' })
  userAgent?: string;
}

export type SsoTokenDocument = HydratedDocument<SsoToken>;
export const SsoTokensSchema = SchemaFactory.createForClass(SsoToken);
