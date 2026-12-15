import { z } from 'zod';
import { objectIdsSchema } from '../auth/auth.schemas.js';

const placementIdSchema = z.union([objectIdsSchema, z.literal('')]).optional();

const mcqQuestionSchema = z
  .object({
    prompt: z.string().trim().min(3, 'Pertanyaan minimal 3 karakter').max(500),
    options: z
      .array(z.string().trim().min(1).max(200))
      .min(2, 'Minimal 2 opsi')
      .max(6),
    /** Kunci tunggal — dipakai bila multi bukan true. */
    correctIndex: z.number().int().min(0).optional(),
    /** true = pilihan ganda kompleks (beberapa jawaban benar). */
    multi: z.boolean().optional(),
    /** Kunci jamak — dipakai bila multi true. */
    correctIndexes: z.array(z.number().int().min(0)).optional(),
  })
  .refine(
    (q) => {
      if (q.multi) {
        const keys = [...new Set(q.correctIndexes ?? [])];
        return keys.length >= 1 && keys.every((i) => i < q.options.length);
      }
      return typeof q.correctIndex === 'number' && q.correctIndex < q.options.length;
    },
    {
      path: ['correctIndex'],
      message: 'Kunci jawaban tidak valid terhadap jumlah opsi',
    },
  );

const assignmentBaseSchema = z.object({
  subSectionId: placementIdSchema,
  sectionId: placementIdSchema,
  // Tanpa .default(): default 'essay' di sini ikut terbawa ke assignmentUpdateSchema
  // (.partial()) sehingga PATCH penempatan tanpa field type melabeli ulang tugas
  // pilihan ganda menjadi esai. Default diisi di service saat create.
  type: z.enum(['essay', 'mcq']).optional(),
  title: z.string().trim().min(3, 'Judul minimal 3 karakter').max(160),
  instructions: z
    .string()
    .trim()
    .min(10, 'Instruksi minimal 10 karakter')
    .max(10000),
  questions: z.array(mcqQuestionSchema).max(50).optional(),
  isPreview: z.boolean().optional(),
  dueAt: z
    .union([z.string().datetime({ offset: true }), z.literal('')])
    .optional(),
  maxScore: z.number().int().min(1).max(100).optional(),
  passScore: z.number().int().min(0).max(100).optional(),
  maxAttempts: z.number().int().min(0).max(20).optional(),
  showAnswers: z.boolean().optional(),
});

export const assignmentCreateSchema = assignmentBaseSchema.refine(
  (v) => v.type !== 'mcq' || (v.questions?.length ?? 0) >= 1,
  {
    message: 'Tugas pilihan ganda wajib memiliki minimal 1 soal',
    path: ['questions'],
  },
);

export const assignmentUpdateSchema = assignmentBaseSchema.partial().extend({
  /** Urutan tampil di dalam bab/unit (satu ruang nomor dengan urutan materi). */
  order: z.number().int().min(0).max(1_000_000).optional(),
});

const attachmentKeySchema = z
  .string()
  .trim()
  .regex(
    /^attachment\/[A-Za-z0-9][A-Za-z0-9._-]*$/,
    'Key lampiran tidak valid',
  );

export const submissionCreateSchema = z
  .object({
    text: z.string().trim().max(20000).optional(),
    fileKey: attachmentKeySchema.optional(),
    fileName: z.string().trim().min(1).max(180).optional(),
    /** Jawaban pilihan ganda (sesuai urutan soal): angka untuk soal tunggal,
     *  array angka untuk soal multi-jawaban. */
    answers: z
      .array(
        z.union([
          z.number().int().min(-1).max(9),
          z.array(z.number().int().min(0).max(9)).max(9),
        ]),
      )
      .max(100)
      .optional(),
  })
  .refine(
    (v) =>
      (v.text !== undefined && v.text.length > 0) ||
      v.fileKey !== undefined ||
      (v.answers !== undefined && v.answers.length > 0),
    {
      message: 'Isi jawaban, lampirkan file, atau pilih jawaban',
      path: ['text'],
    },
  )
  .refine((v) => v.fileKey === undefined || v.fileName !== undefined, {
    message: 'Nama file wajib disertakan',
    path: ['fileName'],
  });

export const submissionGradeSchema = z.object({
  score: z.number().min(0).max(100),
  feedback: z.string().trim().max(2000).optional(),
});

export type AssignmentCreateInput = z.infer<typeof assignmentCreateSchema>;
export type AssignmentUpdateInput = z.infer<typeof assignmentUpdateSchema>;
export type SubmissionCreateInput = z.infer<typeof submissionCreateSchema>;
export type SubmissionGradeInput = z.infer<typeof submissionGradeSchema>;
