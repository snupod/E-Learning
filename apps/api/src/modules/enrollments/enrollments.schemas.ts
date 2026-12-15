import { z } from 'zod';
import { objectIdsSchema } from '../auth/auth.schemas.js';

export const enrollSchema = z.object({
  courseId: objectIdsSchema,
});

export const markCompleteSchema = z.object({
  lectureId: objectIdsSchema,
});

export const savePositionSchema = z.object({
  durationSec: z
    .number()
    .min(0)
    .max(60 * 60 * 12)
    .optional(),
  finished: z.boolean().optional(),
  positionSec: z
    .number()
    .int()
    .min(0)
    .max(60 * 60 * 12),
});

export const adminGrantEnrollmentSchema = z.object({
  userId: objectIdsSchema,
  courseId: objectIdsSchema,
});

const mcqQuestionSchema = z
  .object({
    type: z.literal('mcq').optional(),
    prompt: z.string().trim().min(3, 'Pertanyaan minimal 3 karakter').max(500),
    options: z
      .array(z.string().trim().min(1).max(200))
      .min(2, 'Minimal 2 opsi')
      .max(6),
    answerIndex: z.number().int().min(0),
  })
  .refine((q) => q.answerIndex < q.options.length, {
    path: ['answerIndex'],
    message: 'answerIndex melebihi jumlah opsi',
  });

const essayQuestionSchema = z.object({
  type: z.literal('essay'),
  prompt: z.string().trim().min(3, 'Pertanyaan minimal 3 karakter').max(500),
});

export const questionSchema = z.union([essayQuestionSchema, mcqQuestionSchema]);

export const quizSetSchema = z.object({
  passScore: z.number().int().min(10).max(100).default(70),
  maxAttempts: z.number().int().min(1).max(10).default(3),
  questions: z.array(questionSchema).min(1, 'Minimal satu pertanyaan').max(50),
  /** Opsi mentor: tampilkan penanda benar/salah + kunci MCQ ke siswa setelah submit. */
  showAnswers: z.boolean().optional().default(false),
});

export const quizAttemptSchema = z.object({
  /** Jawaban per pertanyaan: angka indeks untuk mcq, teks untuk esai. */
  answers: z
    .array(
      z.union([
        z.number().int().min(-1).max(9),
        z.string().trim().min(1).max(5000),
      ]),
    )
    .max(100),
});

/** Instructor menilai esai: skor akhir 0-100 menggantikan skor otomatis MCQ. */
export const essayGradeSchema = z.object({
  score: z.number().int().min(0).max(100),
  feedback: z.string().trim().max(2000).optional(),
});

export type EnrollInput = z.infer<typeof enrollSchema>;
export type MarkCompleteInput = z.infer<typeof markCompleteSchema>;
export type SavePositionInput = z.infer<typeof savePositionSchema>;
export type AdminGrantEnrollmentInput = z.infer<
  typeof adminGrantEnrollmentSchema
>;
export type QuizSetInput = z.infer<typeof quizSetSchema>;
export type QuizAttemptInput = z.infer<typeof quizAttemptSchema>;
export type EssayGradeInput = z.infer<typeof essayGradeSchema>;
