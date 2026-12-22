import { Link, router } from '@inertiajs/react';
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { Input } from '../../components/ui/input';
import { Chip } from '../../components/ui/panel';
import { cn, formatRupiah } from '../../lib/utils';

/**
 * Port Catalog.tsx lama ke Inertia: props dari handler pencarian
 * (`Public/Catalog`), filter lewat `router.get` (bukan react-query).
 * Warna var(--*) lama → heks palet fondasi. Kartu kursus inline di sini
 * (CourseCardTile lama tidak diport sebagai komponen bersama).
 */

export interface CourseCard {
    id: string;
    title: string;
    slug: string;
    summary: string;
    price: number;
    currency: string;
    status: string;
    isFree: boolean;
    studentsCount: number;
    ratingAvg: number;
    ratingCount: number;
    mentorName: string;
    categoryName: string;
    categoryId: string;
    difficulty: string;
    language: string;
    featured: boolean;
    createdAt: string;
    hasThumbnail: boolean;
    thumbnailUrl?: string | null;
    highlight?: { title?: string[]; summary?: string[] } | null;
}

export interface Facets {
    categories: Array<{ id: string; count: number }>;
    free: number;
}

export interface Filters {
    q: string;
    categoryId: number | null;
    freeOnly: boolean;
    difficulty: string | null;
    language: string | null;
    sort: string;
    page: number;
    limit: number;
}

export interface CategoryItem {
    id: number;
    name: string;
    slug: string;
    description: string;
}

interface CatalogProps {
    courses: CourseCard[];
    total: number;
    page: number;
    limit: number;
    source: string;
    facets: Facets;
    filters: Filters;
    categories: CategoryItem[];
    galat: string | null;
}

const DIFFICULTY_OPTIONS = [
    { value: 'beginner', label: 'Pemula' },
    { value: 'intermediate', label: 'Menengah' },
    { value: 'advanced', label: 'Mahir' },
];
const LANGUAGE_OPTIONS = [
    { value: 'id', label: 'Bahasa Indonesia' },
    { value: 'en', label: 'English' },
];

export default function Catalog({ courses, total, page, limit, facets, filters, categories, galat }: CatalogProps) {
    const [draftQ, setDraftQ] = useState(filters.q);

    // Seperti halaman lama: input draf ikut URL saat navigasi riwayat (back/forward).
    useEffect(() => {
        setDraftQ(filters.q);
    }, [filters.q]);

    const patch = (next: Record<string, string | number | boolean | null | undefined>) => {
        const params: Record<string, string | number | boolean> = {
            ...(filters.q ? { q: filters.q } : {}),
            ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
            ...(filters.freeOnly ? { freeOnly: 'true' } : {}),
            ...(filters.difficulty ? { difficulty: filters.difficulty } : {}),
            ...(filters.language ? { language: filters.language } : {}),
            ...(filters.sort === 'popular' ? { sort: 'popular' } : {}),
            ...(filters.page > 1 ? { page: filters.page } : {}),
        };
        for (const [k, v] of Object.entries(next)) {
            if (v === null || v === undefined || v === '') delete params[k];
            else params[k] = v;
        }
        router.get('/courses', params, { preserveState: true, preserveScroll: true, replace: true });
    };

    return (
        <div className="min-h-screen">
            <section className="bg-[#192335] py-12 text-white">
                <div className="mx-auto max-w-7xl px-4 xl:px-6">
                    <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">
                        Skill bertahap, <span className="text-[#8ea4ff]">bersertifikat</span>
                    </h1>
                    <p className="mt-2 text-[#c5cede]">Cari kursus yang pas untuk kompetensi Anda.</p>
                </div>
            </section>

            <div className="mx-auto max-w-7xl px-4 py-10 xl:px-6">
                <div className="mb-8 flex flex-wrap gap-2">
                    <FilterChip
                        active={!filters.categoryId && !filters.freeOnly && !filters.difficulty && !filters.language}
                        onClick={() =>
                            patch({ categoryId: null, freeOnly: null, difficulty: null, language: null, page: null })
                        }
                    >
                        Semua
                    </FilterChip>
                    <FilterChip
                        active={filters.freeOnly}
                        onClick={() =>
                            patch({ freeOnly: filters.freeOnly ? null : 'true', categoryId: null, page: null })
                        }
                    >
                        Gratis ({facets.free})
                    </FilterChip>
                    <FilterChip
                        active={filters.sort === 'popular'}
                        onClick={() => patch({ sort: filters.sort === 'popular' ? null : 'popular', page: null })}
                    >
                        Populer
                    </FilterChip>
                    <span aria-hidden className="mx-1 w-px self-stretch bg-[#d4dced]" />
                    <form
                        className="w-full sm:ms-auto sm:w-auto sm:min-w-[260px]"
                        onSubmit={(e) => {
                            e.preventDefault();
                            patch({ q: draftQ.trim() || null, page: null });
                        }}
                    >
                        <Input
                            placeholder="Cari judul / ringkasan… (enter)"
                            value={draftQ}
                            maxLength={120}
                            onChange={(e) => setDraftQ(e.target.value)}
                            className="h-10 shadow-sm"
                            aria-label="Cari kursus"
                        />
                    </form>
                    <div className="w-full sm:w-52">
                        <FilterSelect
                            ariaLabel="Filter kategori"
                            value={filters.categoryId ? String(filters.categoryId) : ''}
                            options={categories.map((c) => ({
                                value: String(c.id),
                                label: `${c.name} (${facets.categories.find((b) => b.id === String(c.id))?.count ?? 0})`,
                            }))}
                            allLabel="Semua kategori"
                            active={Boolean(filters.categoryId)}
                            onChange={(v) => patch({ categoryId: v || null, page: null })}
                        />
                    </div>
                    <div className="w-full sm:w-52">
                        <FilterSelect
                            ariaLabel="Filter tingkat kesulitan"
                            value={filters.difficulty ?? ''}
                            options={DIFFICULTY_OPTIONS}
                            allLabel="Semua tingkat"
                            active={Boolean(filters.difficulty)}
                            onChange={(v) => patch({ difficulty: v || null, page: null })}
                        />
                    </div>
                    <div className="w-full sm:w-52">
                        <FilterSelect
                            ariaLabel="Filter bahasa"
                            value={filters.language ?? ''}
                            options={LANGUAGE_OPTIONS}
                            allLabel="Semua bahasa"
                            active={Boolean(filters.language)}
                            onChange={(v) => patch({ language: v || null, page: null })}
                        />
                    </div>
                </div>

                {galat ? (
                    <div role="alert" className="py-12 text-center">
                        <p className="text-lg font-bold">{galat}</p>
                        <p className="mt-1 text-sm text-[#556475]">Periksa koneksi lalu coba lagi.</p>
                        <button
                            type="button"
                            onClick={() => router.reload()}
                            className="mt-4 inline-flex h-10 items-center justify-center rounded-lg border border-[#d4dced] px-4 text-sm font-bold text-[#192335] transition hover:border-[#2f57ef] hover:text-[#2f57ef]"
                        >
                            Coba lagi
                        </button>
                    </div>
                ) : courses.length > 0 ? (
                    <>
                        <div className="mb-5 font-mono text-[11px] tracking-[0.14em] text-[#556475]">{total} HASIL</div>
                        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                            {courses.map((c) => (
                                <CourseCardTile key={c.id} course={c} />
                            ))}
                        </div>
                        {total > limit && (
                            <Pagination
                                page={page}
                                total={total}
                                limit={limit}
                                onChange={(p) => {
                                    patch({ page: p === 1 ? null : p });
                                    window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                            />
                        )}
                    </>
                ) : (
                    <div className="rounded-[12px] border border-dashed border-[#d4dced] px-4 py-10 text-center sm:p-14">
                        <p className="text-lg font-bold">Tidak ada hasil</p>
                        <p className="mt-1 text-sm text-[#556475]">Coba kata kunci atau filter berbeda.</p>
                    </div>
                )}
            </div>
        </div>
    );
}

function CourseCardTile({ course }: { course: CourseCard }) {
    return (
        <article className="group h-full">
            <div className="flex h-full flex-col overflow-hidden rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm transition duration-300 group-hover:-translate-y-1 hover:shadow-md">
                <Link href={`/courses/${course.slug}`} className="block">
                    {course.hasThumbnail && course.thumbnailUrl ? (
                        <img
                            src={course.thumbnailUrl}
                            alt={course.title}
                            loading="lazy"
                            decoding="async"
                            width={640}
                            height={360}
                            className="aspect-[16/9] w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                        />
                    ) : (
                        <div className="relative aspect-[16/9] w-full overflow-hidden bg-gradient-to-r from-[#2443c8] to-[#7c2e9d]">
                            <span className="absolute bottom-3 left-4 font-mono text-[11px] font-bold tracking-[0.2em] text-white/90 uppercase">
                                {course.categoryName}
                            </span>
                        </div>
                    )}
                </Link>

                <div className="flex flex-1 flex-col p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                        <Chip tone="brand">{course.categoryName}</Chip>
                        {course.isFree ? (
                            <Chip tone="ok">GRATIS</Chip>
                        ) : (
                            <Chip tone="violet">{formatRupiah(course.price)}</Chip>
                        )}
                        {course.ratingCount > 0 && (
                            <Chip tone="ok">
                                ★ {course.ratingAvg?.toFixed(1)} ({course.ratingCount})
                            </Chip>
                        )}
                    </div>

                    <Link
                        href={`/courses/${course.slug}`}
                        className="leading-snug font-bold text-[#192335] transition group-hover:text-[#2f57ef]"
                    >
                        <Highlighted text={course.title} fragment={course.highlight?.title?.[0]} />
                    </Link>

                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#556475]">
                        <Highlighted text={course.summary} fragment={course.highlight?.summary?.[0]} />
                    </p>

                    <div className="mt-3 flex items-center gap-2 text-[12px] font-semibold text-[#556475]">
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-[#ebeffa] font-mono text-[10px] text-[#192335]">
                            {course.mentorName.slice(0, 1).toUpperCase()}
                        </span>
                        Oleh <span className="text-[#192335]">{course.mentorName}</span>
                    </div>

                    <div className="mt-auto pt-4">
                        <div className="mb-3 flex items-center gap-3 border-t border-[#e6e3f1] pt-3 font-mono text-[11px] font-semibold text-[#556475]">
                            <span>{course.studentsCount} Siswa</span>
                            <span aria-hidden className="h-1 w-1 rounded-full bg-[#d4dced]" />
                            <span>
                                {new Date(course.createdAt).toLocaleDateString('id-ID', {
                                    month: 'short',
                                    year: 'numeric',
                                })}
                            </span>
                        </div>
                        <Link
                            href={`/courses/${course.slug}`}
                            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#d4dced] text-sm font-bold text-[#192335] transition hover:border-[#2f57ef] hover:text-[#2f57ef]"
                        >
                            Pelajari!
                            <span aria-hidden>→</span>
                        </Link>
                    </div>
                </div>
            </div>
        </article>
    );
}

// Teks hasil pencarian: hanya teks dan marker ES, tidak pernah HTML.
function Highlighted({ text, fragment }: { text: string; fragment?: string }) {
    if (!fragment) return text;
    return fragment.split(/(\uE000[^\uE001]*\uE001)/g).map((part, i) =>
        part.startsWith('\uE000') && part.endsWith('\uE001') ? (
            <mark key={i} className="rounded bg-amber-100 text-slate-950">
                {part.slice(1, -1)}
            </mark>
        ) : (
            part
        ),
    );
}

function pageList(current: number, total: number): Array<number | '…'> {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const uniq = new Set<number>([1, 2, current - 1, current, current + 1, total - 1, total]);
    const nums = [...uniq].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
    const out: Array<number | '…'> = [];
    let prev = 0;
    for (const n of nums) {
        if (n - prev > 1) out.push('…');
        out.push(n);
        prev = n;
    }
    return out;
}

function Pagination({
    page,
    total,
    limit,
    onChange,
}: {
    page: number;
    total: number;
    limit: number;
    onChange: (p: number) => void;
}) {
    const pages = Math.max(1, Math.ceil(total / limit));
    const btn = cn(
        'grid h-11 min-w-11 place-items-center rounded-lg border px-3 text-sm font-semibold transition',
        'focus-visible:ring-2 focus-visible:ring-[#2f57ef]/50 focus-visible:outline-none',
        'disabled:cursor-not-allowed disabled:opacity-40',
    );
    return (
        <nav className="mt-10 flex flex-wrap items-center justify-center gap-2" aria-label="Navigasi halaman">
            <button
                type="button"
                className={btn}
                onClick={() => onChange(page - 1)}
                disabled={page <= 1}
                aria-label="Halaman sebelumnya"
            >
                <span className="flex items-center gap-1">
                    <ChevronLeft className="h-4 w-4" /> Sebelumnya
                </span>
            </button>
            {pageList(page, pages).map((p, i) =>
                p === '…' ? (
                    <span
                        key={`dots-${i}`}
                        aria-hidden
                        className="grid h-11 min-w-6 place-items-center text-sm text-[#556475]"
                    >
                        …
                    </span>
                ) : (
                    <button
                        key={p}
                        type="button"
                        onClick={() => onChange(p)}
                        aria-current={p === page ? 'page' : undefined}
                        aria-label={`Halaman ${p}`}
                        className={cn(
                            btn,
                            p === page
                                ? 'border-transparent bg-gradient-to-r from-[#2443c8] to-[#7c2e9d] text-white'
                                : 'border-[#d4dced] hover:bg-[#ebeffa]',
                        )}
                    >
                        {p}
                    </button>
                ),
            )}
            <button
                type="button"
                className={btn}
                onClick={() => onChange(page + 1)}
                disabled={page >= pages}
                aria-label="Halaman berikutnya"
            >
                <span className="flex items-center gap-1">
                    Berikutnya <ChevronRight className="h-4 w-4" />
                </span>
            </button>
        </nav>
    );
}

function FilterChip({ active, onClick, children }: { active?: boolean; onClick: () => void; children: ReactNode }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                'rounded-full border px-4 py-2 text-sm font-semibold transition focus-visible:ring-2 focus-visible:ring-[#2f57ef]/50 focus-visible:outline-none',
                active
                    ? 'border-transparent bg-gradient-to-r from-[#2443c8] to-[#7c2e9d] text-white shadow-md'
                    : 'border-[#d4dced] bg-white text-[#192335] hover:border-[#2f57ef] hover:text-[#2f57ef]',
            )}
        >
            {children}
        </button>
    );
}

function FilterSelect({
    ariaLabel,
    value,
    options,
    allLabel,
    active,
    onChange,
}: {
    ariaLabel: string;
    value: string;
    options: Array<{ value: string; label: string }>;
    allLabel: string;
    active?: boolean;
    onChange: (value: string) => void;
}) {
    return (
        <div
            className={cn(
                'relative flex h-11 w-full min-w-0 items-center rounded-full border transition focus-within:ring-2 focus-within:ring-[#2f57ef]/40 sm:h-10',
                active
                    ? 'border-transparent bg-gradient-to-r from-[#2443c8] to-[#7c2e9d] text-white shadow-md'
                    : 'border-[#d4dced] bg-white text-[#192335] hover:border-[#2f57ef] hover:text-[#2f57ef]',
            )}
        >
            <select
                aria-label={ariaLabel}
                className="h-full w-full min-w-0 cursor-pointer appearance-none bg-transparent pr-16 pl-4 text-base font-semibold outline-none sm:text-sm"
                value={value}
                onChange={(e) => onChange(e.target.value)}
            >
                <option value="" className="bg-white text-[#192335]">
                    {allLabel}
                </option>
                {options.map((o) => (
                    <option key={o.value} value={o.value} className="bg-white text-[#192335]">
                        {o.label}
                    </option>
                ))}
            </select>
            <ChevronDown
                aria-hidden
                className="pointer-events-none absolute top-1/2 right-12 h-4 w-4 -translate-y-1/2 opacity-70"
            />
            {active && (
                <button
                    type="button"
                    aria-label={`Hapus ${ariaLabel}`}
                    onClick={() => onChange('')}
                    className="absolute top-1/2 right-2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-white text-[#2443c8] shadow-sm transition hover:bg-white/85 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
                >
                    <X aria-hidden className="h-3.5 w-3.5" />
                </button>
            )}
        </div>
    );
}
