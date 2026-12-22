import { Link, router } from '@inertiajs/react';

import { DataTable } from '../../components/ui/data-table';
import { Select } from '../../components/ui/select';
import { Stamp, statusTone } from '../../components/ui/stamp';
import { formatRupiah } from '../../lib/utils';

/**
 * Port tab Dashboard Admin lama: kartu statistik lintas modul, grafik
 * pendaftar per kursus terbit, dan tabel kursus yang statusnya bisa
 * disaring. Data dihitung server-side oleh handler aplikasi
 * (`src/http/handlers/admin.rs`).
 */

interface Stats {
    totalCourses: number;
    courseByStatus: Record<string, number>;
    totalUsers: number;
    totalStudents: number;
    revenue: number;
    revenueCount: number;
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
    filters: { status: string | null };
}

const LABEL_STATUS: Record<string, string> = {
    published: 'Terbit',
    pending_review: 'Review',
    draft: 'Draf',
    rejected: 'Ditolak',
    archived: 'Arsip',
    all: 'total',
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

export default function Dashboard({ stats, pendaftar, kursus, filters }: Props) {
    const status = stats.courseByStatus;
    const maxPendaftar = Math.max(1, ...pendaftar.map((p) => p.studentsCount));
    const statusAktif = filters.status ?? 'published';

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
                <Stat
                    label="Pendapatan"
                    value={formatRupiah(stats.revenue)}
                    sub={`Pembayaran lunas · ${stats.revenueCount} transaksi`}
                />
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

            <section className="mt-6">
                <DataTable
                    title="Daftar Kursus"
                    headerExtra={`${kursus.length} kursus ${LABEL_STATUS[statusAktif] ?? statusAktif}`}
                    headerActions={
                        <>
                            <Select
                                aria-label="Filter status kursus"
                                variant="sm"
                                className="w-52"
                                value={statusAktif}
                                onChange={(e) =>
                                    router.get('/admin', { status: e.target.value }, { preserveState: true })
                                }
                            >
                                <option value="published">Terbit ({status.published ?? 0})</option>
                                <option value="pending_review">Review ({status.pending_review ?? 0})</option>
                                <option value="draft">Draft ({status.draft ?? 0})</option>
                                <option value="rejected">Ditolak ({status.rejected ?? 0})</option>
                                <option value="archived">Arsip ({status.archived ?? 0})</option>
                                <option value="all">Semua ({stats.totalCourses})</option>
                            </Select>
                            <Link href="/admin/kursus" className="text-sm font-semibold text-[#2f57ef] hover:underline">
                                Kelola semua
                            </Link>
                        </>
                    }
                    columns={[
                        {
                            key: 'kursus',
                            header: 'Kursus',
                            sortValue: (c: KursusAdmin) => c.title,
                            searchValue: (c: KursusAdmin) => `${c.title} ${c.slug} ${c.mentorName} ${c.categoryName}`,
                            render: (c: KursusAdmin) => (
                                <>
                                    <Link
                                        href={`/courses/${c.slug}`}
                                        className="block max-w-72 truncate font-semibold hover:text-[#2f57ef]"
                                    >
                                        {c.title}
                                    </Link>
                                    <span className="font-mono text-[10px] text-[#556475]">/{c.slug}</span>
                                </>
                            ),
                        },
                        {
                            key: 'mentor',
                            header: 'Mentor',
                            sortValue: (c: KursusAdmin) => c.mentorName,
                            render: (c: KursusAdmin) => c.mentorName,
                        },
                        {
                            key: 'kategori',
                            header: 'Kategori',
                            sortValue: (c: KursusAdmin) => c.categoryName,
                            render: (c: KursusAdmin) => c.categoryName,
                        },
                        {
                            key: 'harga',
                            header: 'Harga',
                            headerClassName: 'text-right',
                            cellClassName: 'text-right',
                            sortValue: (c: KursusAdmin) => (c.isFree ? 0 : c.price),
                            render: (c: KursusAdmin) => (
                                <span className="font-mono">{c.isFree ? 'Gratis' : formatRupiah(c.price)}</span>
                            ),
                        },
                        {
                            key: 'pendaftar',
                            header: 'Pendaftar',
                            headerClassName: 'text-right',
                            cellClassName: 'text-right',
                            sortValue: (c: KursusAdmin) => c.studentsCount,
                            render: (c: KursusAdmin) => <span className="font-mono font-bold">{c.studentsCount}</span>,
                        },
                        {
                            key: 'status',
                            header: 'Status',
                            sortValue: (c: KursusAdmin) => c.status,
                            render: (c: KursusAdmin) => (
                                <Stamp tone={statusTone(c.status)}>{LABEL_STATUS[c.status] ?? c.status}</Stamp>
                            ),
                        },
                    ]}
                    rows={kursus}
                    rowKey={(c) => String(c.id)}
                    minW="min-w-[860px]"
                    searchable
                    searchPlaceholder="Cari kursus…"
                    sortable
                    paginated
                    emptyMessage={`Belum ada kursus ${LABEL_STATUS[statusAktif] ?? statusAktif}.`}
                />
            </section>
        </main>
    );
}
