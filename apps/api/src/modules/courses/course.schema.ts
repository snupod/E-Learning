import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import type {
  CourseDifficulty,
  CourseLanguage,
  CourseStatus,
} from '../../shared/index.js';

@Schema({ collection: 'courses', timestamps: true })
export class Course {
  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 4,
    maxlength: 140,
  })
  title!: string;

  @Prop({ type: String, required: true, trim: true })
  slug!: string;

  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 10,
    maxlength: 300,
  })
  summary!: string;

  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 30,
    maxlength: 20000,
  })
  description!: string;

  @Prop({ type: String, required: true })
  mentorId!: string;

  @Prop({ type: String, required: true })
  categoryId!: string;

  @Prop({ type: Number, required: true, min: 0, default: 0 })
  price!: number;

  @Prop({
    type: String,
    enum: ['beginner', 'intermediate', 'advanced'],
    required: true,
    default: 'beginner',
  })
  difficulty!: CourseDifficulty;

  @Prop({ type: String, enum: ['id', 'en'], required: true, default: 'id' })
  language!: CourseLanguage;

  @Prop({ type: String, default: 'IDR' })
  currency?: string;

  @Prop({ type: String, default: '' })
  thumbnailKey?: string;

  /** Video promosi kursus (opsional) — key di storage: video/<uuid>.<ext>. */
  @Prop({ type: String, default: '' })
  promoVideoKey?: string;

  @Prop({
    type: String,
    enum: ['draft', 'pending_review', 'published', 'rejected', 'archived'],
    required: true,
    default: 'draft',
  })
  status!: CourseStatus;

  /**
   * Status kursus sebelum dipindahkan ke arsip.
   * Dipakai untuk mengembalikan status asli (mis. published) saat mentor membatalkan arsip.
   */
  @Prop({
    type: String,
    enum: ['draft', 'pending_review', 'published', 'rejected'],
    default: null,
  })
  statusBeforeArchived?: CourseStatus | null;

  @Prop({ type: String, trim: true, maxlength: 500 })
  rejectionNote?: string;

  @Prop({ type: [String], default: [] })
  learnings!: string[];

  @Prop({ type: [String], default: [] })
  requirements!: string[];

  /** Ditampilkan di landing "Program Unggulan" (diatur admin). */
  @Prop({ type: Boolean, default: false })
  featured!: boolean;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  studentsCount!: number;

  @Prop({ type: Number, required: true, default: 0, min: 0, max: 5 })
  ratingAvg!: number;

  @Prop({ type: Number, required: true, default: 0, min: 0 })
  ratingCount!: number;

  /**
   * Template desain sertifikat. Semua posisi dalam PERSEN (0-100) terhadap
   * lebar/tinggi gambar desain agar PDF akhir resolusi-independen.
   */
  @Prop({
    type: {
      imageKey: { type: String, required: true },
      namePos: {
        type: {
          x: { type: Number, required: true },
          y: { type: Number, required: true },
        },
        required: true,
      },
      codePos: {
        type: {
          x: { type: Number, required: true },
          y: { type: Number, required: true },
        },
        required: true,
      },
      nameFontSize: { type: Number },
      codeFontSize: { type: Number },
    },
    default: null,
  })
  certificateTemplate?: CertificateTemplateConfig | null;

  /**
   * Pesan otomatis ke siswa (opsional): tampil sebagai notifikasi saat siswa
   * enroll dan saat menyelesaikan kursus. Kosong = tidak ada pesan.
   */
  @Prop({ type: String, trim: true, maxlength: 1000, default: '' })
  welcomeMessage?: string;

  @Prop({ type: String, trim: true, maxlength: 1000, default: '' })
  congratsMessage?: string;
}

export interface CertificateTemplateConfig {
  imageKey: string;
  namePos: { x: number; y: number };
  codePos: { x: number; y: number };
  nameFontSize?: number;
  codeFontSize?: number;
}

export type CourseDocument = HydratedDocument<
  Course,
  { createdAt: Date; updatedAt: Date }
>;
export const CoursesSchema = SchemaFactory.createForClass(Course);
CoursesSchema.index({ slug: 1 }, { unique: true });
CoursesSchema.index({ mentorId: 1, status: 1 });
CoursesSchema.index({ categoryId: 1, status: 1 });
CoursesSchema.index({ status: 1, createdAt: -1 });
CoursesSchema.index({ status: 1, studentsCount: -1 });
