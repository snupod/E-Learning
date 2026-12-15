import { z } from 'zod';
import { objectIdsSchema } from '../auth/auth.schemas.js';

export const upsertNoteSchema = z.object({
  courseId: objectIdsSchema,
  lectureId: objectIdsSchema,
  body: z.string().trim().max(10000).default(''),
});

export const noteQuerySchema = z.object({
  courseId: objectIdsSchema,
  lectureId: objectIdsSchema,
});

export type UpsertNoteInput = z.infer<typeof upsertNoteSchema>;
export type NoteQuery = z.infer<typeof noteQuerySchema>;
