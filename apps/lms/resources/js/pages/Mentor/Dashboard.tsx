import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { cn } from '../../lib/utils';
import type { PageProps } from '../../types';
import type { KartuKursus } from './Kursus';

/**
 * Port MentorDashboardPage lama (statistik + grafik per kursus) ke props
 * Inertia. completionRate/unansweredQuestions null dari handler katalog
 * (milik belajar/sosial). DashboardSidebar lama belum diport — diganti
 * bilah tautan lokal di dalam AppLayout.
 */

export interface StatsMentor {
    students: number;
    coursesPublished: number;
    coursesTotal: number;
    coursesArchived: number;
    avgRating: number;
    completionRate: number | null;
    unansweredQuestions: number | null;
}

interface DashboardProps {
    stats: StatsMentor;
    courses: KartuKursus[];
}

export const MENTOR_NAV = [
    { key: 'dashboard', label: 'Dashboard', to: '/mentor' },
    { key: 'kursus', label: 'Kursus Saya', to: '/mentor/kursus' },
    { key: 'kupon', label: 'Kupon', to: '/mentor/kupon' },
] as const;

export function MentorNav({ active }: { active: string }) {
    return (
        <nav aria-label="Panel mentor" className="mb-6 flex flex-wrap gap-1 border-b border-[#e6e3f1]">
            {MENTOR_NAV.map((n) => (
                <Link
                    key={n.key}
                    href={n.to}
                    aria-current={active === n.key ? 'page' : undefined}
                    className={cn(
                        '-mb-px border-b-2 px-3 py-2 text-sm font-semibold transition',
                        active === n.key
                            ? 'border-[#2f57ef] text-[#2f57ef]'
                            : 'border-transparent text-[#556475] hover:text-[#192335]',
                    )}
                >
                    {n.label}
                </Link>
            ))}
        </nav>
    );
}

function ChartCard({ children, className }: { children: ReactNode; className?: string }) {
    return <div className={cn('rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm', className)}>{children}</div>;
}

export default function Dashboard({ stats, courses }: DashboardProps) {
    const { props } = usePage<PageProps>();
    const role = props.auth.user?.role;

    const byStudents = [...courses].sort((a, b) => b.studentsCount - a.studentsCount).slice(0, 10);
    const maxStudents = Math.max(1, ...byStudents.map((c) => c.studentsCount));
    const ratedCourses = courses.filter((c) => c.ratingCount > 0);

    if (role && role === 'student') {
        return (
            <main className="mx-auto max-w-7xl px-4 py-10 xl:px-6">
                <p className="text-sm text-[#556475]">Panel mentor khusus mentor dan admin.</p>
            </main>
        );
    }

    return (
        <main className="mx-auto w-full max-w-7xl px-4 py-8 xl:px-6">
            <MentorNav active="dashboard" />
            <h1 className="text-2xl font-extrabold tracking-tight">Dashboard Mentor</h1>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <StatCard label="Siswa terdaftar" value={String(stats.students)} />
                <StatCard label="Kursus terbit" value={`${stats.coursesPublished} / ${stats.coursesTotal}`} />
                <StatCard
                    label="Rata-rata penilaian"
                    value={stats.avgRating > 0 ? `★ ${stats.avgRating.toFixed(1)}` : '—'}
                    accent
                />
                <StatCard
                    label="Tingkat penyelesaian"
                    value={stats.completionRate === null ? '—' : `${stats.completionRate}%`}
                />
                <StatCard label="Kursus diarsipkan" value={String(stats.coursesArchived)} />
                <StatCard
                    label="Tanya Jawab belum dijawab"
                    value={stats.unansweredQuestions === null ? '—' : String(stats.unansweredQuestions)}
                    accent={(stats.unansweredQuestions ?? 0) > 0}
                />
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <ChartCard className="px-6 py-6">
                    <p className="mb-4 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                        Grafik A — Peserta per Kursus
                    </p>
                    {byStudents.length === 0 ? (
                        <p className="py-6 text-center font-mono text-xs text-[#556475]">Belum ada kursus.</p>
                    ) : (
                        <div className="space-y-2.5">
                            {byStudents.map((c) => (
                                <div key={c.id} className="flex items-center gap-3">
                                    <span
                                        className="w-36 min-w-0 truncate text-xs font-semibold sm:w-48"
                                        title={c.title}
                                    >
                                        {c.title}
                                    </span>
                                    <div className="h-5 min-w-0 flex-1 rounded-full bg-[#ebeffa]/60">
                                        <div
                                            className="h-full rounded-full bg-gradient-to-r from-[#2f57ef] to-[#7c2e9d] transition-all"
                                            style={{ width: `${Math.round((c.studentsCount / maxStudents) * 100)}%` }}
                                        />
                                    </div>
                                    <span className="w-10 text-right font-mono text-xs font-bold">
                                        {c.studentsCount}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </ChartCard>

                <ChartCard className="px-6 py-6">
                    <p className="mb-4 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                        Grafik B — Penilaian per Kursus
                    </p>
                    {ratedCourses.length === 0 ? (
                        <p className="py-6 text-center font-mono text-xs text-[#556475]">Belum ada ulasan masuk.</p>
                    ) : (
                        <div className="space-y-2.5">
                            {ratedCourses.map((c) => (
                                <div key={c.id} className="flex items-center gap-3">
                                    <span
                                        className="w-36 min-w-0 truncate text-xs font-semibold sm:w-48"
                                        title={c.title}
                                    >
                                        {c.title}
                                    </span>
                                    <div className="h-5 min-w-0 flex-1 rounded-full bg-[#ebeffa]/60">
                                        <div
                                            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-500 transition-all"
                                            style={{ width: `${Math.round((c.ratingAvg / 5) * 100)}%` }}
                                        />
                                    </div>
                                    <span className="w-16 text-right font-mono text-xs font-bold">
                                        ★ {c.ratingAvg.toFixed(1)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </ChartCard>
            </div>

            <div className="mt-6">
                <Link
                    href="/mentor/kursus"
                    className="font-mono text-xs text-[#2f57ef] underline-offset-2 hover:underline"
                >
                    Kelola kursus →
                </Link>
            </div>
        </main>
    );
}

function StatCard({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
    return (
        <ChartCard className="px-6 py-6">
            <p className="font-mono text-[10px] tracking-widest text-[#556475] uppercase">{label}</p>
            <p className={cn('mt-1 font-mono text-xl font-bold', accent && 'text-amber-500')}>{value}</p>
        </ChartCard>
    );
}
