import { z } from 'zod';

export const createSessionSchema = z.object({
  tool: z.enum(['documents', 'medical']),
  title: z.string().trim().max(120).optional(),
});
export type CreateSessionInput = z.infer<typeof createSessionSchema>;

export const updateSessionSchema = z.object({
  title: z.string().trim().min(1, 'Judul tidak boleh kosong').max(120),
});
export type UpdateSessionInput = z.infer<typeof updateSessionSchema>;

export const appendMessageSchema = z.object({
  text: z.string().trim().min(1, 'Pesan tidak boleh kosong').max(8000),
  attachments: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(200),
        size: z.number().int().min(0).max(50 * 1024 * 1024),
      }),
    )
    .max(10)
    .optional(),
});
export type AppendMessageInput = z.infer<typeof appendMessageSchema>;
