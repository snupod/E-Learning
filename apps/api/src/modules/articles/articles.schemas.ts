import { z } from 'zod';

export const articleSlugParamSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug tidak valid');

export const createArticleSchema = z.object({
  title: z.string().trim().min(3, 'Judul minimal 3 karakter').max(160),
  slug: articleSlugParamSchema.optional(),
  excerpt: z.string().trim().max(300).default(''),
  content: z.string().trim().min(1, 'Isi artikel wajib diisi').max(200000),
  coverUrl: z.string().trim().max(500).optional().or(z.literal('')),
  status: z.enum(['draft', 'published']).default('draft'),
});

export const updateArticleSchema = z
  .object({
    title: z.string().trim().min(3).max(160).optional(),
    slug: articleSlugParamSchema.optional(),
    excerpt: z.string().trim().max(300).optional(),
    content: z.string().trim().min(1, 'Isi artikel wajib diisi').max(200000).optional(),
    coverUrl: z.string().trim().max(500).optional().or(z.literal('')),
    status: z.enum(['draft', 'published']).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, {
    message: 'Minimal satu field diisi',
  });

export type CreateArticleInput = z.infer<typeof createArticleSchema>;
export type UpdateArticleInput = z.infer<typeof updateArticleSchema>;
