// ai_pricing_settings (singleton, key='default') -> ai_pricing_settings
// + ai_topup_products + ai_subscription_plans dari array tertanam.
// Kunci: key unik; produk/rencana: (settings_id, product_id/plan_id) unik.
import { baris, capWaktu, mentah, num, refSettings, esc, str, upsert } from '../lib.mjs';

export const KOLEKSI = 'ai_pricing_settings';
export const TABEL = 'ai_pricing_settings';

export function konversi(doc) {
    const out = [
        baris(
            'ai_pricing_settings',
            upsert('ai_pricing_settings', {
                key: str(doc.key, 'default'),
                currency: str(doc.currency, 'IDR'),
                input_per_1m: num(doc.inputPer1M),
                output_per_1m: num(doc.outputPer1M),
                cache_per_1m: num(doc.cachePer1M),
                min_topup_amount: num(doc.minTopupAmount),
                tax_percent: num(doc.taxPercent),
                ...capWaktu(doc),
            }),
        ),
    ];
    const settings = refSettings();
    (doc.topupProducts ?? []).forEach((p, i) => {
        out.push(
            baris(
                'ai_topup_products',
                upsert('ai_topup_products', {
                    settings_id: settings,
                    product_id: str(p.id),
                    label: str(p.label),
                    amount: num(p.amount),
                    price: num(p.price),
                    urutan: i,
                    ...capWaktu(doc),
                }),
            ),
        );
    });
    (doc.subscriptionPlans ?? []).forEach((p, i) => {
        out.push(
            baris(
                'ai_subscription_plans',
                upsert('ai_subscription_plans', {
                    settings_id: settings,
                    plan_id: str(p.id),
                    label: str(p.label),
                    duration_days: num(p.durationDays),
                    price: num(p.price),
                    original_price: p.originalPrice == null ? mentah('NULL') : num(p.originalPrice),
                    discount_label: p.discountLabel ? str(p.discountLabel) : null,
                    urutan: i,
                    ...capWaktu(doc),
                }),
            ),
        );
    });
    void esc;
    return out;
}
