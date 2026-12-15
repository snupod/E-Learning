import { z } from 'zod';

export const createContactMessageSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(160),
  email: z.email('Format email tidak valid').max(254),
  organization: z.string().trim().max(160).optional().default(''),
  topic: z.string().trim().min(2, 'Pilih kebutuhan').max(80),
  message: z.string().trim().min(10, 'Pesan minimal 10 karakter').max(1500),
});

export type CreateContactMessageInput = z.infer<typeof createContactMessageSchema>;
