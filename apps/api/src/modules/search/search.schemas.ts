import { z } from 'zod';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import { COURSE_DIFFICULTIES, COURSE_LANGUAGES } from '../../shared/index.js';

export const searchCoursesQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    categoryId: objectIdsSchema.optional(),
    freeOnly: z
      .union([z.literal('true'), z.literal('false'), z.boolean()])
      .optional()
      .transform((v) => v === true || v === 'true'),
    difficulty: z.enum(COURSE_DIFFICULTIES).optional(),
    language: z.enum(COURSE_LANGUAGES).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
    sort: z.enum(['newest', 'popular']).optional(),
  })
  .refine(
    (q) => ((q.page ?? 1) - 1) * (q.limit ?? 12) + (q.limit ?? 12) <= 10000,
    {
      message: 'Persempit pencarian untuk melihat hasil setelah 10.000 kursus',
      path: ['page'],
    },
  );

export type SearchCoursesQueryDto = z.infer<typeof searchCoursesQuerySchema>;
