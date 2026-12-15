import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export interface AiTopupProduct {
  id: string;
  label: string;
  /** Nominal saldo (IDR) yang ditambahkan. */
  amount: number;
  /** Harga bayar (IDR). */
  price: number;
}

export interface AiSubscriptionPlan {
  id: string;
  label: string;
  /** Durasi langganan (hari). */
  durationDays: number;
  /** Harga subtotal sebelum pajak (IDR), setelah diskon jika ada. */
  price: number;
  /** Harga sebelum diskon/coret (IDR), opsional untuk tampilan hemat. */
  originalPrice?: number;
  /** Label diskon/promo, opsional (mis. "Hemat 20%"). */
  discountLabel?: string;
}

/**
 * Pengaturan harga AI (singleton): tarif per 1M token (input/output/cache)
 * dan paket top-up saldo. Dikelola admin.
 */
@Schema({ collection: 'ai_pricing_settings', timestamps: true })
export class AiPricingSettings {
  /** Kunci singleton, selalu 'default'. */
  @Prop({ type: String, required: true, unique: true, default: 'default' })
  key!: string;

  /** Mata uang tampilan/saldo (IDR). */
  @Prop({ type: String, required: true, default: 'IDR' })
  currency!: string;

  /** Tarif per 1.000.000 token input (IDR). */
  @Prop({ type: Number, required: true, default: 150000, min: 0 })
  inputPer1M!: number;

  /** Tarif per 1.000.000 token output (IDR). */
  @Prop({ type: Number, required: true, default: 75000, min: 0 })
  outputPer1M!: number;

  /** Tarif per 1.000.000 token cache (IDR). */
  @Prop({ type: Number, required: true, default: 30000, min: 0 })
  cachePer1M!: number;

  /** Paket top-up saldo (beli saldo uang, bukan jumlah token tetap). */
  @Prop({ type: [Object], default: [] })
  topupProducts!: AiTopupProduct[];

  /** Nominal minimum top-up saldo custom (IDR). */
  @Prop({ type: Number, required: true, default: 10000, min: 0 })
  minTopupAmount!: number;

  /** Paket langganan Pro yang dikelola admin. */
  @Prop({ type: [Object], default: [] })
  subscriptionPlans!: AiSubscriptionPlan[];

  /** Persentase pajak (mis. PPN 11). 0 = tanpa pajak. */
  @Prop({ type: Number, required: true, default: 0, min: 0 })
  taxPercent!: number;
}

export type AiPricingSettingsDocument = HydratedDocument<
  AiPricingSettings,
  { createdAt: Date; updatedAt: Date }
>;
export const AiPricingSettingsSchema =
  SchemaFactory.createForClass(AiPricingSettings);
