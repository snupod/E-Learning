import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import type { EnrollmentSource } from '../../shared/index.js';

@Schema({ collection: 'enrollments', timestamps: true })
export class Enrollment {
  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: String, required: true })
  courseId!: string;

  @Prop({
    type: String,
    enum: ['free', 'purchased', 'manual'],
    required: true,
    default: 'free',
  })
  source!: EnrollmentSource;

  @Prop({ type: Number, required: true, min: 0, max: 100, default: 0 })
  progressPercent!: number;

  @Prop({ type: String, default: '' })
  lastLectureId?: string;

  @Prop({ type: Date })
  completedAt?: Date;
}

export type EnrollmentDocument = HydratedDocument<
  Enrollment,
  { createdAt: Date; updatedAt: Date }
>;
export const EnrollmentsSchema = SchemaFactory.createForClass(Enrollment);
EnrollmentsSchema.index({ userId: 1, courseId: 1 }, { unique: true });
EnrollmentsSchema.index({ courseId: 1 });
EnrollmentsSchema.index({ userId: 1, createdAt: -1 });

@Schema({ collection: 'lecture_progress', timestamps: true })
export class LectureProgress {
  @Prop({ type: String, required: true })
  enrollmentId!: string;

  @Prop({ type: String, required: true })
  lectureId!: string;

  @Prop({ type: String, required: true })
  courseId!: string;

  @Prop({ type: Boolean, required: true, default: false })
  completed!: boolean;

  @Prop({ type: Number, min: 0, default: 0 })
  positionSec?: number;

  @Prop({ type: Date })
  videoStartedAt?: Date;

  @Prop({ type: Boolean, default: false })
  videoFinished?: boolean;

  @Prop({ type: Date })
  lastWatchedAt?: Date;

  @Prop({ type: Date })
  completedAt?: Date;
}

export type LectureProgressDocument = HydratedDocument<
  LectureProgress,
  { createdAt?: Date; updatedAt?: Date }
>;
export const LectureProgressSchema =
  SchemaFactory.createForClass(LectureProgress);
LectureProgressSchema.index(
  { enrollmentId: 1, lectureId: 1 },
  { unique: true },
);
LectureProgressSchema.index({ courseId: 1, completed: 1 });

@Schema({ collection: 'quiz_attempts', timestamps: true, versionKey: false })
export class QuizAttempt {
  @Prop({ type: String, required: true })
  enrollmentId!: string;

  @Prop({ type: String, required: true })
  lectureId!: string;

  @Prop({ type: String, required: true })
  userId!: string;

  @Prop({ type: [Number], required: true, default: [] })
  answers!: number[];

  /** Jawaban esai (teks), urut sesuai pertanyaan esai. */
  @Prop({ type: [String], default: [] })
  essayAnswers?: string[];

  @Prop({ type: Number, required: true, min: 0, max: 100 })
  score!: number;

  @Prop({ type: Boolean, required: true, default: false })
  passed!: boolean;

  /** 'auto' = MCQ murni langsung dinilai; 'pending' = menunggu penilaian esai; 'graded' = sudah dinilai instructor. */
  @Prop({
    type: String,
    enum: ['auto', 'pending', 'graded'],
    required: true,
    default: 'auto',
  })
  status!: 'auto' | 'pending' | 'graded';

  @Prop({ type: String, default: '' })
  feedback?: string;

  @Prop({ type: String, default: '' })
  gradedBy?: string;

  @Prop({ type: Date })
  gradedAt?: Date;
}

export type QuizAttemptDocument = HydratedDocument<
  QuizAttempt,
  { createdAt?: Date; updatedAt?: Date }
>;
export const QuizAttemptsSchema = SchemaFactory.createForClass(QuizAttempt);
QuizAttemptsSchema.index({ enrollmentId: 1, lectureId: 1, createdAt: -1 });
QuizAttemptsSchema.index({ userId: 1, createdAt: -1 });
