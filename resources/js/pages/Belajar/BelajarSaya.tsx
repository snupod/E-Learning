import { Link, router } from '@inertiajs/react';
import { BookOpen, Download, GraduationCap } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '../../components/ui/button';
import { toast } from '../../lib/toast';
import { formatTanggal } from '../../lib/utils';

interface KursusSaya {
    enrollment_id: number;
    course_id: number;
    title: string;
    slug: string;
    source: string;
    progress_percent: number;
    lecture_count: number;
    last_lecture_id: number | null;
    completed_at: string | null;
    thumbnail_url: string | null;
}

interface TransaksiSaya {
    id: number;
    order_id: string;
    course_id: number;
    course_title: string | null;
    gross_amount: number;
    status: string;
    created_at: string;
    invoice_number: string | null;
}

interface DaftarTransaksi {
    items: TransaksiSaya[];
    total: number;
}

interface SertifikatRingkas {
    id: number;
    code: string;
    course_id: number;
    course_title: string | null;
    status: string;
    issued_at: string;
    pdf_url: string | null;
}

type Tab = 'kursus' | 'transaksi' | 'sertifikat';

async function unduhBerkas(url: string, nama: string): Promise<void> {
    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = nama;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(objUrl), 30_000);
        toast.success('Unduhan dimulai.');
    } catch {
        toast.error('Gagal mengunduh berkas. Coba lagi.');
    }
}

function TabChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={
                active
                    ? 'rounded-lg border border-[#2f57ef] bg-[#2f57ef]/10 px-4 py-2 font-mono text-[11px] font-bold tracking-[0.14em] text-[#2f57ef] uppercase transition'
                    : 'rounded-lg border border-[#d4dced] px-4 py-2 font-mono text-[11px] font-bold tracking-[0.14em] text-[#556475] uppercase transition hover:border-[#2f57ef] hover:text-[#2f57ef]'
            }
        >
            {children}
        </button>
    );
}

function Lencana({ children, selesai }: { children: string; selesai: boolean }) {
    return (
        <span
            className={
                selesai
                    ? 'shrink-0 rounded-full bg-[#e9f9ee] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-widest text-[#146c2e]'
                    : 'shrink-0 rounded-full bg-[#eef2ff] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-widest text-[#2f57ef]'
            }
        >
            {children}
        </span>
    );
}

/** Chip status transaksi: paritas Stamp lama (settlement = terbit, lainnya = info). */
function LencanaStatus({ status }: { status: string }) {
    return (
        <span
            className={
                status === 'settlement'
                    ? 'inline-flex items-center gap-1 rounded-full bg-[#eef2ff] px-2.5 py-1 text-[11px] leading-none font-bold tracking-[0.06em] text-[#2f57ef] uppercase'
                    : 'inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] leading-none font-bold tracking-[0.06em] text-slate-600 uppercase'
            }
        >
            {status}
        </span>
    );
}

/** Tombol unduh invoice PDF; kosong (—) bila invoice belum terbit. */
function InvoiceDownload({ orderId, invoiceNumber }: { orderId: string; invoiceNumber: string | null }) {
    const [mengunduh, setMengunduh] = useState(false);
    const [gagal, setGagal] = useState(false);

    if (!invoiceNumber) return <span className="text-xs text-[#556475]">—</span>;

    const unduh = async () => {
        setMengunduh(true);
        setGagal(false);
        try {
            await unduhBerkas(`/api/invoices/${encodeURIComponent(orderId)}/pdf`, `${invoiceNumber}.pdf`);
        } catch {
            setGagal(true);
        } finally {
            setMengunduh(false);
        }
    };

    return (
        <span className="inline-flex flex-col items-start gap-1">
            <Button type="button" variant="outline" size="sm" disabled={mengunduh} onClick={() => void unduh()}>
                <Download aria-hidden className="size-3.5" />
                {mengunduh ? 'Mengunduh...' : 'Invoice PDF'}
            </Button>
            {gagal && (
                <span className="text-[11px] font-semibold text-[#b00020]">
                    Invoice gagal diunduh. Silakan coba lagi.
                </span>
            )}
        </span>
    );
}

export default function BelajarSaya({
    kursus,
    transaksi,
    sertifikat,
}: {
    kursus: KursusSaya[];
    transaksi: DaftarTransaksi;
    sertifikat: SertifikatRingkas[];
}) {
    const [tab, setTab] = useState<Tab>('kursus');

    // PDF dirender via antrean — cek ulang selama masih ada sertifikat 'processing'.
    useEffect(() => {
        if (!sertifikat.some((c) => c.status === 'processing')) return;
        const timer = window.setInterval(() => {
            router.reload({ only: ['sertifikat'] });
        }, 2_000);
        return () => window.clearInterval(timer);
    }, [sertifikat]);

    return (
        <div className="mx-auto w-full max-w-6xl px-4 py-10">
            <h1 className="text-3xl font-extrabold tracking-tight">Lembar Belajar Saya</h1>
            <div className="mt-6 flex flex-wrap gap-2">
                <TabChip active={tab === 'kursus'} onClick={() => setTab('kursus')}>
                    Kursus Saya
                </TabChip>
                <TabChip active={tab === 'transaksi'} onClick={() => setTab('transaksi')}>
                    Transaksi
                </TabChip>
                <TabChip active={tab === 'sertifikat'} onClick={() => setTab('sertifikat')}>
                    Sertifikat
                </TabChip>
            </div>

            <div className="mt-6">
                {tab === 'kursus' &&
                    (kursus.length === 0 ? (
                        <div className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-12 text-center shadow-sm">
                            <BookOpen className="mx-auto mb-4 h-10 w-10 text-[#2f57ef]" />
                            <p className="text-lg font-extrabold">Belum ada kursus di daftar belajar Anda</p>
                            <p className="mt-1.5 text-sm text-[#556475]">
                                Pilih kursus gratis maupun berbayar, mulai belajar, dan raih sertifikat terverifikasi.
                            </p>
                            <Link
                                href="/courses"
                                className="mt-6 inline-flex h-11 items-center rounded-lg bg-[#2f57ef] px-5 text-sm font-bold text-white transition hover:bg-[#2443c8]"
                            >
                                Jelajahi Katalog →
                            </Link>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {kursus.map((row) => {
                                const selesai = Boolean(row.completed_at);
                                const href = `/belajar/${row.course_id}${!selesai && row.last_lecture_id ? `?lecture=${row.last_lecture_id}` : ''}`;
                                return (
                                    <article
                                        key={row.enrollment_id}
                                        className="flex flex-col gap-4 rounded-[12px] border border-[#e6e3f1] bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:flex-row sm:items-center"
                                    >
                                        {row.thumbnail_url ? (
                                            <img
                                                src={row.thumbnail_url}
                                                alt={row.title}
                                                className="h-24 w-full shrink-0 rounded-xl object-cover sm:h-28 sm:w-36"
                                            />
                                        ) : (
                                            <div className="grid h-24 w-full shrink-0 place-items-center rounded-xl bg-[#2f57ef] sm:h-28 sm:w-36">
                                                <span className="text-3xl font-extrabold text-white/95">
                                                    {row.title
                                                        .split(' ')
                                                        .filter(Boolean)
                                                        .slice(0, 2)
                                                        .map((w) => w.charAt(0).toUpperCase())
                                                        .join('') || 'MC'}
                                                </span>
                                            </div>
                                        )}
                                        <div className="flex min-w-0 flex-1 flex-col">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <Link
                                                    href={href}
                                                    className="text-lg leading-snug font-extrabold transition hover:text-[#2f57ef]"
                                                >
                                                    {row.title}
                                                </Link>
                                                <Lencana selesai={selesai}>
                                                    {selesai
                                                        ? 'LULUS'
                                                        : row.progress_percent === 0
                                                          ? 'BELUM MULAI'
                                                          : 'BERLANJUT'}
                                                </Lencana>
                                            </div>
                                            <p className="mt-1.5 font-mono text-[10px] font-bold tracking-[0.18em] text-[#556475] uppercase">
                                                {row.lecture_count} materi ·{' '}
                                                {row.source === 'purchased'
                                                    ? 'BERBAYAR'
                                                    : row.source === 'manual'
                                                      ? 'GRATIS (GRANT)'
                                                      : 'GRATIS'}
                                                {selesai && row.completed_at
                                                    ? ` · SELESAI ${formatTanggal(row.completed_at)}`
                                                    : ''}
                                            </p>
                                            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                                                <div className="flex w-full max-w-[240px] items-center gap-2">
                                                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#e6e3f1]">
                                                        <div
                                                            className="h-full rounded-full bg-[#2f57ef]"
                                                            style={{ width: `${row.progress_percent}%` }}
                                                        />
                                                    </div>
                                                    <span className="font-mono text-xs font-bold">
                                                        {row.progress_percent}%
                                                    </span>
                                                </div>
                                                <Link href={href} className="shrink-0">
                                                    <Button
                                                        size="sm"
                                                        variant={selesai ? 'outline' : 'primary'}
                                                        className="text-xs"
                                                    >
                                                        {selesai
                                                            ? 'Tinjau Materi'
                                                            : row.progress_percent === 0
                                                              ? 'Mulai Belajar'
                                                              : 'Lanjutkan'}{' '}
                                                        →
                                                    </Button>
                                                </Link>
                                            </div>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    ))}

                {tab === 'transaksi' &&
                    (transaksi.items.length === 0 ? (
                        <div className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-12 text-center shadow-sm">
                            <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-xl bg-[#eef2ff] text-2xl">
                                🧾
                            </div>
                            <p className="text-lg font-extrabold">Belum ada transaksi</p>
                            <p className="mt-1.5 text-sm text-[#556475]">
                                Kursus berbayar yang Anda beli akan tercatat di sini.
                            </p>
                        </div>
                    ) : (
                        <div className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-6 shadow-sm">
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-base font-extrabold">Riwayat Transaksi</h3>
                                <span className="font-mono text-[11px] text-[#556475]">{transaksi.total} records</span>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[560px] text-left text-sm">
                                    <thead>
                                        <tr>
                                            <th className="border-b border-[#e6e3f1] px-3 pb-2.5 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                                                Order
                                            </th>
                                            <th className="border-b border-[#e6e3f1] px-3 pb-2.5 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                                                Nilai
                                            </th>
                                            <th className="border-b border-[#e6e3f1] px-3 pb-2.5 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                                                Status
                                            </th>
                                            <th className="border-b border-[#e6e3f1] px-3 pb-2.5 text-right font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                                                Waktu
                                            </th>
                                            <th className="border-b border-[#e6e3f1] px-3 pb-2.5 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                                                Invoice
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {transaksi.items.map((t) => (
                                            <tr
                                                key={t.id}
                                                className="border-b border-[#e6e3f1] transition-colors last:border-b-0 hover:bg-[#ebeffa] even:bg-[#ebeffa]/55"
                                            >
                                                <td className="px-3 py-2.5 align-middle">
                                                    <span className="font-mono text-xs">
                                                        {t.order_id.slice(0, 28)}…
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2.5 align-middle">
                                                    <span className="font-mono text-xs font-semibold">
                                                        Rp{t.gross_amount.toLocaleString('id-ID')}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2.5 align-middle">
                                                    <LencanaStatus status={t.status} />
                                                </td>
                                                <td className="px-3 py-2.5 text-right align-middle">
                                                    <span className="font-mono text-[11px] text-[#556475]">
                                                        {t.created_at
                                                            ? new Date(t.created_at).toLocaleString('id-ID')
                                                            : '—'}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2.5 align-middle">
                                                    <InvoiceDownload
                                                        orderId={t.order_id}
                                                        invoiceNumber={t.invoice_number}
                                                    />
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ))}

                {tab === 'sertifikat' &&
                    (sertifikat.length === 0 ? (
                        <div className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-12 text-center shadow-sm">
                            <GraduationCap className="mx-auto mb-4 h-10 w-10 text-[#2f57ef]" />
                            <p className="text-lg font-extrabold">Belum ada sertifikat</p>
                            <p className="mt-1.5 text-sm text-[#556475]">
                                Selesaikan seluruh materi kursus untuk mencetak sertifikat berkode unik.
                            </p>
                        </div>
                    ) : (
                        <div className="grid gap-4 md:grid-cols-2">
                            {sertifikat.map((c) => (
                                <div
                                    key={c.id}
                                    className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-6 shadow-sm"
                                >
                                    <p className="font-mono text-[10px] tracking-widest text-[#556475] uppercase">
                                        Kode Verifikasi
                                    </p>
                                    <p className="font-mono text-lg font-bold text-[#2f57ef]">{c.code}</p>
                                    <p className="mt-2 text-sm">{c.course_title ?? 'Kursus'}</p>
                                    <p className="font-mono text-[11px] text-[#556475]">{formatTanggal(c.issued_at)}</p>
                                    {c.status === 'processing' && (
                                        <p className="mt-2 text-xs font-semibold text-[#556475]">Sedang diproses…</p>
                                    )}
                                    {c.pdf_url && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                void unduhBerkas(c.pdf_url as string, `sertifikat-${c.code}.pdf`)
                                            }
                                            className="mt-4 inline-block rounded-lg border border-[#d4dced] px-4 py-2 text-xs font-semibold hover:border-[#2f57ef] hover:text-[#2f57ef]"
                                        >
                                            Unduh PDF
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    ))}
            </div>

            <p className="mt-8 text-sm">
                <Link href="/sertifikat-saya" className="font-semibold text-[#2f57ef] hover:underline">
                    Lihat semua sertifikat saya →
                </Link>
            </p>
        </div>
    );
}
