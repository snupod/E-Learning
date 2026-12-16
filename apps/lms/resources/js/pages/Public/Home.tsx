import { Link, router, usePage } from '@inertiajs/react';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Search, Sparkles, Users } from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';

import { cn, formatRupiah } from '../../lib/utils';
import { Input } from '../../components/ui/input';
import type { PageProps } from '../../types';
import type { CategoryItem, CourseCard } from './Catalog';

/**
 * Beranda aplikasi (`Public/Home`) — identitas visual berbeda dari
 * `/courses`: hero dua kolom + tile statistik, Unggulan carousel
 * horizontal, Terbaru baris daftar kompak, kategori tile warna.
 * Palet tetap fondasi (#2f57ef / #192335). Tamu dapat CTA register.
 */

interface ArtikelKartu {
    id: number;
    title: string;
    slug: string;
    excerpt: string;
    coverUrl: string | null;
}

interface HomeProps {
    featured: CourseCard[];
    terbaru: CourseCard[];
    categories: CategoryItem[];
    articles: ArtikelKartu[];
    stats: { courses: number; categories: number };
}

/** Palet tile kategori (berputar per index) — aksen beranda, bukan halaman daftar. */
const TILE_WARNA = [
    'from-[#2f57ef] to-[#7c2e9d]',
    'from-[#7c2e9d] to-[#c026d3]',
    'from-[#0ea5e9] to-[#2f57ef]',
    'from-[#f59e0b] to-[#ef4444]',
    'from-[#10b981] to-[#0ea5e9]',
    'from-[#6366f1] to-[#ec4899]',
];

export default function Home({ featured, terbaru, categories, articles, stats }: HomeProps) {
    const user = usePage<PageProps>().props.auth.user;
    const [draftQ, setDraftQ] = useState('');
    const karusel = useRef<HTMLDivElement>(null);

    const cari = (e: FormEvent) => {
        e.preventDefault();
        const q = draftQ.trim();
        router.get('/courses', q ? { q } : {});
    };

    const geser = (arah: number) => {
        karusel.current?.scrollBy({ left: arah * 320, behavior: 'smooth' });
    };

    return (
        <div className="min-h-screen">
            {/* ── Hero dua kolom: kiri ajakan+pencarian, kanan tile statistik ── */}
            <section className="bg-gradient-to-br from-[#141c2e] via-[#192335] to-[#2b1a4a] py-16 text-white">
                <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 xl:px-6 lg:grid-cols-[1.2fr_1fr]">
                    <div>
                        <span className="inline-flex items-center gap-2 rounded-full border border-[#8ea4ff]/30 bg-[#8ea4ff]/10 px-3 py-1 text-xs font-bold tracking-wide text-[#8ea4ff] uppercase">
                            <Sparkles className="h-3.5 w-3.5" aria-hidden />
                            Arjuna Insight
                        </span>
                        <h1 className="mt-4 text-4xl leading-tight font-extrabold tracking-tight md:text-5xl">
                            Belajar skill baru,
                            <br />
                            <span className="bg-gradient-to-r from-[#8ea4ff] to-[#e879f9] bg-clip-text text-transparent">
                                mulai hari ini
                            </span>
                        </h1>
                        <p className="mt-3 max-w-lg text-[#c5cede]">
                            Kursus terstruktur, praktik langsung, dan sertifikat di akhir — semuanya dari mentor
                            terverifikasi.
                        </p>
                        <form className="mt-6 flex max-w-xl gap-2" onSubmit={cari} role="search">
                            <Input
                                placeholder="Ketik topik yang ingin kamu kuasai…"
                                value={draftQ}
                                maxLength={120}
                                onChange={(e) => setDraftQ(e.target.value)}
                                className="h-12 flex-1 border-transparent bg-white/95 text-[#192335]"
                                aria-label="Cari kursus"
                            />
                            <button
                                type="submit"
                                className="inline-flex h-12 shrink-0 items-center gap-2 rounded-lg bg-[#2f57ef] px-6 font-bold text-white shadow-lg transition hover:bg-[#2443c8]"
                            >
                                <Search className="h-4 w-4" aria-hidden />
                                Cari
                            </button>
                        </form>
                        {!user && (
                            <div className="mt-5 flex items-center gap-4 text-sm">
                                <Link
                                    href="/register"
                                    className="font-bold text-white underline decoration-[#8ea4ff] decoration-2 underline-offset-4 hover:text-[#8ea4ff]"
                                >
                                    Daftar gratis
                                </Link>
                                <span className="text-[#556475]">·</span>
                                <span className="text-[#c5cede]">Langsung bisa belajar kursus gratis</span>
                            </div>
                        )}
                    </div>

                    {/* Tile statistik ala dashboard */}
                    <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                        <TileStat
                            ikon={<BookOpen className="h-5 w-5" aria-hidden />}
                            nilai={stats.courses}
                            label="Kursus terbit"
                        />
                        <TileStat
                            ikon={<Users className="h-5 w-5" aria-hidden />}
                            nilai={stats.categories}
                            label="Kategori"
                        />
                        <TileStat
                            ikon={<Sparkles className="h-5 w-5" aria-hidden />}
                            nilai={categories.filter((k) => k.name).length > 0 ? '✔' : '0'}
                            label="Mentor aktif"
                        />
                    </div>
                </div>
            </section>

            <div className="mx-auto max-w-7xl px-4 py-14 xl:px-6">
                {/* ── Unggulan: carousel horizontal ── */}
                <section>
                    <div className="flex items-end justify-between gap-4">
                        <div>
                            <h2 className="text-2xl font-extrabold tracking-tight text-[#192335]">Kursus Unggulan</h2>
                            <p className="mt-1 text-sm text-[#556475]">
                                Kurasi terbaik — geser untuk melihat lebih banyak.
                            </p>
                        </div>
                        {featured.length > 0 && (
                            <div className="hidden gap-2 sm:flex">
                                <button
                                    type="button"
                                    onClick={() => geser(-1)}
                                    aria-label="Geser ke kiri"
                                    className="grid h-10 w-10 place-items-center rounded-full border border-[#e6e3f1] bg-white text-[#192335] transition hover:border-[#2f57ef] hover:text-[#2f57ef]"
                                >
                                    <ChevronLeft className="h-5 w-5" aria-hidden />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => geser(1)}
                                    aria-label="Geser ke kanan"
                                    className="grid h-10 w-10 place-items-center rounded-full border border-[#e6e3f1] bg-white text-[#192335] transition hover:border-[#2f57ef] hover:text-[#2f57ef]"
                                >
                                    <ChevronRight className="h-5 w-5" aria-hidden />
                                </button>
                            </div>
                        )}
                    </div>
                    <div
                        ref={karusel}
                        className="mt-6 flex snap-x gap-5 overflow-x-auto pb-4 [-ms-overflow-style:none] [scrollbar-width:thin]"
                    >
                        {featured.length > 0 ? (
                            featured.map((c) => (
                                <div key={c.id} className="w-[300px] shrink-0 snap-start sm:w-[320px]">
                                    <KartuUnggulan course={c} />
                                </div>
                            ))
                        ) : (
                            <Kosong pesan="Belum ada kursus unggulan — cek lagi setelah mentor menerbitkan kursusnya." />
                        )}
                    </div>
                </section>

                {/* ── Kategori: tile warna ── */}
                <section className="mt-16">
                    <h2 className="text-2xl font-extrabold tracking-tight text-[#192335]">Jelajahi per Kategori</h2>
                    <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                        {categories.map((k, i) => (
                            <Link
                                key={k.id}
                                href={`/courses?categoryId=${k.id}`}
                                className="group"
                                title={k.description || k.name}
                            >
                                <div
                                    className={cn(
                                        'grid aspect-square w-full place-items-center rounded-2xl bg-gradient-to-br text-white shadow-sm transition group-hover:-translate-y-1 group-hover:shadow-lg',
                                        TILE_WARNA[i % TILE_WARNA.length],
                                    )}
                                >
                                    <span className="px-2 text-center text-lg leading-tight font-extrabold">
                                        {k.name}
                                    </span>
                                </div>
                                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#556475]">
                                    {k.description || 'Semua kursus kategori ini.'}
                                </p>
                            </Link>
                        ))}
                    </div>
                </section>

                {/* ── Terbaru: baris daftar kompak (bukan grid kartu) ── */}
                <section className="mt-16">
                    <div className="flex items-end justify-between gap-4">
                        <div>
                            <h2 className="text-2xl font-extrabold tracking-tight text-[#192335]">Baru Terbit</h2>
                            <p className="mt-1 text-sm text-[#556475]">Mulai belajar lebih dulu dari yang lain.</p>
                        </div>
                        <Link
                            href="/courses"
                            className="hidden items-center gap-1 text-sm font-bold text-[#2f57ef] hover:underline sm:inline-flex"
                        >
                            Lihat semua
                            <ArrowRight className="h-4 w-4" aria-hidden />
                        </Link>
                    </div>
                    <div className="mt-6 divide-y divide-[#e6e3f1] rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
                        {terbaru.length > 0 ? (
                            terbaru.map((c) => <BarisKursus key={c.id} course={c} />)
                        ) : (
                            <KosongDalam pesan="Belum ada kursus terbaru." />
                        )}
                    </div>
                </section>

                {/* ── Artikel: strip horizontal ── */}
                {articles.length > 0 && (
                    <section className="mt-16">
                        <h2 className="text-2xl font-extrabold tracking-tight text-[#192335]">Dari Blog</h2>
                        <div className="mt-6 grid gap-5 md:grid-cols-3">
                            {articles.map((a) => (
                                <Link
                                    key={a.id}
                                    href={`/artikel/${a.slug}`}
                                    className="group flex flex-col rounded-[12px] border border-[#e6e3f1] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                                >
                                    <h3 className="leading-snug font-bold text-[#192335] transition group-hover:text-[#2f57ef]">
                                        {a.title}
                                    </h3>
                                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#556475]">
                                        {a.excerpt}
                                    </p>
                                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-[#2f57ef]">
                                        Baca
                                        <ArrowRight className="h-4 w-4" aria-hidden />
                                    </span>
                                </Link>
                            ))}
                        </div>
                    </section>
                )}
            </div>

            {!user && (
                <section className="bg-gradient-to-r from-[#2443c8] to-[#7c2e9d] py-14 text-white">
                    <div className="mx-auto max-w-7xl px-4 text-center xl:px-6">
                        <h2 className="text-2xl font-extrabold tracking-tight md:text-3xl">Siap mulai belajar?</h2>
                        <p className="mt-2 text-white/85">
                            Daftar gratis, pilih kursus, dan ikuti belajarnya tahap demi tahap.
                        </p>
                        <Link
                            href="/register"
                            className="mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-white px-8 font-bold text-[#2443c8] shadow-md transition hover:bg-[#ebeffa]"
                        >
                            Mulai Belajar
                            <span aria-hidden>→</span>
                        </Link>
                    </div>
                </section>
            )}
        </div>
    );
}

function TileStat({ ikon, nilai, label }: { ikon: ReactNode; nilai: number | string; label: string }) {
    return (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
            <div className="flex items-center gap-3 text-[#8ea4ff]">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#8ea4ff]/15">{ikon}</span>
                <span className="text-sm font-semibold">{label}</span>
            </div>
            <p className="mt-3 text-3xl font-extrabold tracking-tight">{nilai}</p>
        </div>
    );
}

/** Kartu unggulan carousel: latar terang, aksen strip kiri, ringkas. */
function KartuUnggulan({ course }: { course: CourseCard }) {
    return (
        <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#e6e3f1] bg-white shadow-sm transition hover:shadow-lg">
            <Link href={`/courses/${course.slug}`} className="block">
                {course.hasThumbnail && course.thumbnailUrl ? (
                    <img
                        src={course.thumbnailUrl}
                        alt={course.title}
                        loading="lazy"
                        decoding="async"
                        width={640}
                        height={360}
                        className="aspect-video w-full object-cover"
                    />
                ) : (
                    <div className="relative flex aspect-video items-end bg-gradient-to-br from-[#2f57ef] to-[#7c2e9d] p-4">
                        <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold tracking-wider text-white uppercase backdrop-blur">
                            {course.categoryName}
                        </span>
                    </div>
                )}
            </Link>
            <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center gap-2 text-[11px] font-bold">
                    <span className="rounded-full bg-[#eef2ff] px-2.5 py-1 text-[#2f57ef]">{course.categoryName}</span>
                    <span className={course.isFree ? 'text-emerald-600' : 'text-violet-600'}>
                        {course.isFree ? 'GRATIS' : formatRupiah(course.price)}
                    </span>
                </div>
                <Link
                    href={`/courses/${course.slug}`}
                    className="mt-2 line-clamp-2 leading-snug font-bold text-[#192335] transition group-hover:text-[#2f57ef]"
                >
                    {course.title}
                </Link>
                <p className="mt-2 line-clamp-2 text-sm text-[#556475]">{course.summary}</p>
                <div className="mt-auto flex items-center justify-between border-t border-[#e6e3f1] pt-3 text-xs font-semibold text-[#556475]">
                    <span>
                        ★ {course.ratingAvg?.toFixed(1)} · {course.studentsCount} siswa
                    </span>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#eef2ff] text-[#2f57ef] transition group-hover:bg-[#2f57ef] group-hover:text-white">
                        <ArrowRight className="h-4 w-4" aria-hidden />
                    </span>
                </div>
            </div>
        </article>
    );
}

/** Baris terbaru: horizontal ringkas — berbeda dari kartu katalog. */
function BarisKursus({ course }: { course: CourseCard }) {
    return (
        <Link
            href={`/courses/${course.slug}`}
            className="group flex items-center gap-4 p-4 transition hover:bg-[#f8f9fe]"
        >
            {course.hasThumbnail && course.thumbnailUrl ? (
                <img
                    src={course.thumbnailUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    width={112}
                    height={64}
                    className="h-16 w-28 shrink-0 rounded-lg object-cover"
                />
            ) : (
                <span className="grid h-16 w-28 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#2f57ef] to-[#7c2e9d] font-mono text-[10px] font-bold text-white/90 uppercase">
                    {course.categoryName}
                </span>
            )}
            <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-[#192335] transition group-hover:text-[#2f57ef]">
                    {course.title}
                </p>
                <p className="mt-0.5 truncate text-sm text-[#556475]">
                    {course.categoryName} · oleh {course.mentorName}
                </p>
            </div>
            <div className="shrink-0 text-right">
                <p className={cn('text-sm font-extrabold', course.isFree ? 'text-emerald-600' : 'text-[#192335]')}>
                    {course.isFree ? 'GRATIS' : formatRupiah(course.price)}
                </p>
                <p className="text-[11px] text-[#556475]">{course.studentsCount} siswa</p>
            </div>
            <ArrowRight
                className="h-4 w-4 shrink-0 text-[#d4dced] transition group-hover:translate-x-0.5 group-hover:text-[#2f57ef]"
                aria-hidden
            />
        </Link>
    );
}

function Kosong({ pesan }: { pesan: string }) {
    return (
        <div className="w-full rounded-[12px] border border-dashed border-[#d4dced] px-4 py-10 text-center">
            <p className="font-bold text-[#192335]">{pesan}</p>
        </div>
    );
}

function KosongDalam({ pesan }: { pesan: string }) {
    return <p className="px-4 py-10 text-center text-sm text-[#556475]">{pesan}</p>;
}
