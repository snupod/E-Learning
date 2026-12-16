import { Head } from '@inertiajs/react';

import { formatRupiah, formatTanggal } from '../../lib/utils';

/**
 * Pendapatan mentor dari ledger (pengganti tombol CSV di dashboard Mentor
 * lama): ringkasan baris terbaru + total, ekspor CSV tetap endpoint existing.
 * UI lama tidak punya form permintaan payout untuk mentor — tidak dibuat.
 */
interface PendapatanBaris {
    id: number;
    transactionId: number;
    gross: number;
    fee: number;
    net: number;
    settledAt: string | null;
    createdAt: string;
}

interface Props {
    items: PendapatanBaris[];
    totalGross: number;
    totalFee: number;
    totalNet: number;
}

export default function Pendapatan({ items, totalGross, totalFee, totalNet }: Props) {
    return (
        <>
            <Head title="Pendapatan Mentor" />
            <div className="mx-auto w-full max-w-5xl px-4 py-8 lg:px-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-extrabold tracking-tight text-[#192335]">Pendapatan</h1>
                        <p className="mt-1 text-sm text-[#556475]">
                            Catatan bersih per transaksi lunas, setelah fee platform.
                        </p>
                    </div>
                    <a
                        href="/api/payments/mentor/earnings.csv"
                        className="inline-flex h-11 items-center rounded-lg bg-gradient-to-r from-[#2443c8] to-[#7c2e9d] px-5 text-sm font-semibold text-white"
                    >
                        Unduh pendapatan (CSV)
                    </a>
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                    {[
                        { label: 'Total bruto', value: totalGross },
                        { label: 'Total fee platform', value: totalFee },
                        { label: 'Total bersih (net)', value: totalNet },
                    ].map((card) => (
                        <div
                            key={card.label}
                            className="rounded-2xl border border-[#e6e3f1] bg-white px-6 py-5 shadow-sm"
                        >
                            <p className="font-mono text-[10px] font-bold tracking-widest text-[#556475] uppercase">
                                {card.label}
                            </p>
                            <p className="mt-1 font-mono text-xl font-extrabold text-[#192335]">
                                {formatRupiah(card.value)}
                            </p>
                        </div>
                    ))}
                </div>

                <div className="mt-6 overflow-hidden rounded-2xl border border-[#e6e3f1] bg-white shadow-sm">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] text-left text-sm">
                            <thead>
                                <tr className="border-b border-[#eef0f6] bg-[#f8f9fd] text-xs text-[#556475] uppercase">
                                    <th className="px-5 py-3 font-bold">Tanggal lunas</th>
                                    <th className="px-5 py-3 font-bold">Bruto</th>
                                    <th className="px-5 py-3 font-bold">Fee</th>
                                    <th className="px-5 py-3 font-bold">Bersih</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="px-5 py-10 text-center text-[#556475]">
                                            Belum ada pendapatan tercatat.
                                        </td>
                                    </tr>
                                ) : (
                                    items.map((row) => (
                                        <tr key={row.id} className="border-b border-[#eef0f6] last:border-0">
                                            <td className="px-5 py-3 text-[#192335]">
                                                {formatTanggal(row.settledAt ?? row.createdAt)}
                                            </td>
                                            <td className="px-5 py-3 font-mono text-[#192335]">
                                                {formatRupiah(row.gross)}
                                            </td>
                                            <td className="px-5 py-3 font-mono text-[#556475]">
                                                −{formatRupiah(row.fee)}
                                            </td>
                                            <td className="px-5 py-3 font-mono font-bold text-[#192335]">
                                                {formatRupiah(row.net)}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    <p className="border-t border-[#eef0f6] px-5 py-3 text-xs text-[#556475]">
                        Menampilkan 50 catatan terbaru; unduhan CSV berisi seluruh riwayat.
                    </p>
                </div>
            </div>
        </>
    );
}
