import { z } from 'zod';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import {
  COURSE_DIFFICULTIES,
  COURSE_LANGUAGES,
  LECTURE_TYPES,
} from '../../shared/index.js';

export const createCourseSchema = z.object({
  title: z.string().trim().min(4, 'Judul minimal 4 karakter').max(140),
  categoryId: objectIdsSchema,
  summary: z.string().trim().min(10, 'Ringkasan minimal 10 karakter').max(300),
  description: z
    .string()
    .trim()
    .min(
      100,
      'Deskripsi minimal 100 karakter agar calon siswa paham isi kursus',
    )
    .max(20000),
  price: z
    .number()
    .int()
    .min(0)
    .max(10_000_000)
    .refine(
      (value) => value === 0 || value >= 1000,
      'Harga kursus berbayar minimal Rp1.000; isi 0 untuk kursus gratis',
    )
    .default(0),
  difficulty: z.enum(COURSE_DIFFICULTIES).default('beginner'),
  language: z.enum(COURSE_LANGUAGES).default('id'),
  learnings: z
    .array(
      z
        .string()
        .trim()
        .min(2, 'Setiap poin yang dipelajari minimal 2 karakter')
        .max(120, 'Setiap poin yang dipelajari maksimal 120 karakter (pisahkan per baris)'),
    )
    .max(12, 'Maksimal 12 poin yang dipelajari')
    .default([]),
  requirements: z
    .array(
      z
        .string()
        .trim()
        .min(2, 'Setiap poin prasyarat minimal 2 karakter')
        .max(160, 'Setiap poin prasyarat maksimal 160 karakter (pisahkan per baris)'),
    )
    .max(12, 'Maksimal 12 poin prasyarat')
    .default([]),
  thumbnailKey: z
    .string()
    .trim()
    .regex(/^thumbnail\/[A-Za-z0-9][A-Za-z0-9._-]*$/)
    .optional()
    .or(z.literal('')),
  promoVideoKey: z
    .string()
    .trim()
    .regex(/^video\/[A-Za-z0-9][A-Za-z0-9._-]*$/)
    .optional()
    .or(z.literal('')),
});

export const updateCourseSchema = z.object({
  title: z.string().trim().min(4, 'Judul minimal 4 karakter').max(140).optional(),
  categoryId: objectIdsSchema.optional(),
  summary: z.string().trim().min(10, 'Ringkasan minimal 10 karakter').max(300).optional(),
  description: z
    .string()
    .trim()
    .min(
      100,
      'Deskripsi minimal 100 karakter agar calon siswa paham isi kursus',
    )
    .max(20000)
    .optional(),
  price: z
    .number()
    .int()
    .min(0)
    .max(10_000_000)
    .refine(
      (value) => value === 0 || value >= 1000,
      'Harga kursus berbayar minimal Rp1.000; isi 0 untuk kursus gratis',
    )
    .optional(),
  difficulty: z.enum(COURSE_DIFFICULTIES).optional(),
  language: z.enum(COURSE_LANGUAGES).optional(),
  learnings: z
    .array(
      z
        .string()
        .trim()
        .min(2, 'Setiap poin yang dipelajari minimal 2 karakter')
        .max(120, 'Setiap poin yang dipelajari maksimal 120 karakter (pisahkan per baris)'),
    )
    .max(12, 'Maksimal 12 poin yang dipelajari')
    .optional(),
  requirements: z
    .array(
      z
        .string()
        .trim()
        .min(2, 'Setiap poin prasyarat minimal 2 karakter')
        .max(160, 'Setiap poin prasyarat maksimal 160 karakter (pisahkan per baris)'),
    )
    .max(12, 'Maksimal 12 poin prasyarat')
    .optional(),
  thumbnailKey: z
    .string()
    .trim()
    .regex(/^thumbnail\/[A-Za-z0-9][A-Za-z0-9._-]*$/)
    .optional()
    .or(z.literal('')),
  promoVideoKey: z
    .string()
    .trim()
    .regex(/^video\/[A-Za-z0-9][A-Za-z0-9._-]*$/)
    .optional()
    .or(z.literal('')),
});

export const rejectCourseSchema = z.object({
  note: z.string().trim().min(5, 'Catatan minimal 5 karakter').max(500),
});

export const courseMessagesSchema = z.object({
  welcomeMessage: z
    .string()
    .trim()
    .max(1000, 'Maksimal 1000 karakter')
    .default(''),
  congratsMessage: z
    .string()
    .trim()
    .max(1000, 'Maksimal 1000 karakter')
    .default(''),
});

export const setFeaturedSchema = z.object({
  featured: z.boolean(),
});

export const listCoursesQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  categoryId: objectIdsSchema.optional(),
  freeOnly: z
    .union([z.literal('true'), z.literal('false'), z.boolean()])
    .optional()
    .transform((v) => v === true || v === 'true'),
  featured: z
    .union([z.literal('true'), z.literal('false'), z.boolean()])
    .optional()
    .transform((v) =>
      v === undefined ? undefined : v === true || v === 'true',
    ),
  difficulty: z.enum(COURSE_DIFFICULTIES).optional(),
  language: z.enum(COURSE_LANGUAGES).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  sort: z.enum(['newest', 'popular']).optional(),
});

export const listMentorCoursesQuerySchema = z.object({
  status: z
    .enum(['draft', 'pending_review', 'published', 'rejected', 'archived'])
    .optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export const adminListCoursesQuerySchema = listCoursesQuerySchema
  .omit({ freeOnly: true, q: true })
  .extend({
    status: z
      .enum(['draft', 'pending_review', 'published', 'rejected', 'archived'])
      .optional(),
    q: z.string().trim().max(120).optional(),
    mentorId: z.string().trim().min(1).optional(),
  });

export const sectionCreateSchema = z.object({
  title: z.string().trim().min(2).max(120),
  order: z.number().int().min(0).optional(),
});

export const sectionUpdateSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    order: z.number().int().min(0).optional(),
  })
  .refine((v) => v.title !== undefined || v.order !== undefined, {
    message: 'Minimal satu field diisi',
  });

export const subSectionCreateSchema = z.object({
  title: z.string().trim().min(2).max(120),
  order: z.number().int().min(0).optional(),
});

export const subSectionUpdateSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    order: z.number().int().min(0).optional(),
  })
  .refine((v) => v.title !== undefined || v.order !== undefined, {
    message: 'Minimal satu field diisi',
  });

/** subSectionId opsional: kosong/tidak dikirim = materi langsung di bab. */
export const lectureSubSectionIdSchema = z
  .union([z.string().regex(/^[a-fA-F0-9]{24}$/), z.literal('')])
  .optional();

export const lectureCreateSchema = z
  .object({
    title: z.string().trim().min(2).max(160),
    type: z.enum(LECTURE_TYPES).default('video'),
    subSectionId: lectureSubSectionIdSchema,
    contentBody: z.string().max(60000).optional(),
    videoKey: z
      .string()
      .trim()
      .regex(/^video\/[A-Za-z0-9][A-Za-z0-9._-]*$/)
      .optional()
      .or(z.literal('')),
    materialKey: z
      .string()
      .trim()
      .regex(/^material\/[A-Za-z0-9][A-Za-z0-9._-]*$/)
      .optional()
      .or(z.literal('')),
    materialName: z.string().trim().max(180).optional(),
    materialDownloadable: z.boolean().optional(),
    durationSec: z
      .number()
      .int()
      .min(0)
      .max(60 * 60 * 12)
      .optional(),
    isPreview: z.boolean().optional(),
    order: z.number().int().min(0).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.type === 'article' && !val.contentBody) {
      ctx.addIssue({
        code: 'custom',
        path: ['contentBody'],
        message: 'Materi artikel wajib punya isi',
      });
    }
    if (val.type === 'video' && !val.videoKey) {
      ctx.addIssue({
        code: 'custom',
        path: ['videoKey'],
        message: 'Video wajib punya videoKey hasil presign upload',
      });
    }
    if (val.type === 'file' && !val.materialKey) {
      ctx.addIssue({
        code: 'custom',
        path: ['materialKey'],
        message: 'File materi wajib punya materialKey hasil presign upload',
      });
    }
  });

export const lectureUpdateSchema = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    subSectionId: lectureSubSectionIdSchema,
    contentBody: z.string().max(60000).optional(),
    videoKey: z
      .string()
      .trim()
      .regex(/^video\/[A-Za-z0-9][A-Za-z0-9._-]*$/)
      .optional()
      .or(z.literal('')),
    materialKey: z
      .string()
      .trim()
      .regex(/^material\/[A-Za-z0-9][A-Za-z0-9._-]*$/)
      .optional()
      .or(z.literal('')),
    materialName: z.string().trim().max(180).optional(),
    materialDownloadable: z.boolean().optional(),
    durationSec: z
      .number()
      .int()
      .min(0)
      .max(60 * 60 * 12)
      .optional(),
    isPreview: z.boolean().optional(),
    order: z.number().int().min(0).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, {
    message: 'Minimal satu field diisi',
  });

export type CreateCourseInput = z.infer<typeof createCourseSchema>;

/* ===== Template sertifikat (posisi dalam PERSEN 0-100 terhadap desain) ===== */

export const certificatePointSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
});

export const certificateTemplateSchema = z.object({
  imageKey: z
    .string()
    .trim()
    .regex(
      /^(image|thumbnail)\/[A-Za-z0-9][A-Za-z0-9._-]*$/,
      'Key gambar tidak valid',
    ),
  namePos: certificatePointSchema,
  codePos: certificatePointSchema,
  nameFontSize: z.number().min(6).max(120).optional(),
  codeFontSize: z.number().min(4).max(80).optional(),
});

export type CertificateTemplateInput = z.infer<
  typeof certificateTemplateSchema
>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type RejectCourseInput = z.infer<typeof rejectCourseSchema>;
export type CourseMessagesInput = z.infer<typeof courseMessagesSchema>;
export type SetFeaturedInput = z.infer<typeof setFeaturedSchema>;
export type ListCoursesQuery = z.infer<typeof listCoursesQuerySchema>;
export type ListMentorCoursesQuery = z.infer<
  typeof listMentorCoursesQuerySchema
>;
export type AdminListCoursesQuery = z.infer<typeof adminListCoursesQuerySchema>;
export type SectionCreateInput = z.infer<typeof sectionCreateSchema>;
export type SectionUpdateInput = z.infer<typeof sectionUpdateSchema>;
export type SubSectionCreateInput = z.infer<typeof subSectionCreateSchema>;
export type SubSectionUpdateInput = z.infer<typeof subSectionUpdateSchema>;
export type LectureCreateInput = z.infer<typeof lectureCreateSchema>;
export type LectureUpdateInput = z.infer<typeof lectureUpdateSchema>;
