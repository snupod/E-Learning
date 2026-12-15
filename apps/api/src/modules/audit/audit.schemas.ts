import { z } from 'zod';

export const auditListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  action: z.string().trim().max(80).optional(),
  targetType: z.string().trim().max(40).optional(),
});

export type AuditListQuery = z.infer<typeof auditListQuerySchema>;
