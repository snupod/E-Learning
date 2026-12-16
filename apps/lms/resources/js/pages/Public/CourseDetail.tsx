import { Link, usePage } from '@inertiajs/react';
import { useState, type ReactNode } from 'react';

import { Button } from '../../components/ui/button';
import { cn, formatRupiah } from '../../lib/utils';
import type { PageProps } from '../../types';

/**
 * Port CourseDetail.tsx lama (bagian publik) ke props Inertia.
 * Enroll/beli (belajar/pembayaran) dan progres milik gelombang modulnya —
 * di sini CTA menuju /belajar/{id} atau /login. `ulasan` dipasok handler
 * katalog lewat kontrak kernel penyedia ulasan sosial.
 */

export interface UlasanKursus {
    rating: number;
    review: string;
    mentorReply: string;
    authorName: string;
    createdAt: string;
}

export interface CourseDetailData {
    id: number;
    title: string;
    slug: string;
    summary: string;
    description: string;
    price: number;
    currency: string;
    status: string;
    difficulty: string;
    language: string;
    learnings: string[];
    requirements: string[];
    thumbnailKey: string;
    promoVideoKey: string;
    studentsCount: number;
    ratingAvg: number;
    ratingCount: number;
    isFree: boolean;
    mentorName: string;
    categoryId: number | null;
    categoryName: string;
    featured: boolean;
    createdAt: string;
}

export interface CourseLecture {
    id: number;
    title: string;
    lectureType: string;
    order: number;
    durationSec: number;
    hasVideo: boolean;
    subSectionId: number | null;
    isPreview: boolean;
    sectionId: number;
    courseId: number;
}

export interface Bab {
    id: number;
    title: string;
    order: number;
    lectures: CourseLecture[];
    subsections: Array<{ id: number; title: string; order: number; lectures: CourseLecture[] }>;
}

interface CourseDetailProps {
    course: CourseDetailData;
    curriculum: Bab[];
    ulasan: UlasanKursus[];
    slug: string;
}

const DIFFICULTY_LABELS: Record<string, string> = { beginner: 'Pemula', intermediate: 'Menengah', advanced: 'Mahir' };
const LANGUAGE_LABELS: Record<string, string> = { id: 'Bahasa Indonesia', en: 'English' };

export default function CourseDetail({ course, curriculum, ulasan }: CourseDetailProps) {
    const { props } = usePage<PageProps>();
    const user = props.auth.user;

    const countAll = (s: Bab) => s.lectures.length + s.subsections.reduce((a, sub) => a + sub.lectures.length, 0);
    const sumDur = (s: Bab) =>
        s.lectures.reduce((a, l) => a + l.durationSec, 0) +
        s.subsections.reduce((a, sub) => a + sub.lectures.reduce((x, l) => x + l.durationSec, 0), 0);
    const totalLectures = curriculum.reduce((acc, s) => acc + countAll(s), 0);
    const totalDuration = curriculum.reduce((acc, s) => acc + sumDur(s), 0);
    const minutes = Math.ceil(totalDuration / 60);

    return (
        <div className="min-h-screen">
            <section className="bg-[#192335] pt-10 pb-24 text-white">
                <div className="mx-auto max-w-7xl px-4 xl:px-6">
                    <nav className="mb-5 font-mono text-[11px] tracking-[0.14em] text-[#8b98b5] uppercase">
                        <Link href="/" className="hover:text-white">
                            Home
                        </Link>
                        <span aria-hidden> · </span>
                        <Link href="/courses" className="hover:text-white">
                            Katalog
                        </Link>
                        <span aria-hidden> · </span>
                        <span className="text-white">{course.categoryName}</span>
                    </nav>
                    <h1 className="max-w-3xl text-3xl leading-tight font-extrabold tracking-tight md:text-[40px] md:leading-[1.15]">
                        {course.title}
                    </h1>
                    <p className="mt-4 max-w-3xl leading-relaxed text-[#c5cede]">{course.summary}</p>
                    <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#8b98b5]">
                        <span className="flex items-center gap-2">
                            <span className="grid h-7 w-7 place-items-center rounded-full bg-white/10 font-mono text-[11px]">
                                {course.mentorName.slice(0, 1).toUpperCase()}
                            </span>
                            Oleh <b className="text-white">{course.mentorName}</b>
                        </span>
                        <span>👥 {course.studentsCount} siswa</span>
                        {minutes > 0 && <span>⏱ ~{minutes} menit</span>}
                        {course.ratingCount > 0 && (
                            <span>
                                ★ {course.ratingAvg.toFixed(1)} ({course.ratingCount} ulasan)
                            </span>
                        )}
                    </div>
                </div>
            </section>

            <div className="mx-auto -mt-16 max-w-7xl px-4 pb-20 xl:px-6">
                <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
                    <div className="min-w-0 space-y-6">
                        <Panel className="p-6">
                            <h2 className="mb-2 text-xl font-extrabold">Deskripsi</h2>
                            <ExpandableDescription text={course.description || ''} />
                            <h3 className="mt-6 mb-3 text-lg font-extrabold">Apa yang akan Anda kuasai</h3>
                            <ul className="grid gap-2.5 sm:grid-cols-2">
                                {(course.learnings?.length
                                    ? course.learnings
                                    : ['Materi disusun bertahap sesuai kurikulum']
                                ).map((l) => (
                                    <li key={l} className="flex gap-2.5 text-sm leading-relaxed text-[#556475]">
                                        <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-[10px] font-bold text-emerald-600">
                                            ✓
                                        </span>
                                        {l}
                                    </li>
                                ))}
                            </ul>
                            <h3 className="mt-6 mb-3 text-lg font-extrabold">Prasyarat</h3>
                            <ul className="list-inside list-disc space-y-1 text-sm text-[#556475]">
                                {(course.requirements?.length
                                    ? course.requirements
                                    : ['Tidak ada prasyarat khusus']
                                ).map((r) => (
                                    <li key={r}>{r}</li>
                                ))}
                            </ul>
                        </Panel>

                        <Panel className="p-6">
                            <h2 className="mb-4 text-xl font-extrabold">Kurikulum</h2>
                            <div className="space-y-3">
                                {curriculum.map((section, si) => (
                                    <CurriculumRow key={section.id} index={si + 1} section={section} />
                                ))}
                                {totalLectures === 0 && <p className="text-sm text-[#556475]">Materi menyusul.</p>}
                            </div>
                        </Panel>

                        <Panel className="p-6">
                            <h2 className="mb-4 text-xl font-extrabold">Ulasan &amp; Rating</h2>
                            {ulasan.length === 0 ? (
                                <p className="text-sm text-[#556475]">Belum ada ulasan untuk kursus ini.</p>
                            ) : (
                                <div className="space-y-4">
                                    <p className="text-sm text-[#556475]">{ulasan.length} ulasan</p>
                                    {ulasan.map((u, i) => (
                                        <article key={i} className="border-t border-dashed border-[#e6e3f1] pt-3">
                                            <p className="text-sm font-semibold">
                                                {u.authorName}{' '}
                                                <span className="font-normal text-[#556475]">★ {u.rating}</span>
                                            </p>
                                            {u.review && <p className="mt-1 text-sm text-[#33415c]">{u.review}</p>}
                                            {u.mentorReply && (
                                                <p className="mt-2 text-sm text-[#556475]">
                                                    Balasan mentor: {u.mentorReply}
                                                </p>
                                            )}
                                        </article>
                                    ))}
                                </div>
                            )}
                        </Panel>
                    </div>

                    <aside className="h-fit lg:sticky lg:top-24">
                        <Panel className="overflow-hidden">
                            <div className="p-5">
                                <div className="flex items-baseline gap-3">
                                    <span className="text-[28px] font-extrabold tracking-tight">
                                        {course.isFree ? 'Gratis' : formatRupiah(course.price)}
                                    </span>
                                    {!course.isFree && <Chip tone="violet">Akses selamanya</Chip>}
                                </div>

                                <div className="mt-4">
                                    {!user ? (
                                        <Link href="/login">
                                            <Button className="w-full" size="lg">
                                                Masuk untuk mendaftar
                                            </Button>
                                        </Link>
                                    ) : (
                                        <Link href={`/belajar/${course.id}`}>
                                            <Button className="w-full" size="lg">
                                                {course.isFree ? 'Mulai Belajar' : 'Lanjutkan ke Pembelian'}
                                            </Button>
                                        </Link>
                                    )}
                                </div>

                                <dl className="mt-5 space-y-2.5 border-t border-dashed border-[#e6e3f1] pt-5 text-sm">
                                    <Spec label="Total materi" value={`${totalLectures} materi`} />
                                    <Spec label="Kategori" value={course.categoryName} />
                                    <Spec label="Tingkat" value={DIFFICULTY_LABELS[course.difficulty] ?? 'Pemula'} />
                                    <Spec
                                        label="Bahasa"
                                        value={LANGUAGE_LABELS[course.language] ?? 'Bahasa Indonesia'}
                                    />
                                    <Spec label="Mentor" value={course.mentorName} />
                                    <Spec label="Akses" value="Selama platform aktif" />
                                </dl>

                                <div className="mt-5 border-t border-dashed border-[#e6e3f1] pt-5">
                                    <p className="mb-2.5 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                                        Manfaat
                                    </p>
                                    <ul className="space-y-2 text-sm text-[#556475]">
                                        <li className="flex gap-2">
                                            <span className="text-emerald-500">✓</span> Sertifikat berkode unik
                                        </li>
                                        <li className="flex gap-2">
                                            <span className="text-emerald-500">✓</span> Kuis berbobot penilaian otomatis
                                        </li>
                                        <li className="flex gap-2">
                                            <span className="text-emerald-500">✓</span> Progres belajar terpantau
                                        </li>
                                    </ul>
                                </div>
                            </div>
                        </Panel>
                    </aside>
                </div>
            </div>
        </div>
    );
}

function Panel({ children, className }: { children: ReactNode; className?: string }) {
    return (
        <div
            className={cn(
                'relative min-w-0 rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm transition duration-300',
                className,
            )}
        >
            {children}
        </div>
    );
}

function Chip({ tone = 'brand', children }: { tone?: 'brand' | 'violet' | 'ok' | 'gray'; children: ReactNode }) {
    const tones = {
        brand: 'bg-[#eef2ff] text-[#2f57ef]',
        violet: 'bg-violet-50 text-violet-600',
        ok: 'bg-emerald-50 text-emerald-600',
        gray: 'bg-[#ebeffa] text-[#556475]',
    } as const;
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] leading-none font-semibold',
                tones[tone],
            )}
        >
            {children}
        </span>
    );
}

function Spec({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-center justify-between gap-3">
            <dt className="text-[#556475]">{label}</dt>
            <dd className="text-right font-semibold">{value}</dd>
        </div>
    );
}

function CurriculumRow({ index, section }: { index: number; section: Bab }) {
    const [open, setOpen] = useState(index === 1);
    const all = [...section.subsections.flatMap((s) => s.lectures), ...section.lectures];
    const total = all.reduce((a, l) => a + l.durationSec, 0);
    const subOffsets = section.subsections.map((_s, i) =>
        section.subsections.slice(0, i).reduce((a, s2) => a + s2.lectures.length, 0),
    );
    const directOffset = section.subsections.reduce((a, s) => a + s.lectures.length, 0);
    const row = (l: CourseLecture, li: number) => (
        <li key={l.id} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm sm:flex-nowrap sm:gap-3">
            <span className="w-16 shrink-0 font-mono text-[10px] text-[#556475]">
                T{String(index).padStart(2, '0')}·L{String(li + 1).padStart(2, '0')}
            </span>
            <span className="order-first w-full min-w-0 break-words font-medium sm:order-none sm:w-auto sm:flex-1">
                {l.title}
            </span>
            {l.isPreview && <Chip tone="brand">▶ PRATINJAU</Chip>}
            <Chip tone={l.lectureType === 'quiz' ? 'violet' : 'gray'}>
                {l.lectureType === 'quiz'
                    ? 'KUIS'
                    : l.lectureType === 'file'
                      ? 'PDF'
                      : l.lectureType === 'video'
                        ? 'VIDEO'
                        : 'ARTIKEL'}
            </Chip>
        </li>
    );
    return (
        <div className="overflow-hidden rounded-[12px] border border-[#e6e3f1]">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                className="flex w-full flex-wrap items-center gap-2 bg-[#ebeffa]/60 px-4 py-3.5 text-left sm:flex-nowrap sm:gap-3"
            >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#eef2ff] font-mono text-xs font-bold text-[#2f57ef]">
                    S{index}
                </span>
                <span className="min-w-0 flex-1 break-words font-bold">{section.title}</span>
                <span className="order-last w-full font-mono text-[11px] text-[#556475] sm:order-none sm:w-auto">
                    {all.length} materi{total ? ` · ${Math.round(total / 60)}m` : ''}
                </span>
                <span className={cn('text-[#2f57ef] transition', open && 'rotate-180')}>▾</span>
            </button>
            {open && (
                <div className="divide-y divide-[#e6e3f1]">
                    {section.subsections.map((sub, si) => (
                        <div key={sub.id}>
                            <p className="flex items-center gap-2 bg-[#ebeffa]/40 px-4 py-2 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                                <span aria-hidden>↳</span> {sub.title}
                            </p>
                            <ul className="divide-y divide-[#e6e3f1]">
                                {sub.lectures.map((l, li) => row(l, subOffsets[si] + li))}
                            </ul>
                        </div>
                    ))}
                    {section.lectures.length > 0 && (
                        <div>
                            {section.subsections.length > 0 && (
                                <p className="flex items-center gap-2 bg-[#ebeffa]/40 px-4 py-2 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                                    <span aria-hidden>↳</span> Materi langsung
                                </p>
                            )}
                            <ul className="divide-y divide-[#e6e3f1]">
                                {section.lectures.map((l, li) => row(l, directOffset + li))}
                            </ul>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

/** Deskripsi kursus: bungkus kata panjang, batasi tinggi, dan sediakan "baca selengkapnya". */
function ExpandableDescription({ text }: { text: string }) {
    const [expanded, setExpanded] = useState(false);
    if (!text.trim()) {
        return <p className="text-sm text-[#556475]">Belum ada deskripsi.</p>;
    }
    const long = text.length > 450 || text.split('\n').length > 6;
    return (
        <div>
            <p
                className={cn(
                    'leading-relaxed break-words whitespace-pre-line [overflow-wrap:anywhere] text-[#556475]',
                    !expanded && long && 'line-clamp-6',
                )}
            >
                {text}
            </p>
            {long && (
                <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    className="mt-2 font-mono text-[11px] font-bold tracking-[0.14em] text-[#2f57ef] uppercase transition hover:brightness-90"
                >
                    {expanded ? 'Sembunyikan' : 'Baca selengkapnya'}
                </button>
            )}
        </div>
    );
}
