import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'assignments', timestamps: true })
export class Assignment {
  @Prop({ type: String, required: true })
  courseId!: string;

  @Prop({ type: String, required: true })
  mentorId!: string;

  /** Opsional: unit (sub-bab) tempat tugas ditempel. */
  @Prop({ type: String, default: '' })
  subSectionId?: string;

  /** Opsional: bab (section) tempat tugas ditempel — bila bukan unit spesifik. */
  @Prop({ type: String, default: '' })
  sectionId?: string;

  /** Urutan tampil di dalam bab/unit — satu ruang nomor dengan urutan materi. */
  @Prop({ type: Number, required: true, min: 0, default: 0 })
  order!: number;

  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 3,
    maxlength: 160,
  })
  title!: string;

  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 10,
    maxlength: 10000,
  })
  instructions!: string;

  /** 'essay' = kumpul teks/file, dinilai manual. 'mcq' = pilihan ganda, nilai otomatis. */
  @Prop({
    type: String,
    enum: ['essay', 'mcq'],
    required: true,
    default: 'essay',
  })
  type!: 'essay' | 'mcq';

  /** Soal untuk tugas pilihan ganda. */
  @Prop({ type: [Object], default: [] })
  questions?: AssignmentQuestion[];

  /** Tandai tugas sebagai pratinjau gratis (bisa dilihat tanpa enroll). */
  @Prop({ type: Boolean, default: false })
  isPreview?: boolean;

  @Prop({ type: Date })
  dueAt?: Date;

  @Prop({ type: Number, required: true, min: 1, max: 100, default: 100 })
  maxScore!: number;

  /** Batas nilai kelulusan minimal (khususnya untuk tipe 'mcq'). */
  @Prop({ type: Number, min: 0, max: 100, default: 70 })
  passScore?: number;

  /** Maksimal percobaan mengerjakan (khususnya untuk tipe 'mcq'). 0 = tanpa batas. */
  @Prop({ type: Number, min: 0, max: 20, default: 3 })
  maxAttempts?: number;

  /** Tampilkan kunci jawaban benar ke siswa setelah mengumpulkan (tipe 'mcq'). */
  @Prop({ type: Boolean, default: false })
  showAnswers?: boolean;
}

export interface AssignmentQuestion {
  prompt: string;
  options: string[];
  /** Jawaban benar tunggal (dipakai bila multi bukan true; divalidasi zod). */
  correctIndex?: number;
  /** true = pilihan ganda kompleks: beberapa jawaban benar. */
  multi?: boolean;
  /** Indeks jawaban benar (dipakai bila multi true). */
  correctIndexes?: number[];
}

export type AssignmentDocument = HydratedDocument<
  Assignment,
  { createdAt: Date; updatedAt: Date }
>;
export const AssignmentsSchema = SchemaFactory.createForClass(Assignment);
AssignmentsSchema.index({ courseId: 1, createdAt: -1 });

@Schema({ collection: 'assignment_submissions', timestamps: true })
export class AssignmentSubmission {
  @Prop({ type: String, required: true })
  assignmentId!: string;

  @Prop({ type: String, required: true })
  courseId!: string;

  @Prop({ type: String, required: true })
  studentId!: string;

  @Prop({ type: String, trim: true, maxlength: 20000, default: '' })
  text?: string;

  /** Lampiran opsional (kind 'attachment' di media). */
  @Prop({ type: String, default: '' })
  fileKey?: string;

  @Prop({ type: String, default: '' })
  fileName?: string;

  /** Jawaban pilihan ganda per soal: angka (soal tunggal) atau array angka (soal multi-jawaban). */
  @Prop({ type: [Object], default: [] })
  answers?: Array<number | number[]>;

  /** 'submitted' = menunggu nilai; 'graded' = sudah dinilai. */
  @Prop({
    type: String,
    enum: ['submitted', 'graded'],
    required: true,
    default: 'submitted',
  })
  status!: 'submitted' | 'graded';

  @Prop({ type: Number, min: 0 })
  score?: number;

  @Prop({ type: Number, min: 0, default: 0 })
  attemptsUsed?: number;

  @Prop({ type: Boolean, default: false })
  passed?: boolean;

  @Prop({ type: Number, min: 0, default: 0 })
  correctCount?: number;

  @Prop({ type: Number, min: 0, default: 0 })
  totalQuestions?: number;

  @Prop({ type: String, default: '' })
  feedback?: string;

  @Prop({ type: String, default: '' })
  gradedBy?: string;

  @Prop({ type: Date })
  gradedAt?: Date;
}

export type AssignmentSubmissionDocument = HydratedDocument<
  AssignmentSubmission,
  { createdAt: Date; updatedAt: Date }
>;
export const AssignmentSubmissionsSchema =
  SchemaFactory.createForClass(AssignmentSubmission);
AssignmentSubmissionsSchema.index(
  { assignmentId: 1, studentId: 1 },
  { unique: true },
);
AssignmentSubmissionsSchema.index({ courseId: 1, studentId: 1 });
AssignmentSubmissionsSchema.index({ studentId: 1, courseId: 1 });
