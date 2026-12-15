import { z } from 'zod';

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3, 'Judul minimal 3 karakter').max(160),
  body: z.string().trim().min(5, 'Isi pengumuman minimal 5 karakter').max(5000),
});

export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;
