import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'certificates', timestamps: true })
export class Certificate {
  @Prop({ type: String, required: true, uppercase: true })
  code!: string;

  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true })
  courseId!: string;

  @Prop({ type: String, required: true })
  mentorId!: string;

  @Prop({ type: String, required: true })
  pdfKey!: string;

  @Prop({ type: Date, required: true })
  issuedAt!: Date;

  @Prop({ type: String, required: true, default: 'lms' })
  platform?: string;

  /** Antrean render PDF: 'processing' → 'ready'. Dokumen lama tanpa status dianggap 'ready'. */
  @Prop({ type: String, enum: ['processing', 'ready'], default: 'ready' })
  status!: 'processing' | 'ready';

  /** Snapshot data render — pekerja antrean tidak mengambil ulang course/user. */
  @Prop({ type: Object })
  meta?: {
    recipientName: string;
    courseTitle: string;
    mentorName: string;
    mentorRole: string;
    platform: string;
    template?: {
      imageKey?: string;
      namePos?: { x: number; y: number };
      codePos?: { x: number; y: number };
      nameFontSize?: number;
      codeFontSize?: number;
    };
  };

  /** Sewa pekerjaan (lease) agar dua instance API tidak merender dobel. */
  @Prop({ type: Date })
  leaseUntil?: Date;

  @Prop({ type: Number, default: 0 })
  attempts?: number;
}

export type CertificateDocument = HydratedDocument<Certificate>;
export const CertificatesSchema = SchemaFactory.createForClass(Certificate);
CertificatesSchema.index({ code: 1 }, { unique: true });
CertificatesSchema.index({ userId: 1, courseId: 1 }, { unique: true });
CertificatesSchema.index({ userId: 1, issuedAt: -1 });
