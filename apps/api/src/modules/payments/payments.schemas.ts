import { z } from 'zod';
import { objectIdsSchema } from '../auth/auth.schemas.js';

export const createPaymentSchema = z.object({
  courseId: objectIdsSchema,
  couponCode: z
    .string()
    .trim()
    .min(3, 'Kode kupon minimal 3 karakter')
    .max(40)
    .regex(
      /^[A-Za-z0-9-]+$/,
      'Kode kupon hanya boleh huruf, angka, dan tanda hubung',
    )
    .optional(),
});

export const listPaymentsQuerySchema = z.object({
  status: z
    .enum(['pending', 'settlement', 'expire', 'cancel', 'deny', 'refund'])
    .optional(),
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const devSettleSchema = z.object({
  orderId: z.string().trim().min(4).max(120),
});

export const syncOrderSchema = z.object({
  orderId: z.string().trim().min(4).max(120),
});

export const syncCourseSchema = z.object({
  courseId: objectIdsSchema,
});

export const paymentWebhookSchema = z.object({
  order_id: z.string().trim().min(1),
  status_code: z.string().trim().min(1).max(16),
  gross_amount: z.string().trim().min(1).max(24),
  signature_key: z.string().trim().min(8),
  transaction_status: z.string().trim().min(1),
  fraud_status: z.string().trim().optional(),
  payment_type: z.string().trim().optional(),
});

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;
export type DevSettleInput = z.infer<typeof devSettleSchema>;
export type SyncOrderInput = z.infer<typeof syncOrderSchema>;
export type SyncCourseInput = z.infer<typeof syncCourseSchema>;
export type PaymentWebhookInput = z.infer<typeof paymentWebhookSchema>;
