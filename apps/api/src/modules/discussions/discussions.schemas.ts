import { z } from 'zod';
import { objectIdsSchema } from '../auth/auth.schemas.js';

export const createThreadSchema = z.object({
  body: z.string().trim().min(3, 'Diskusi minimal 3 karakter').max(2000),
  lectureId: objectIdsSchema.optional(),
});

export const createReplySchema = z.object({
  body: z.string().trim().min(2, 'Balasan minimal 2 karakter').max(2000),
  parentReplyId: z.string().trim().min(1).optional(),
});

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export type CreateThreadInput = z.infer<typeof createThreadSchema>;
export type CreateReplyInput = z.infer<typeof createReplySchema>;
export type ThreadPagination = z.infer<typeof paginationSchema>;
export { paginationSchema as threadPaginationSchema };
