import { z } from 'zod';

/** Body POST /ai/billing/checkout. */
export const aiCheckoutSchema = z.object({
  productId: z.string().trim().min(2).max(40),
  /** Nominal top-up custom (IDR), wajib untuk productId "topup_custom". */
  amount: z.number().int().positive().optional(),
});
export type AiCheckoutInput = z.infer<typeof aiCheckoutSchema>;

/** Body POST /ai/billing/dev-settle (mode mock saja). */
export const aiDevSettleSchema = z.object({
  orderId: z.string().trim().min(4).max(120),
});
export type AiDevSettleInput = z.infer<typeof aiDevSettleSchema>;

const topupProductSchema = z.object({
  id: z.string().trim().min(2).max(40),
  label: z.string().trim().min(1).max(80),
  amount: z.number().min(0),
  price: z.number().min(0),
});

const subscriptionPlanSchema = z.object({
  id: z.string().trim().min(2).max(40),
  label: z.string().trim().min(1).max(80),
  durationDays: z.number().int().min(1),
  /** Harga subtotal sebelum pajak (IDR), setelah diskon jika ada. */
  price: z.number().min(0),
  /** Harga sebelum diskon (IDR), opsional. */
  originalPrice: z.number().min(0).optional(),
  discountLabel: z.string().trim().max(60).optional(),
});

/** Body PUT /ai/billing/pricing (admin). Tarif per 1M token & paket top-up. */
export const aiPricingUpdateSchema = z.object({
  currency: z.string().trim().min(1).max(10).optional(),
  inputPer1M: z.number().min(0).optional(),
  outputPer1M: z.number().min(0).optional(),
  cachePer1M: z.number().min(0).optional(),
  topupProducts: z.array(topupProductSchema).optional(),
  /** Nominal minimum untuk top-up saldo custom (IDR). */
  minTopupAmount: z.number().int().min(0).optional(),
  /** Paket langganan Pro (durasi/harga/diskon). */
  subscriptionPlans: z.array(subscriptionPlanSchema).optional(),
  /** Persentase pajak (0 = tanpa pajak). */
  taxPercent: z.number().min(0).max(100).optional(),
});
export type AiPricingUpdateInput = z.infer<typeof aiPricingUpdateSchema>;
