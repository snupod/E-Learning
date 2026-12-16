import { Head, Link, router, useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import { formatRupiah } from '../../lib/utils';

/**
 * Tagihan AI (port fungsional BillingModal + UpgradePage AI-Model):
 * usage, produk langganan/topup, checkout via page-handler (redirect
 * Midtrans diteruskan server), riwayat order, tombol dev-settle mock.
 */
interface Usage {
    plan: string;
    pro: { active: boolean; expiresAt: string | null };
    balance: number;
    credits: number;
    free: { usedToday: number; limit: number; remaining: number };
    tokensUsedToday: number;
    costUsedToday: number;
    canUse: boolean;
    blockReason: string | null;
}

interface Produk {
    id: string;
    kind: string;
    label: string;
    price: number;
    amount: number;
    balance?: number;
    subtotal?: number;
    tax?: number;
    taxPercent?: number;
    originalPrice?: number;
    discountLabel?: string;
    durationDays?: number;
}

interface OrderAi {
    id: number;
    productId: string;
    orderId: string;
    invoiceNumber?: string;
    grossAmount: number;
    status: string;
    paymentType?: string;
    settledAt?: string;
    createdAt: string;
}

interface Props {
    usage: Usage;
    products: Produk[];
    orders: OrderAi[];
}

export default function Tagihan({ usage, products, orders }: Props) {
    const [customAmount, setCustomAmount] = useState('');
    const custom = useForm({ productId: 'topup_custom', amount: '' });

    const subscriptions = products.filter((p) => p.kind === 'subscription');
    const topups = products.filter((p) => p.kind === 'topup');
    const isPro = usage.plan === 'pro';

    const beli = (productId: string) => {
        router.post('/ai/billing/checkout', { productId }, { preserveScroll: true });
    };
    const submitCustom = (event: FormEvent) => {
        event.preventDefault();
        custom.transform((data) => ({ ...data, amount: Number(data.amount) }));
        custom.post('/ai/billing/checkout', { preserveScroll: true });
    };
    const settleMock = (orderId: string) => {
        router.post('/ai/billing/dev-settle', { orderId }, { preserveScroll: true });
    };

    return (
        <>
            <Head title="Tagihan AI" />
            <div className="mx-auto w-full max-w-5xl px-4 py-8 lg:px-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-extrabold tracking-tight text-[#192335]">Tagihan AI</h1>
                        <p className="mt-1 text-sm text-[#556475]">
                            Paket, kuota &amp; saldo token. Pembayaran diproses melalui Midtrans Snap.
                        </p>
                    </div>
                    <Link href="/ai" className="text-sm font-semibold text-[#2f57ef] hover:underline">
                        ← Kembali ke Workspace
                    </Link>
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-4">
                    <div className="rounded-2xl border border-[#e6e3f1] bg-white px-5 py-4 shadow-sm">
                        <p className="font-mono text-[10px] font-bold tracking-widest text-[#556475] uppercase">
                            Paket saat ini
                        </p>
                        <p className="mt-1 font-mono text-xl font-extrabold text-[#192335]">{isPro ? 'Pro' : 'Free'}</p>
                        {isPro && usage.pro.expiresAt && (
                            <p className="text-xs text-[#556475]">aktif s.d. {usage.pro.expiresAt.slice(0, 10)}</p>
                        )}
                    </div>
                    <div className="rounded-2xl border border-[#e6e3f1] bg-white px-5 py-4 shadow-sm">
                        <p className="font-mono text-[10px] font-bold tracking-widest text-[#556475] uppercase">
                            Kuota gratis hari ini
                        </p>
                        <p className="mt-1 font-mono text-xl font-extrabold text-[#192335]">
                            {usage.free.usedToday}/{usage.free.limit} pesan
                        </p>
                    </div>
                    <div className="rounded-2xl border border-[#e6e3f1] bg-white px-5 py-4 shadow-sm">
                        <p className="font-mono text-[10px] font-bold tracking-widest text-[#556475] uppercase">
                            Saldo
                        </p>
                        <p className="mt-1 font-mono text-xl font-extrabold text-[#192335]">
                            {formatRupiah(usage.balance)}
                        </p>
                    </div>
                    <div className="rounded-2xl border border-[#e6e3f1] bg-white px-5 py-4 shadow-sm">
                        <p className="font-mono text-[10px] font-bold tracking-widest text-[#556475] uppercase">
                            Token hari ini
                        </p>
                        <p className="mt-1 font-mono text-xl font-extrabold text-[#192335]">
                            {usage.tokensUsedToday.toLocaleString('id-ID')}
                        </p>
                        <p className="font-mono text-xs text-[#556475]">
                            biaya {formatRupiah(Math.round(usage.costUsedToday))}
                        </p>
                    </div>
                </div>
                {!usage.canUse && usage.blockReason && (
                    <p className="mt-3 text-sm font-semibold text-red-600">{usage.blockReason}</p>
                )}

                <h2 className="mt-8 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                    Langganan Pro
                </h2>
                {subscriptions.length === 0 ? (
                    <p className="mt-2 text-sm text-[#556475]">Belum ada paket langganan yang tersedia.</p>
                ) : (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {subscriptions.map((p) => (
                            <div
                                key={p.id}
                                className="rounded-2xl border border-[#e6e3f1] bg-white px-5 py-4 shadow-sm"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <p className="font-bold text-[#192335]">{p.label}</p>
                                    {p.discountLabel && (
                                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700">
                                            {p.discountLabel}
                                        </span>
                                    )}
                                </div>
                                <p className="mt-2 font-mono text-lg font-extrabold text-[#192335]">
                                    {p.originalPrice && p.originalPrice > p.price && (
                                        <span className="mr-2 text-sm font-normal text-[#556475] line-through">
                                            {formatRupiah(p.originalPrice)}
                                        </span>
                                    )}
                                    {formatRupiah(p.price)}
                                </p>
                                <p className="mt-1 text-xs text-[#556475]">
                                    Akses Pro selama {p.durationDays ?? p.amount} hari.
                                    {(p.taxPercent ?? 0) > 0 &&
                                        ` Termasuk pajak ${p.taxPercent}% (${formatRupiah(p.tax ?? 0)}).`}
                                </p>
                                <Button className="mt-3 w-full" onClick={() => beli(p.id)}>
                                    {isPro ? 'Perpanjang Pro' : 'Beli via Midtrans'}
                                </Button>
                            </div>
                        ))}
                    </div>
                )}

                <h2 className="mt-8 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                    Top-up saldo (bayar sesuai pemakaian token)
                </h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {topups.map((p) => (
                        <div key={p.id} className="rounded-2xl border border-[#e6e3f1] bg-white px-5 py-4 shadow-sm">
                            <p className="font-bold text-[#192335]">{p.label}</p>
                            <p className="mt-2 font-mono text-lg font-extrabold text-[#192335]">
                                {formatRupiah(p.price)}
                            </p>
                            <p className="mt-1 text-xs text-[#556475]">
                                Tambah saldo {formatRupiah(p.balance ?? p.amount)} sekali bayar.
                            </p>
                            <Button variant="outline" className="mt-3 w-full" onClick={() => beli(p.id)}>
                                Top-up sekarang
                            </Button>
                        </div>
                    ))}
                    <form
                        onSubmit={submitCustom}
                        className="rounded-2xl border border-[#e6e3f1] bg-white px-5 py-4 shadow-sm"
                    >
                        <Label htmlFor="nominal-custom">Nominal custom</Label>
                        <Input
                            id="nominal-custom"
                            inputMode="numeric"
                            placeholder="Nominal top-up (Rp)"
                            value={customAmount}
                            onChange={(e) => {
                                setCustomAmount(e.target.value);
                                custom.setData('amount', e.target.value);
                            }}
                        />
                        {custom.errors.amount && (
                            <p className="mt-1 text-xs font-semibold text-red-600">{custom.errors.amount}</p>
                        )}
                        <Button type="submit" variant="outline" className="mt-3 w-full" disabled={custom.processing}>
                            Top-up custom
                        </Button>
                    </form>
                </div>

                <h2 className="mt-8 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                    Riwayat pesanan
                </h2>
                <div className="mt-3 overflow-hidden rounded-2xl border border-[#e6e3f1] bg-white shadow-sm">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] text-left text-sm">
                            <thead>
                                <tr className="border-b border-[#eef0f6] bg-[#f8f9fd] text-xs text-[#556475] uppercase">
                                    <th className="px-5 py-3 font-bold">Pesanan</th>
                                    <th className="px-5 py-3 font-bold">Produk</th>
                                    <th className="px-5 py-3 font-bold">Jumlah</th>
                                    <th className="px-5 py-3 font-bold">Status</th>
                                    <th className="px-5 py-3 font-bold">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {orders.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-5 py-8 text-center text-[#556475]">
                                            Belum ada pesanan AI.
                                        </td>
                                    </tr>
                                ) : (
                                    orders.map((o) => (
                                        <tr key={o.id} className="border-b border-[#eef0f6] last:border-0">
                                            <td className="px-5 py-3 font-mono text-xs text-[#192335]">{o.orderId}</td>
                                            <td className="px-5 py-3 text-[#192335]">{o.productId}</td>
                                            <td className="px-5 py-3 font-mono text-[#192335]">
                                                {formatRupiah(o.grossAmount)}
                                            </td>
                                            <td className="px-5 py-3">
                                                <span className="rounded-full bg-[#eef2ff] px-2.5 py-1 text-xs font-bold text-[#2f57ef]">
                                                    {o.status}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3">
                                                {o.status === 'pending' ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => settleMock(o.orderId)}
                                                        className="text-xs font-semibold text-[#2f57ef] hover:underline"
                                                    >
                                                        Selesaikan (dev mock)
                                                    </button>
                                                ) : (
                                                    <span className="text-[#556475]">—</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </>
    );
}
