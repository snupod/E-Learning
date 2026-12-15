import { z } from 'zod';

export const payoutListQuerySchema = z.object({
  status: z.enum(['pending', 'paid', 'rejected']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const payoutRejectSchema = z.object({
  note: z
    .string()
    .trim()
    .min(5, 'Alasan penolakan minimal 5 karakter')
    .max(300),
});

/** Admin mencatat pencairan yang ditransfer langsung (tanpa pengajuan mentor). */
export const adminCreatePayoutSchema = z.object({
  mentorId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Mentor tidak valid'),
  amount: z.number().int().min(1_000, 'Minimal pencatatan Rp 1.000'),
  bankInfo: z
    .string()
    .trim()
    .min(5, 'Isi nama bank, nomor rekening, dan nama pemilik')
    .max(200),
});

export type PayoutListQuery = z.infer<typeof payoutListQuerySchema>;
export type PayoutRejectInput = z.infer<typeof payoutRejectSchema>;
export type AdminCreatePayoutInput = z.infer<typeof adminCreatePayoutSchema>;
