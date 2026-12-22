import { Head, Link, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import { Stamp, statusTone } from '../../components/ui/stamp';
import { formatRupiah } from '../../lib/utils';

/**
 * Daftar transaksi admin (port ringkas TabRevenue Admin lama: tabel +
 * filter status/cari order, tanpa fetch axios — props server).
 * Tautan PDF memakai endpoint binary existing bila invoice sudah terbit.
 */
interface PaymentDto {
    id: number;
    user_id: number;
    user: { id: number; name: string; email: string } | null;
    course_id: number;
    course_title: string | null;
    mentor_id: number;
    order_id: string;
    gross_amount: number;
    coupon_code: string | null;
    discount_amount: number;
    status: string;
    payment_type: string | null;
    settled_at: string | null;
    created_at: string;
    invoice_number: string | null;
}

interface Props {
    payments: PaymentDto[];
    total: number;
    status: string | null;
    q: string | null;
    page: number;
    limit: number;
}

const STATUS_OPTIONS = ['', 'pending', 'settlement', 'capture', 'deny', 'cancel', 'expire', 'refund'];
const STATUS_LABEL: Record<string, string> = {
    pending: 'Menunggu',
    settlement: 'Lunas',
    capture: 'Ditangkap',
    deny: 'Ditolak',
    cancel: 'Dibatalkan',
    expire: 'Kedaluwarsa',
    refund: 'Dikembalikan',
};

export default function Pembayaran({ payments, total, status, q, page, limit }: Props) {
    const filter = useForm({ status: status ?? '', q: q ?? '' });
    const submitFilter = (event: FormEvent) => {
        event.preventDefault();
        filter.get('/admin/pembayaran', { preserveScroll: true });
    };

    const settledOnPage = payments.filter((p) => p.status === 'settlement');
    const revenueOnPage = settledOnPage.reduce((sum, p) => sum + (p.gross_amount || 0), 0);
    const hasPrev = page > 1;
    const hasNext = page * limit < total;

    return (
        <>
            <Head title="Admin · Pembayaran" />
            <div className="mx-auto w-full max-w-6xl px-4 py-8 lg:px-8">
                <h1 className="text-2xl font-extrabold tracking-tight text-[#192335]">Pembayaran</h1>
                <p className="mt-1 text-sm text-[#556475]">
                    Seluruh transaksi kursus. Angka ringkasan di bawah hanya untuk halaman ini.
                </p>

                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                    <div className="rounded-2xl border border-[#e6e3f1] bg-white px-6 py-5 shadow-sm">
                        <p className="font-mono text-[10px] font-bold tracking-widest text-[#556475] uppercase">
                            Total transaksi
                        </p>
                        <p className="mt-1 font-mono text-xl font-extrabold text-[#192335]">{total}</p>
                    </div>
                    <div className="rounded-2xl border border-[#e6e3f1] bg-white px-6 py-5 shadow-sm">
                        <p className="font-mono text-[10px] font-bold tracking-widest text-[#556475] uppercase">
                            Lunas di halaman ini
                        </p>
                        <p className="mt-1 font-mono text-xl font-extrabold text-[#192335]">{settledOnPage.length}</p>
                    </div>
                    <div className="rounded-2xl border border-[#e6e3f1] bg-white px-6 py-5 shadow-sm">
                        <p className="font-mono text-[10px] font-bold tracking-widest text-[#556475] uppercase">
                            Uang masuk di halaman ini
                        </p>
                        <p className="mt-1 font-mono text-xl font-extrabold text-[#192335]">
                            {formatRupiah(revenueOnPage)}
                        </p>
                    </div>
                </div>

                <form
                    onSubmit={submitFilter}
                    className="mt-6 flex flex-wrap items-end gap-3 rounded-2xl border border-[#e6e3f1] bg-white px-5 py-4 shadow-sm"
                >
                    <div>
                        <Label htmlFor="status">Status</Label>
                        <select
                            id="status"
                            className="h-11 rounded-lg border border-[#d4dced] bg-white px-3 text-[15px] outline-none focus:border-[#2f57ef]"
                            value={filter.data.status}
                            onChange={(e) => filter.setData('status', e.target.value)}
                        >
                            {STATUS_OPTIONS.map((s) => (
                                <option key={s || 'semua'} value={s}>
                                    {s === '' ? 'Semua status' : s}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="min-w-56 flex-1">
                        <Label htmlFor="q">Cari order_id</Label>
                        <Input
                            id="q"
                            value={filter.data.q}
                            onChange={(e) => filter.setData('q', e.target.value)}
                            placeholder="mis. LMS-…"
                        />
                    </div>
                    <Button type="submit" disabled={filter.processing}>
                        Terapkan filter
                    </Button>
                </form>

                <div className="mt-6 overflow-hidden rounded-2xl border border-[#e6e3f1] bg-white shadow-sm">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[860px] text-left text-sm">
                            <thead>
                                <tr className="border-b border-[#eef0f6] bg-[#f8f9fd] text-xs text-[#556475] uppercase">
                                    <th className="px-5 py-3 font-bold">Order</th>
                                    <th className="px-5 py-3 font-bold">Kursus</th>
                                    <th className="px-5 py-3 font-bold">Pembeli</th>
                                    <th className="px-5 py-3 font-bold">Jumlah</th>
                                    <th className="px-5 py-3 font-bold">Status</th>
                                    <th className="px-5 py-3 font-bold">Tanggal</th>
                                    <th className="px-5 py-3 font-bold">Invoice</th>
                                </tr>
                            </thead>
                            <tbody>
                                {payments.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-5 py-10 text-center text-[#556475]">
                                            Belum ada transaksi yang cocok.
                                        </td>
                                    </tr>
                                ) : (
                                    payments.map((p) => (
                                        <tr key={p.id} className="border-b border-[#eef0f6] last:border-0">
                                            <td className="px-5 py-3 font-mono text-xs text-[#192335]">{p.order_id}</td>
                                            <td className="px-5 py-3 font-semibold text-[#192335]">
                                                {p.course_title ?? '—'}
                                            </td>
                                            <td className="px-5 py-3 text-[#192335]">
                                                {p.user ? (
                                                    <>
                                                        <span className="block font-medium">{p.user.name}</span>
                                                        <span className="block text-xs text-[#556475]">
                                                            {p.user.email}
                                                        </span>
                                                    </>
                                                ) : (
                                                    '—'
                                                )}
                                            </td>
                                            <td className="px-5 py-3 font-mono text-[#192335]">
                                                {formatRupiah(p.gross_amount)}
                                                {p.discount_amount > 0 && (
                                                    <span className="block text-xs text-[#556475]">
                                                        diskon −{formatRupiah(p.discount_amount)}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-5 py-3">
                                                <Stamp tone={statusTone(p.status)}>
                                                    {STATUS_LABEL[p.status] ?? p.status}
                                                </Stamp>
                                            </td>
                                            <td className="px-5 py-3">
                                                <span className="font-mono text-xs whitespace-nowrap">
                                                    {p.settled_at || p.created_at
                                                        ? new Date(p.settled_at ?? p.created_at).toLocaleString(
                                                              'id-ID',
                                                              { dateStyle: 'medium', timeStyle: 'short' },
                                                          )
                                                        : '—'}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3">
                                                {p.invoice_number ? (
                                                    <a
                                                        className="font-semibold text-[#2f57ef] hover:underline"
                                                        href={`/api/invoices/${encodeURIComponent(p.order_id)}/pdf`}
                                                    >
                                                        {p.invoice_number}
                                                    </a>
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

                <div className="mt-4 flex items-center justify-between text-sm text-[#556475]">
                    <span>
                        Halaman {page} · {payments.length} dari {total} transaksi
                    </span>
                    <span className="flex gap-2">
                        {hasPrev && (
                            <Link
                                href={`/admin/pembayaran?page=${page - 1}&limit=${limit}${status ? `&status=${encodeURIComponent(status)}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`}
                                className="rounded-lg border border-[#d4dced] bg-white px-3 py-2 font-semibold text-[#192335]"
                            >
                                Sebelumnya
                            </Link>
                        )}
                        {hasNext && (
                            <Link
                                href={`/admin/pembayaran?page=${page + 1}&limit=${limit}${status ? `&status=${encodeURIComponent(status)}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`}
                                className="rounded-lg border border-[#d4dced] bg-white px-3 py-2 font-semibold text-[#192335]"
                            >
                                Berikutnya
                            </Link>
                        )}
                    </span>
                </div>
            </div>
        </>
    );
}
