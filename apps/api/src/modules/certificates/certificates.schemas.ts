import { z } from 'zod';
import { objectIdsSchema } from '../auth/auth.schemas.js';

export const issueCertificateSchema = z.object({
  courseId: objectIdsSchema,
});

export const verifyQuerySchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^LMS-[A-Z0-9]{4}-[A-Z0-9]{4}$/, 'Format kode tidak valid'),
});

export const listMineQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export type IssueCertificateInput = z.infer<typeof issueCertificateSchema>;
export type VerifyQuery = z.infer<typeof verifyQuerySchema>;
export type ListMineQuery = z.infer<typeof listMineQuerySchema>;
