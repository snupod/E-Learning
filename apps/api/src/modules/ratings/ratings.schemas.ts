import { z } from 'zod';
import { objectIdsSchema } from '../auth/auth.schemas.js';

export const upsertReviewSchema = z.object({
  courseId: objectIdsSchema,
  rating: z.number().int().min(1, 'Nilai minimal 1').max(5),
  review: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const reviewPaginationSchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export type UpsertReviewInput = z.infer<typeof upsertReviewSchema>;
export const replyReviewSchema = z.object({
  reply: z.string().trim().min(1, 'Balasan tidak boleh kosong').max(1000),
});

export type ReviewPagination = z.infer<typeof reviewPaginationSchema>;
export type ReplyReviewInput = z.infer<typeof replyReviewSchema>;
