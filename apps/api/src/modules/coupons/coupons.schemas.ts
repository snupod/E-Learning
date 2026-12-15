import { z } from 'zod';

const codeSchema = z
  .string()
  .trim()
  .min(3, 'Kode minimal 3 karakter')
  .max(40)
  .regex(/^[A-Za-z0-9-]+$/, 'Kode hanya boleh huruf, angka, dan tanda hubung');

const courseIdSchema = z.string().trim().min(1, 'courseId wajib diisi');

export const createCouponSchema = z
  .object({
    code: codeSchema,
    /** Hanya admin yang boleh mengirim mentorId; mentor selalu pemiliknya sendiri. */
    mentorId: z.string().trim().min(1).optional(),
    /** Cakupan kursus: kosong/undefined = SEMUA kursus milik mentor (termasuk kursus baru); diisi = hanya kursus ini. */
    courseIds: z.array(courseIdSchema).max(500).optional(),
    discountType: z.enum(['percent', 'fixed']),
    discountValue: z.number().int().min(1, 'Nilai diskon minimal 1'),
    maxUses: z.number().int().min(0).default(0),
    validUntil: z.coerce.date().optional(),
    isActive: z.boolean().default(true),
  })
  .superRefine((val, ctx) => {
    if (val.discountType === 'percent' && val.discountValue > 90) {
      ctx.addIssue({
        code: 'custom',
        path: ['discountValue'],
        message: 'Diskon persen maksimal 90%',
      });
    }
  });

export const updateCouponSchema = z
  .object({
    discountValue: z.number().int().min(1).optional(),
    maxUses: z.number().int().min(0).optional(),
    validUntil: z.coerce.date().nullish(),
    isActive: z.boolean().optional(),
    courseIds: z.array(courseIdSchema).min(1).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, {
    message: 'Minimal satu field diisi',
  });

export const listCouponQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export type CreateCouponInput = z.infer<typeof createCouponSchema>;
export type UpdateCouponInput = z.infer<typeof updateCouponSchema>;
export type ListCouponQuery = z.infer<typeof listCouponQuerySchema>;
