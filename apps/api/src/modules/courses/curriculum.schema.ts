import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'sections', timestamps: true })
export class Section {
  @Prop({ type: String, required: true })
  courseId!: string;

  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 120,
  })
  title!: string;

  @Prop({ type: Number, required: true, min: 0, default: 0 })
  order!: number;
}

export type SectionDocument = HydratedDocument<Section>;
export const SectionsSchema = SchemaFactory.createForClass(Section);
SectionsSchema.index({ courseId: 1, order: 1 });
SectionsSchema.index({ courseId: 1, title: 1 });

@Schema({ collection: 'subsections', timestamps: true })
export class SubSection {
  @Prop({ type: String, required: true })
  courseId!: string;

  @Prop({ type: String, required: true })
  sectionId!: string;

  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 120,
  })
  title!: string;

  @Prop({ type: Number, required: true, min: 0, default: 0 })
  order!: number;
}

export type SubSectionDocument = HydratedDocument<SubSection>;
export const SubSectionsSchema = SchemaFactory.createForClass(SubSection);
SubSectionsSchema.index({ sectionId: 1, order: 1 });
SubSectionsSchema.index({ courseId: 1, sectionId: 1 });

@Schema({ collection: 'lectures', timestamps: true })
export class Lecture {
  @Prop({ type: String, required: true })
  courseId!: string;

  @Prop({ type: String, required: true })
  sectionId!: string;

  /** Kosong = materi langsung di bab (kompatibel data lama). */
  @Prop({ type: String, default: '' })
  subSectionId?: string;

  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 160,
  })
  title!: string;

  @Prop({
    type: String,
    enum: ['video', 'article', 'quiz', 'file', 'discussion'],
    required: true,
  })
  type!: 'video' | 'article' | 'quiz' | 'file' | 'discussion';

  @Prop({ type: String, trim: true, maxlength: 60000 })
  contentBody?: string;

  @Prop({ type: String, default: '' })
  videoKey?: string;

  @Prop({ type: String, default: '' })
  materialKey?: string;

  @Prop({ type: String, trim: true, maxlength: 180 })
  materialName?: string;

  /** Izin mentor: siswa boleh mengunduh file (selain preview inline). */
  @Prop({ type: Boolean, default: false })
  materialDownloadable?: boolean;

  @Prop({ type: Number, min: 0, default: 0 })
  durationSec?: number;

  @Prop({ type: Boolean, default: false })
  isPreview?: boolean;

  @Prop({ type: Number, required: true, min: 0, default: 0 })
  order!: number;

  @Prop({ type: Object })
  quiz?: LectureQuiz;
}

export interface LectureQuizQuestion {
  prompt: string;
  /** 'mcq' (default untuk data lama tanpa type) atau 'essay'. */
  type?: 'mcq' | 'essay';
  /** Hanya untuk mcq. */
  options?: string[];
  /** Hanya untuk mcq. */
  answerIndex?: number;
}

export interface LectureQuiz {
  passScore: number;
  maxAttempts: number;
  questions: LectureQuizQuestion[];
  /** Bila true, siswa melihat penanda benar/salah + kunci jawaban MCQ setelah mengirim. */
  showAnswers?: boolean;
}

export type LectureDocument = HydratedDocument<Lecture>;
export const LecturesSchema = SchemaFactory.createForClass(Lecture);
LecturesSchema.index({ sectionId: 1, order: 1 });
LecturesSchema.index({ courseId: 1, sectionId: 1 });
LecturesSchema.index({ subSectionId: 1, order: 1 });
