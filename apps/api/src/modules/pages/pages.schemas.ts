import { z } from 'zod';

export const pageSlugSchema = z.enum(['privasi', 'ketentuan', 'tentang-kami']);

export const upsertPageSchema = z.object({
  title: z.string().trim().min(1, 'Judul wajib diisi').max(160),
  content: z.string().max(200000).default(''),
});

export type PageSlug = z.infer<typeof pageSlugSchema>;
export type UpsertPageInput = z.infer<typeof upsertPageSchema>;
