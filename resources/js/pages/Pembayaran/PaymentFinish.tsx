import { Head, Link, usePoll } from '@inertiajs/react';
import { useEffect } from 'react';

import { Button } from '../../components/ui/button';
import { formatRupiah } from '../../lib/utils';

/**
 * Port `apps/web/src/pages/PaymentFinish.tsx` ke Inertia.
 * Status/detail datang dari props server (handler sinkronkan order pemilik
 * bila login); selama pending, halaman polling ulang props tiap 3 detik —
 * pengganti refetchInterval react-query lama.
 */
interface PaymentDto {
    id: number;
    user_id: number;
    course_id: number;
    course_title: string | null;
    order_id: string;
    gross_amount: number;
    status: string;
    settled_at: string | null;
    created_at: string;
    invoice_number: string | null;
}

interface Props {
    orderId: string | null;
    status: string;
    transactionStatus: string | null;
    payment: PaymentDto | null;
}

const STATUS_VIEW: Record<string, { label: string; desc: string; icon: string; ring: string }> = {
    settlement: {
        label: 'Pembayaran Berhasil',
        desc: 'Kursus sudah aktif di akun Anda. Selamat belajar!',
        icon: '✓',
        ring: 'bg-emerald-100 text-emerald-700',
    },
    pending: {
        label: 'Menunggu Pembayaran',
        desc: 'Status pembayaran masih diproses; halaman ini diperbarui otomatis.',
        icon: '…',
        ring: 'bg-amber-100 text-amber-700',
    },
    expire: {
        label: 'Pembayaran Kedaluwarsa',
        desc: 'Waktu pembayaran habis. Silakan buat pesanan baru dari halaman kursus.',
        icon: '✕',
        ring: 'bg-rose-100 text-rose-600',
    },
    cancel: {
        label: 'Pembayaran Dibatalkan',
        desc: 'Transaksi dibatalkan. Silakan buat pesanan baru dari halaman kursus.',
        icon: '✕',
        ring: 'bg-rose-100 text-rose-600',
    },
    deny: {
        label: 'Pembayaran Ditolak',
        desc: 'Pembayaran ditolak penyedia layanan. Coba metode pembayaran lain.',
        icon: '✕',
        ring: 'bg-rose-100 text-rose-600',
    },
    refund: {
        label: 'Dana Dikembalikan',
        desc: 'Dana sudah dikembalikan. Hubungi dukungan bila ada pertanyaan.',
        icon: '↩',
        ring: 'bg-amber-100 text-amber-700',
    },
};

export default function PaymentFinish({ orderId, status, payment }: Props) {
    const view = STATUS_VIEW[status] ?? STATUS_VIEW.pending;
    const settled = status === 'settlement' && Boolean(payment?.course_id);

    const { start, stop } = usePoll(3000, { only: ['payment', 'status'] }, { autoStart: false });
    useEffect(() => {
        if (status === 'pending' && orderId) {
            start();
        } else {
            stop();
        }
    }, [status, orderId, start, stop]);

    return (
        <>
            <Head title="Hasil Pembayaran" />
            <div className="mx-auto flex w-full max-w-md flex-col justify-center px-4 py-14">
                <div className="overflow-hidden rounded-2xl border border-[#e6e3f1] bg-white shadow-sm">
                    <div className="flex flex-col items-center gap-3 border-b border-[#eef0f6] bg-[#f8f9fd] px-6 py-8 text-center">
                        <span
                            className={`flex h-14 w-14 items-center justify-center rounded-full text-2xl font-black ${view.ring}`}
                        >
                            {view.icon}
                        </span>
                        <h1 className="text-2xl font-extrabold tracking-tight text-[#192335]">{view.label}</h1>
                        <span className="rounded-full bg-white px-3 py-1 font-mono text-xs font-bold text-[#556475] ring-1 ring-[#e6e3f1]">
                            {status}
                        </span>
                    </div>
                    <div className="px-6 py-5">
                        {payment ? (
                            <dl className="space-y-2.5 text-sm">
                                <div className="flex justify-between gap-3">
                                    <dt className="text-[#556475]">Produk</dt>
                                    <dd className="text-right font-semibold text-[#192335]">
                                        {payment.course_title ?? 'Kursus'}
                                    </dd>
                                </div>
                                <div className="flex justify-between gap-3">
                                    <dt className="text-[#556475]">Nomor Pesanan</dt>
                                    <dd className="font-mono text-xs text-[#192335]">{payment.order_id}</dd>
                                </div>
                                <div className="flex justify-between gap-3">
                                    <dt className="text-[#556475]">Jumlah</dt>
                                    <dd className="font-mono font-bold text-[#192335]">
                                        {formatRupiah(payment.gross_amount)}
                                    </dd>
                                </div>
                                {payment.invoice_number && (
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-[#556475]">Invoice</dt>
                                        <dd className="text-right">
                                            <a
                                                className="font-semibold text-[#2f57ef] hover:underline"
                                                href={`/api/invoices/${encodeURIComponent(payment.order_id)}/pdf`}
                                            >
                                                {payment.invoice_number} (PDF)
                                            </a>
                                        </dd>
                                    </div>
                                )}
                            </dl>
                        ) : (
                            <p className="text-sm text-[#556475]">
                                {orderId
                                    ? `Memuat detail pesanan ${orderId}…`
                                    : 'Tidak ada nomor pesanan pada tautan ini.'}
                            </p>
                        )}
                        <p className="mt-4 text-sm text-[#556475]">{view.desc}</p>
                        <div className="mt-6 grid gap-3">
                            {settled ? (
                                <Link href={`/belajar/${payment!.course_id}`} className="w-full">
                                    <Button className="w-full">Masuk Kursus</Button>
                                </Link>
                            ) : (
                                <Link href="/belajar" className="w-full">
                                    <Button className="w-full">Kursus Saya</Button>
                                </Link>
                            )}
                            <Link href="/courses" className="w-full">
                                <Button variant="outline" className="w-full">
                                    Katalog Kursus
                                </Button>
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
