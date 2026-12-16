import { Link } from '@inertiajs/react';
import { BookOpen, GraduationCap } from 'lucide-react';
import { useState } from 'react';

import { Button } from '../../components/ui/button';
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

interface SertifikatRingkas {
    id: number;
    code: string;
    course_id: number;
    course_title: string | null;
    status: string;
    issued_at: string;
    pdf_url: string | null;
}

type Tab = 'kursus' | 'sertifikat';

async function unduhPdf(url: string, code: string): Promise<void> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = `sertifikat-${code}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 30_000);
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

export default function BelajarSaya({ kursus, sertifikat }: { kursus: KursusSaya[]; sertifikat: SertifikatRingkas[] }) {
    const [tab, setTab] = useState<Tab>('kursus');

    return (
        <div className="mx-auto w-full max-w-6xl px-4 py-10">
            <h1 className="text-3xl font-extrabold tracking-tight">Lembar Belajar Saya</h1>
            <div className="mt-6 flex flex-wrap gap-2">
                <TabChip active={tab === 'kursus'} onClick={() => setTab('kursus')}>
                    Kursus Saya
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
                                            onClick={() => void unduhPdf(c.pdf_url as string, c.code)}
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
