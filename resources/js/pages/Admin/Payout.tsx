import { Head, Link, router, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';

import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/confirm-dialog';
import { Input, Label } from '../../components/ui/input';
import { Stamp, statusTone } from '../../components/ui/stamp';
import { formatRupiah, formatTanggal } from '../../lib/utils';
import { AdminNav } from './KursusModerasi';

/**
 * Payout admin: daftar + catat manual + bayar/tolak via page-handler POST.
 * UI lama hanya punya tipe AdminPayoutRow (apps/web/src/lib/api.ts) tanpa
 * halaman — halaman ini dibangun baru di atas actions existing.
 */
interface PayoutDto {
    id: number;
    mentor_id: number;
    mentor_name: string | null;
    amount: number;
    status: string;
    bank_info: string;
    admin_note: string | null;
    processed_at: string | null;
    created_at: string;
}

interface Props {
    payouts: PayoutDto[];
    total: number;
    status: string | null;
    page: number;
    limit: number;
}

function RejectForm({ payout }: { payout: PayoutDto }) {
    const form = useForm({ note: '' });
    const submit = (event: FormEvent) => {
        event.preventDefault();
        void confirmDialog({
            title: 'Tolak payout ini?',
            message: 'Mentor akan menerima alasannya.',
            confirmText: 'Tolak',
            danger: true,
        }).then((ok) => {
            if (ok) form.post(`/admin/payout/${payout.id}/reject`, { preserveScroll: true });
        });
    };
    return (
        <form onSubmit={submit} className="flex items-center gap-2">
            <Input
                value={form.data.note}
                onChange={(e) => form.setData('note', e.target.value)}
                placeholder="Alasan penolakan (min. 5 karakter)"
                aria-label={`Alasan menolak payout ${payout.id}`}
                className="h-9 w-56 text-sm"
            />
            <Button type="submit" variant="outline" size="sm" disabled={form.processing}>
                Tolak
            </Button>
            {form.errors.note && <span className="text-xs font-semibold text-red-600">{form.errors.note}</span>}
        </form>
    );
}

export default function Payout({ payouts, total, status, page, limit }: Props) {
    const filter = useForm({ status: status ?? '' });
    const buat = useForm({ mentor_id: '', amount: '', bank_info: '' });

    const submitFilter = (event: FormEvent) => {
        event.preventDefault();
        filter.get('/admin/payout', { preserveScroll: true });
    };
    const submitBuat = (event: FormEvent) => {
        event.preventDefault();
        buat.transform((data) => ({
            ...data,
            mentor_id: Number(data.mentor_id),
            amount: Number(data.amount),
        }));
        buat.post('/admin/payout', { preserveScroll: true });
    };
    const bayar = (id: number) => {
        void confirmDialog({
            title: 'Tandai payout sudah dibayar?',
            confirmText: 'Tandai Dibayar',
        }).then((ok) => {
            if (ok) router.post(`/admin/payout/${id}/pay`, {}, { preserveScroll: true });
        });
    };

    const hasPrev = page > 1;
    const hasNext = page * limit < total;

    return (
        <>
            <Head title="Admin · Payout" />
            <div className="mx-auto w-full max-w-6xl px-4 py-8 lg:px-8">
                <AdminNav active="payout" />
                <h1 className="text-2xl font-extrabold tracking-tight text-[#192335]">Payout Mentor</h1>
                <p className="mt-1 text-sm text-[#556475]">
                    Pencairan dana ke mentor. Mencatat payout manual langsung menandainya sudah dibayar.
                </p>

                <form
                    onSubmit={submitBuat}
                    className="mt-6 grid gap-3 rounded-2xl border border-[#e6e3f1] bg-white px-5 py-4 shadow-sm md:grid-cols-[1fr_1fr_2fr_auto] md:items-end"
                >
                    <div>
                        <Label htmlFor="mentor_id">ID mentor</Label>
                        <Input
                            id="mentor_id"
                            inputMode="numeric"
                            value={buat.data.mentor_id}
                            onChange={(e) => buat.setData('mentor_id', e.target.value)}
                            placeholder="ID mentor"
                        />
                        {buat.errors.mentor_id && (
                            <p className="mt-1 text-xs font-semibold text-red-600">{buat.errors.mentor_id}</p>
                        )}
                    </div>
                    <div>
                        <Label htmlFor="amount">Nominal (Rp)</Label>
                        <Input
                            id="amount"
                            inputMode="numeric"
                            value={buat.data.amount}
                            onChange={(e) => buat.setData('amount', e.target.value)}
                            placeholder="mis. 250000"
                        />
                        {buat.errors.amount && (
                            <p className="mt-1 text-xs font-semibold text-red-600">{buat.errors.amount}</p>
                        )}
                    </div>
                    <div>
                        <Label htmlFor="bank_info">Info bank / e-wallet</Label>
                        <Input
                            id="bank_info"
                            value={buat.data.bank_info}
                            onChange={(e) => buat.setData('bank_info', e.target.value)}
                            placeholder="mis. BCA 1234567890 a.n. Nama Mentor"
                        />
                        {buat.errors.bank_info && (
                            <p className="mt-1 text-xs font-semibold text-red-600">{buat.errors.bank_info}</p>
                        )}
                    </div>
                    <Button type="submit" disabled={buat.processing}>
                        Catat payout dibayar
                    </Button>
                </form>

                <form onSubmit={submitFilter} className="mt-4 flex items-end gap-3">
                    <div>
                        <Label htmlFor="status">Filter status</Label>
                        <select
                            id="status"
                            className="h-11 rounded-lg border border-[#d4dced] bg-white px-3 text-[15px] outline-none focus:border-[#2f57ef]"
                            value={filter.data.status}
                            onChange={(e) => filter.setData('status', e.target.value)}
                        >
                            <option value="">Semua status</option>
                            <option value="pending">pending</option>
                            <option value="paid">paid</option>
                            <option value="rejected">rejected</option>
                        </select>
                    </div>
                    <Button type="submit" variant="outline" disabled={filter.processing}>
                        Terapkan
                    </Button>
                    <a
                        href="/api/admin/payouts/export"
                        className="ml-auto text-sm font-semibold text-[#2f57ef] hover:underline"
                    >
                        Ekspor CSV
                    </a>
                </form>

                <div className="mt-6 overflow-hidden rounded-2xl border border-[#e6e3f1] bg-white shadow-sm">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[880px] text-left text-sm">
                            <thead>
                                <tr className="border-b border-[#eef0f6] bg-[#f8f9fd] text-xs text-[#556475] uppercase">
                                    <th className="px-5 py-3 font-bold">Mentor</th>
                                    <th className="px-5 py-3 font-bold">Nominal</th>
                                    <th className="px-5 py-3 font-bold">Tujuan</th>
                                    <th className="px-5 py-3 font-bold">Status</th>
                                    <th className="px-5 py-3 font-bold">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {payouts.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-5 py-10 text-center text-[#556475]">
                                            Belum ada payout yang cocok.
                                        </td>
                                    </tr>
                                ) : (
                                    payouts.map((p) => (
                                        <tr key={p.id} className="border-b border-[#eef0f6] align-top last:border-0">
                                            <td className="px-5 py-3 text-[#192335]">
                                                <span className="block font-semibold">
                                                    {p.mentor_name ?? `Mentor #${p.mentor_id}`}
                                                </span>
                                                <span className="block text-xs text-[#556475]">
                                                    {formatTanggal(p.created_at)}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3 font-mono font-bold text-[#192335]">
                                                {formatRupiah(p.amount)}
                                            </td>
                                            <td className="max-w-64 px-5 py-3 break-words text-[#556475]">
                                                {p.bank_info}
                                                {p.admin_note && (
                                                    <span className="block text-xs text-red-600">{p.admin_note}</span>
                                                )}
                                            </td>
                                            <td className="px-5 py-3">
                                                <Stamp tone={statusTone(p.status)}>{p.status}</Stamp>
                                                {p.processed_at && (
                                                    <span className="block text-xs text-[#556475]">
                                                        {formatTanggal(p.processed_at)}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-5 py-3">
                                                {p.status === 'pending' ? (
                                                    <div className="flex flex-col items-start gap-2">
                                                        <Button size="sm" onClick={() => bayar(p.id)}>
                                                            Tandai dibayar
                                                        </Button>
                                                        <RejectForm payout={p} />
                                                    </div>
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
                        Halaman {page} · {payouts.length} dari {total} payout
                    </span>
                    <span className="flex gap-2">
                        {hasPrev && (
                            <Link
                                href={`/admin/payout?page=${page - 1}&limit=${limit}${status ? `&status=${encodeURIComponent(status)}` : ''}`}
                                className="rounded-lg border border-[#d4dced] bg-white px-3 py-2 font-semibold text-[#192335]"
                            >
                                Sebelumnya
                            </Link>
                        )}
                        {hasNext && (
                            <Link
                                href={`/admin/payout?page=${page + 1}&limit=${limit}${status ? `&status=${encodeURIComponent(status)}` : ''}`}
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
