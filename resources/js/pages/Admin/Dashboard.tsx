import { Link } from '@inertiajs/react';

import { formatRupiah } from '../../lib/utils';

/**
 * Port tab Dashboard Admin lama: kartu statistik lintas modul, grafik
 * pendaftar per kursus terbit, dan tabel kursus terbit. Data dihitung
 * server-side oleh handler aplikasi (`src/http/handlers/admin.rs`).
 */

interface Stats {
    totalCourses: number;
    courseByStatus: Record<string, number>;
    totalUsers: number;
    totalStudents: number;
    revenue: number;
}

interface Pendaftar {
    id: number;
    title: string;
    studentsCount: number;
}

interface KursusAdmin {
    id: number;
    title: string;
    slug: string;
    mentorName: string;
    categoryName: string;
    price: number;
    isFree: boolean;
    studentsCount: number;
    status: string;
}

interface Props {
    stats: Stats;
    pendaftar: Pendaftar[];
    kursus: KursusAdmin[];
}

const LABEL_STATUS: Record<string, string> = {
    published: 'Terbit',
    pending_review: 'Review',
    draft: 'Draf',
    rejected: 'Ditolak',
    archived: 'Arsip',
};

function Stat({ label, value, sub }: { label: string; value: number | string; sub: string }) {
    return (
        <div className="rounded-[12px] border border-[#e6e3f1] bg-white px-5 py-4 shadow-sm">
            <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">{label}</p>
            <p className="mt-1 text-2xl font-extrabold tracking-tight text-[#192335]">{value}</p>
            <p className="mt-0.5 text-xs text-[#556475]">{sub}</p>
        </div>
    );
}

export default function Dashboard({ stats, pendaftar, kursus }: Props) {
    const status = stats.courseByStatus;
    const maxPendaftar = Math.max(1, ...pendaftar.map((p) => p.studentsCount));

    return (
        <main className="mx-auto w-full max-w-7xl px-4 py-8 xl:px-6">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#192335]">Dashboard</h1>
            <p className="mt-1 text-sm text-[#556475]">Ringkasan lintas modul panel admin.</p>

            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat
                    label="Total Kursus"
                    value={stats.totalCourses}
                    sub={`${status.published ?? 0} Terbit · ${status.pending_review ?? 0} Review · ${status.draft ?? 0} Draf · ${status.rejected ?? 0} Ditolak · ${status.archived ?? 0} Arsip`}
                />
                <Stat label="Total Pengguna" value={stats.totalUsers} sub="Semua peran" />
                <Stat label="Total Pendaftar" value={stats.totalStudents} sub="Akumulasi seluruh kursus" />
                <Stat label="Pendapatan" value={formatRupiah(stats.revenue)} sub="Pembayaran lunas" />
            </div>

            <section className="mt-6 rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-6 shadow-sm">
                <p className="mb-4 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                    Grafik · Pendaftar per Kursus Terbit
                </p>
                {pendaftar.length === 0 ? (
                    <p className="py-6 text-center font-mono text-xs text-[#556475]">
                        Belum ada kursus untuk ditampilkan.
                    </p>
                ) : (
                    <div className="space-y-2.5">
                        {pendaftar.map((c) => (
                            <div key={c.id} className="flex items-center gap-3">
                                <span className="w-44 min-w-0 truncate text-xs font-semibold sm:w-56" title={c.title}>
                                    {c.title}
                                </span>
                                <div className="h-5 min-w-0 flex-1 rounded-full bg-[#ebeffa]/60">
                                    <div
                                        className="h-full rounded-full bg-gradient-to-r from-[#2f57ef] to-[#7c2e9d] transition-all"
                                        style={{
                                            width: `${Math.round((c.studentsCount / maxPendaftar) * 100)}%`,
                                            minWidth: c.studentsCount > 0 ? 8 : 0,
                                        }}
                                    />
                                </div>
                                <span className="w-10 text-right font-mono text-xs font-bold">{c.studentsCount}</span>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            <section className="mt-6 overflow-x-auto rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-[#e6e3f1] px-6 py-4">
                    <h2 className="font-extrabold text-[#192335]">Daftar Kursus</h2>
                    <Link href="/admin/kursus" className="text-sm font-semibold text-[#2f57ef] hover:underline">
                        Kelola semua
                    </Link>
                </div>
                <table className="w-full min-w-[760px] text-left text-sm">
                    <thead>
                        <tr className="border-b border-[#e6e3f1] font-mono text-[10px] tracking-[0.14em] text-[#556475] uppercase">
                            <th className="px-6 py-3 font-bold">Kursus</th>
                            <th className="px-6 py-3 font-bold">Mentor</th>
                            <th className="px-6 py-3 font-bold">Kategori</th>
                            <th className="px-6 py-3 text-right font-bold">Harga</th>
                            <th className="px-6 py-3 text-right font-bold">Pendaftar</th>
                            <th className="px-6 py-3 font-bold">Status</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e6e3f1]">
                        {kursus.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-6 py-10 text-center text-[#556475]">
                                    Belum ada kursus terbit.
                                </td>
                            </tr>
                        ) : (
                            kursus.map((c) => (
                                <tr key={c.id}>
                                    <td className="px-6 py-3">
                                        <Link
                                            href={`/courses/${c.slug}`}
                                            className="block max-w-72 truncate font-semibold hover:text-[#2f57ef]"
                                        >
                                            {c.title}
                                        </Link>
                                        <span className="font-mono text-[10px] text-[#556475]">/{c.slug}</span>
                                    </td>
                                    <td className="px-6 py-3">{c.mentorName}</td>
                                    <td className="px-6 py-3">{c.categoryName}</td>
                                    <td className="px-6 py-3 text-right font-mono">
                                        {c.isFree ? 'Gratis' : formatRupiah(c.price)}
                                    </td>
                                    <td className="px-6 py-3 text-right font-mono font-bold">{c.studentsCount}</td>
                                    <td className="px-6 py-3">
                                        <span className="inline-flex rounded-full bg-[#eef2ff] px-2.5 py-1 text-[11px] font-semibold text-[#2f57ef]">
                                            {LABEL_STATUS[c.status] ?? c.status}
                                        </span>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </section>
        </main>
    );
}
