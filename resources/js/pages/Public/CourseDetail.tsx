import { Link, router, usePage } from '@inertiajs/react';
import DOMPurify from 'dompurify';
import { useEffect, useRef, useState } from 'react';

import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Chip, Panel } from '../../components/ui/panel';
import { Textarea } from '../../components/ui/textarea';
import { toast } from '../../lib/toast';
import { cn, formatRupiah } from '../../lib/utils';
import type { PageProps } from '../../types';

/**
 * Port CourseDetail.tsx lama (bagian publik) ke props Inertia.
 * Enroll/beli memakai API yang sudah ada (belajar/pembayaran), ulasan lewat
 * `POST /api/reviews`, dan pratinjau materi lewat rute pratinjau katalog.
 * `ulasan` dipasok handler katalog lewat kontrak kernel penyedia ulasan sosial.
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
    thumbnailUrl: string | null;
    promoVideoKey: string;
    promoVideoUrl: string | null;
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

/** Baris enrollment dari `GET /api/enrollments/{course}` (belajar). */
interface EnrollmentDetail {
    id: number;
    course_id: number;
    progress_percent: number;
}

/** Satu baris `POST /api/payments/sync-course` (pembayaran). */
interface Pembayaran {
    id: number;
    order_id: string;
    status: string;
}

/** Balasan `POST /api/payments/create` (pembayaran). */
interface HasilCheckout {
    settled: boolean;
    order_id: string;
    token: string | null;
    redirect_url: string | null;
    mock: boolean;
    gross_amount: number;
    discount_amount: number;
}

/** Balasan `GET /api/courses/{slug}/lectures/{lecture}/preview` (katalog). */
interface PratinjauMateri {
    id: number;
    title: string;
    lecture_type: string;
    video_key: string | null;
    video_url: string | null;
    body: string | null;
    material_key: string | null;
    material_url: string | null;
    material_name: string | null;
    material_downloadable: boolean | null;
}

const DIFFICULTY_LABELS: Record<string, string> = { beginner: 'Pemula', intermediate: 'Menengah', advanced: 'Mahir' };
const LANGUAGE_LABELS: Record<string, string> = { id: 'Bahasa Indonesia', en: 'English' };

/** Kelas isi artikel pratinjau (HTML dari server disanitasi DOMPurify). */
const KELAS_ARTIKEL =
    'text-sm leading-relaxed text-[#33415c] [&_a]:text-[#2f57ef] [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-[#d4dced] [&_blockquote]:pl-3 [&_h1]:mb-2 [&_h1]:text-xl [&_h1]:font-extrabold [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mb-1 [&_h3]:font-bold [&_img]:max-w-full [&_li]:ml-5 [&_li]:list-disc [&_ol_li]:list-decimal [&_p]:mb-2 [&_pre]:overflow-x-auto';

/** Permintaan JSON ke API sesi (cookie login dibawa; grup api tanpa CSRF). */
async function mintaJson<T>(url: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, {
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        ...init,
    });
    const data: unknown = await res.json().catch(() => null);
    if (!res.ok) {
        const pesan = (data as { message?: string } | null)?.message;
        throw new Error(pesan ?? `Permintaan gagal (${res.status})`);
    }
    return data as T;
}

function pesanGalat(e: unknown): string {
    return e instanceof Error ? e.message : String(e);
}

export default function CourseDetail({ course, curriculum, ulasan }: CourseDetailProps) {
    const { props, url } = usePage<PageProps>();
    const user = props.auth.user;
    const userId = user?.id ?? null;

    const [terdaftar, setTerdaftar] = useState<EnrollmentDetail | null>(null);
    const [memuatTerdaftar, setMemuatTerdaftar] = useState(userId !== null);
    const [kupon, setKupon] = useState('');
    const [mendaftar, setMendaftar] = useState(false);
    const [membeli, setMembeli] = useState(false);
    const [galatAksi, setGalatAksi] = useState('');
    const [pesananMock, setPesananMock] = useState<{ orderId: string; gross: number; discount: number } | null>(null);
    const [menungguPembayaran, setMenungguPembayaran] = useState(false);
    const [pratinjau, setPratinjau] = useState<{ id: number; title: string } | null>(null);

    // Status peserta untuk CTA dan form ulasan (API belajar yang sudah ada).
    useEffect(() => {
        if (userId === null) {
            setTerdaftar(null);
            setMemuatTerdaftar(false);
            return;
        }
        let batal = false;
        setMemuatTerdaftar(true);
        mintaJson<EnrollmentDetail>(`/api/enrollments/${course.id}`)
            .then((hasil) => {
                if (!batal) setTerdaftar(hasil);
            })
            .catch(() => {
                // Belum terdaftar (403) atau gagal lain: tampilkan CTA daftar/beli.
                if (!batal) setTerdaftar(null);
            })
            .finally(() => {
                if (!batal) setMemuatTerdaftar(false);
            });
        return () => {
            batal = true;
        };
    }, [userId, course.id]);

    // Port pemantauan pesanan pending lama: pesanan kursus ini disinkronkan ke
    // gateway tiap 5 detik selama masih pending; begitu settlement, status
    // peserta dimuat ulang sehingga tombol berubah jadi "Mulai Belajar".
    useEffect(() => {
        if (userId === null || memuatTerdaftar || terdaftar !== null || course.isFree) {
            setMenungguPembayaran(false);
            return;
        }
        let batal = false;
        let timer: number | undefined;
        const cek = async () => {
            try {
                const rows = await mintaJson<Pembayaran[]>('/api/payments/sync-course', {
                    method: 'POST',
                    body: JSON.stringify({ course_id: course.id }),
                });
                if (batal) return;
                if (rows.some((p) => p.status === 'settlement')) {
                    const hasil = await mintaJson<EnrollmentDetail>(`/api/enrollments/${course.id}`);
                    if (!batal) setTerdaftar(hasil);
                    return;
                }
                const pending = rows.some((p) => p.status === 'pending');
                setMenungguPembayaran(pending);
                if (pending) timer = window.setTimeout(cek, 5000);
            } catch {
                // Gagal sinkron: biarkan tombol beli tampil, pengguna bisa mencoba lagi.
            }
        };
        void cek();
        return () => {
            batal = true;
            if (timer) window.clearTimeout(timer);
        };
    }, [userId, memuatTerdaftar, terdaftar, course.id, course.isFree]);

    const daftarKursus = async () => {
        setMendaftar(true);
        setGalatAksi('');
        try {
            await mintaJson('/api/enrollments', {
                method: 'POST',
                body: JSON.stringify({ course_id: course.id }),
            });
            router.visit(`/belajar/${course.id}`);
        } catch (e) {
            const pesan = pesanGalat(e);
            setGalatAksi(pesan);
            toast.error(pesan);
        } finally {
            setMendaftar(false);
        }
    };

    const beliKursus = async () => {
        setMembeli(true);
        setGalatAksi('');
        try {
            const hasil = await mintaJson<HasilCheckout>('/api/payments/create', {
                method: 'POST',
                body: JSON.stringify({
                    course_id: course.id,
                    ...(kupon.trim() ? { coupon_code: kupon.trim() } : {}),
                }),
            });
            if (hasil.settled) {
                router.visit(`/belajar/${course.id}`);
                return;
            }
            if (hasil.redirect_url) {
                window.location.href = hasil.redirect_url;
                return;
            }
            // Mode mock/lokalan: gateway belum dikonfigurasi, tidak ada token/redirect.
            setPesananMock({ orderId: hasil.order_id, gross: hasil.gross_amount, discount: hasil.discount_amount });
            const potongan = hasil.discount_amount ? ` (potongan ${formatRupiah(hasil.discount_amount)})` : '';
            toast.info(
                hasil.mock
                    ? `Metode lokalan aktif (gateway belum dikonfigurasi). Order: ${hasil.order_id} · Nilai ${formatRupiah(hasil.gross_amount)}${potongan}`
                    : `Pesanan ${hasil.order_id} dibuat · Nilai ${formatRupiah(hasil.gross_amount)}${potongan}`,
            );
        } catch (e) {
            const pesan = pesanGalat(e);
            setGalatAksi(pesan);
            toast.error(pesan);
        } finally {
            setMembeli(false);
        }
    };

    const countAll = (s: Bab) => s.lectures.length + s.subsections.reduce((a, sub) => a + sub.lectures.length, 0);
    const sumDur = (s: Bab) =>
        s.lectures.reduce((a, l) => a + l.durationSec, 0) +
        s.subsections.reduce((a, sub) => a + sub.lectures.reduce((x, l) => x + l.durationSec, 0), 0);
    const totalLectures = curriculum.reduce((acc, s) => acc + countAll(s), 0);
    const totalDuration = curriculum.reduce((acc, s) => acc + sumDur(s), 0);
    const minutes = Math.ceil(totalDuration / 60);

    const bisaUlas = Boolean(user) && terdaftar !== null;
    const catatanUlasan = memuatTerdaftar
        ? 'MEMUAT STATUS PESERTA…'
        : terdaftar
          ? null
          : user
            ? 'ULASAN KHUSUS PESERTA YANG SUDAH MENDAFTAR'
            : 'MASUK DAN DAFTAR UNTUK MENULIS ULASAN';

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
                                    <CurriculumRow
                                        key={section.id}
                                        index={si + 1}
                                        section={section}
                                        courseId={course.id}
                                        terdaftar={terdaftar !== null}
                                        onPreview={(l) => setPratinjau({ id: l.id, title: l.title })}
                                    />
                                ))}
                                {totalLectures === 0 && <p className="text-sm text-[#556475]">Materi menyusul.</p>}
                            </div>
                        </Panel>

                        <Panel className="p-6">
                            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                <h2 className="text-xl font-extrabold">Ulasan &amp; Rating</h2>
                                {ulasan.length > 0 && (
                                    <span className="flex items-center gap-2 text-sm">
                                        <Stars value={rataUlasan(ulasan)} size="lg" />
                                        <b>{rataUlasan(ulasan).toFixed(1)}</b>
                                        <span className="text-[#556475]">· {ulasan.length} ulasan</span>
                                    </span>
                                )}
                            </div>
                            {bisaUlas ? (
                                <ReviewForm courseId={course.id} />
                            ) : (
                                catatanUlasan && (
                                    <p className="mb-4 font-mono text-[11px] tracking-widest text-[#556475]">
                                        {catatanUlasan}
                                    </p>
                                )
                            )}
                            {ulasan.length === 0 ? (
                                <p className="text-sm text-[#556475]">Belum ada ulasan untuk kursus ini.</p>
                            ) : (
                                <ul className="space-y-4">
                                    {ulasan.map((u, i) => (
                                        <li key={i} className="rounded-lg border border-[#e6e3f1] p-4">
                                            <div className="flex items-center gap-2.5">
                                                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#eef2ff] font-mono text-xs font-bold text-[#2f57ef]">
                                                    {u.authorName.slice(0, 1).toUpperCase()}
                                                </span>
                                                <p className="min-w-0 flex-1 truncate text-sm font-bold">
                                                    {u.authorName}
                                                </p>
                                                <Stars value={u.rating} />
                                            </div>
                                            {u.review && (
                                                <p className="mt-2 text-sm leading-relaxed text-[#556475]">
                                                    {u.review}
                                                </p>
                                            )}
                                            {u.mentorReply && (
                                                <div className="mt-3 rounded-lg border border-[#e6e3f1] bg-[#ebeffa]/60 px-3 py-2">
                                                    <p className="font-mono text-[10px] font-bold tracking-wider text-[#2f57ef] uppercase">
                                                        Balasan Instructor
                                                    </p>
                                                    <p className="mt-1 text-sm leading-relaxed text-[#556475]">
                                                        {u.mentorReply}
                                                    </p>
                                                </div>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>
                    </div>

                    <aside className="h-fit lg:sticky lg:top-24">
                        <Panel className="overflow-hidden">
                            <CourseMedia
                                key={course.id}
                                title={course.title}
                                videoUrl={course.promoVideoUrl ?? undefined}
                                thumbnailUrl={course.thumbnailUrl ?? undefined}
                            />
                            <div className="p-5">
                                <div className="flex items-baseline gap-3">
                                    <span className="text-[28px] font-extrabold tracking-tight">
                                        {course.isFree ? 'Gratis' : formatRupiah(course.price)}
                                    </span>
                                    {!course.isFree && <Chip tone="violet">Akses selamanya</Chip>}
                                </div>

                                {user && terdaftar && (
                                    <div className="mt-4 rounded-lg bg-[#eef2ff] p-3.5">
                                        <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#2f57ef] uppercase">
                                            Progres belajarmu
                                        </p>
                                        <div className="mt-2">
                                            <Ekg percent={terdaftar.progress_percent} showBeat={false} />
                                        </div>
                                    </div>
                                )}

                                <div className="mt-4">
                                    {!user ? (
                                        <Link href={`/login?next=${encodeURIComponent(url.split('?')[0])}`}>
                                            <Button className="w-full" size="lg">
                                                Masuk untuk mendaftar
                                            </Button>
                                        </Link>
                                    ) : memuatTerdaftar ? (
                                        <Button className="w-full" size="lg" disabled>
                                            Memuat…
                                        </Button>
                                    ) : terdaftar ? (
                                        <Link href={`/belajar/${course.id}`}>
                                            <Button className="w-full" size="lg">
                                                {terdaftar.progress_percent > 0 ? 'Lanjutkan Belajar' : 'Mulai Belajar'}
                                            </Button>
                                        </Link>
                                    ) : course.isFree ? (
                                        <>
                                            <Button
                                                className="w-full"
                                                size="lg"
                                                onClick={() => void daftarKursus()}
                                                disabled={mendaftar}
                                            >
                                                {mendaftar ? 'Mendaftar…' : 'Daftar Sekarang'}
                                            </Button>
                                            {galatAksi && (
                                                <p role="alert" className="mt-2 text-sm font-semibold text-[#b00020]">
                                                    {galatAksi}
                                                </p>
                                            )}
                                        </>
                                    ) : menungguPembayaran ? (
                                        <div className="rounded-lg border border-amber-300/40 bg-amber-100/20 px-3 py-2.5 text-xs font-semibold text-amber-600">
                                            Pembayaran tercatat — menunggu konfirmasi. Halaman ini diperbarui otomatis.
                                        </div>
                                    ) : (
                                        <>
                                            <Input
                                                placeholder="Punya kode kupon? (opsional)"
                                                value={kupon}
                                                onChange={(e) => setKupon(e.target.value.toUpperCase())}
                                                className="mb-2"
                                                aria-label="Kode kupon"
                                            />
                                            <Button
                                                className="w-full"
                                                size="lg"
                                                onClick={() => void beliKursus()}
                                                disabled={membeli}
                                            >
                                                {membeli ? 'Menyiapkan…' : 'Beli Sekarang'}
                                            </Button>
                                            {galatAksi && (
                                                <p role="alert" className="mt-2 text-sm font-semibold text-[#b00020]">
                                                    {galatAksi}
                                                </p>
                                            )}
                                            {pesananMock && (
                                                <div className="mt-3 rounded-lg border border-amber-300/40 bg-amber-100/20 px-3 py-2.5 text-xs font-semibold text-amber-600">
                                                    Pembayaran tercatat — menunggu konfirmasi. Order:{' '}
                                                    {pesananMock.orderId} · Nilai {formatRupiah(pesananMock.gross)}
                                                    {pesananMock.discount
                                                        ? ` (potongan ${formatRupiah(pesananMock.discount)})`
                                                        : ''}
                                                </div>
                                            )}
                                        </>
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

            {pratinjau && <PreviewModal slug={course.slug} pratinjau={pratinjau} onClose={() => setPratinjau(null)} />}
        </div>
    );
}

function rataUlasan(items: UlasanKursus[]): number {
    if (items.length === 0) return 0;
    return items.reduce((a, r) => a + r.rating, 0) / items.length;
}

/** Bintang rating ala CourseDetail lama (`★★★★☆`, bintang kosong abu). */
function Stars({ value, size = 'sm' }: { value: number; size?: 'sm' | 'lg' }) {
    const filled = Math.round(value);
    return (
        <span
            className={cn('tracking-[0.2em] text-amber-500', size === 'lg' && 'text-xl')}
            aria-label={`Rating ${value} dari 5`}
        >
            {'★'.repeat(filled) || '☆'}
            <span className="text-[#d4dced]">{'★'.repeat(5 - filled)}</span>
        </span>
    );
}

/** Port `Ekg` lama: progres sebagai garis EKG; penuh saat 100%. */
function Ekg({ percent, showBeat = true }: { percent: number; showBeat?: boolean }) {
    const clamped = Math.max(0, Math.min(100, percent));
    const w = 240;
    const h = 28;
    const px = (clamped / 100) * w;
    const beat =
        'M0 14 L26 14 L32 6 L38 22 L44 14 L60 14 L66 8 L72 20 L78 14 L120 14 L126 5 L132 23 L138 14 L180 14 L186 7 L192 21 L198 14 L240 14';
    const dotFrom = clamped > 0 ? Math.max(px - 30, 0) : 0;
    return (
        <div className="flex items-center gap-3">
            <svg viewBox={`0 0 ${w} ${h}`} className="h-7 w-60 max-w-full" aria-hidden>
                <path d={beat} fill="none" stroke="#d4dced" strokeWidth="1.5" />
                <path
                    d={beat}
                    fill="none"
                    stroke="#2f57ef"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    pathLength={100}
                    strokeDasharray={`${clamped} ${100 - clamped + 0.01}`}
                    className="transition-[stroke-dasharray] duration-700 ease-out"
                />
                {showBeat && clamped < 100 && (
                    <circle r="3.2" fill="#b966e7">
                        <animate attributeName="cx" values={`${dotFrom};${px}`} dur="1.4s" repeatCount="indefinite" />
                        <animate attributeName="cy" values="16;10;16" dur="1.4s" repeatCount="indefinite" />
                        <animate
                            attributeName="opacity"
                            values="0;1;1;0"
                            keyTimes="0;0.15;0.75;1"
                            dur="1.4s"
                            repeatCount="indefinite"
                        />
                    </circle>
                )}
            </svg>
            <span className="font-mono text-sm font-bold text-[#556475] tabular-nums">{clamped}%</span>
        </div>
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

/** Ulasan milik pengguna untuk kursus ini (`GET /api/reviews/mine`). */
interface UlasanSaya {
    id: number;
    course_id: number;
    rating: number;
    review: string | null;
}

/** Form ulasan (upsert) untuk peserta yang sudah mendaftar; sukses → muat ulang halaman. */
function ReviewForm({ courseId }: { courseId: number }) {
    const [rating, setRating] = useState(0);
    const [teks, setTeks] = useState('');
    const [mengirim, setMengirim] = useState(false);
    const [menghapus, setMenghapus] = useState(false);
    const [galat, setGalat] = useState('');
    const [milik, setMilik] = useState<UlasanSaya | null>(null);

    // Seperti halaman lama: kenali ulasan sendiri untuk label "Perbarui" & hapus.
    useEffect(() => {
        let batal = false;
        mintaJson<UlasanSaya[]>('/api/reviews/mine')
            .then((rows) => {
                if (!batal) setMilik(rows.find((r) => r.course_id === courseId) ?? null);
            })
            .catch(() => {
                // Belum punya ulasan / gagal dimuat: anggap belum ada.
            });
        return () => {
            batal = true;
        };
    }, [courseId]);

    const hapus = async () => {
        if (!milik) return;
        setMenghapus(true);
        setGalat('');
        try {
            await mintaJson(`/api/reviews/${milik.id}`, { method: 'DELETE' });
            setMilik(null);
            router.reload();
        } catch (e) {
            setGalat(pesanGalat(e));
        } finally {
            setMenghapus(false);
        }
    };

    const kirim = async () => {
        setMengirim(true);
        setGalat('');
        try {
            await mintaJson('/api/reviews', {
                method: 'POST',
                body: JSON.stringify({
                    course_id: courseId,
                    rating,
                    ...(teks.trim() ? { review: teks.trim() } : {}),
                }),
            });
            toast.success('Ulasan tersimpan, terima kasih!');
            setRating(0);
            setTeks('');
            router.reload();
        } catch (e) {
            const pesan = pesanGalat(e);
            setGalat(pesan);
            toast.error(pesan);
        } finally {
            setMengirim(false);
        }
    };

    return (
        <div className="mb-6 rounded-[12px] border border-dashed border-[#d4dced] p-4">
            <p className="mb-2 font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                {milik ? 'Perbarui ulasan Anda' : 'Tulis ulasan Anda'}
            </p>
            <div className="mb-2 flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                    <button
                        key={n}
                        type="button"
                        onClick={() => setRating(n)}
                        aria-label={`Beri ${n} bintang`}
                        className={cn(
                            'text-2xl transition',
                            n <= rating ? 'text-amber-500' : 'text-[#d4dced] hover:text-amber-300',
                        )}
                    >
                        ★
                    </button>
                ))}
            </div>
            <Textarea
                rows={3}
                value={teks}
                onChange={(e) => setTeks(e.target.value)}
                placeholder={milik?.review ?? 'Bagaimana pengalaman belajar Anda? (opsional)'}
            />
            {galat && (
                <p role="alert" className="mt-2 text-sm font-semibold text-[#b00020]">
                    {galat}
                </p>
            )}
            <div className="mt-2 flex items-center gap-3">
                <Button onClick={() => void kirim()} disabled={mengirim || rating === 0} className="text-xs">
                    {mengirim ? 'Menyimpan…' : milik ? 'Perbarui Ulasan' : 'Kirim Ulasan'}
                </Button>
                {milik && (
                    <Button variant="outline" onClick={() => void hapus()} disabled={menghapus} className="text-xs">
                        {menghapus ? 'Menghapus…' : 'Hapus Ulasan'}
                    </Button>
                )}
            </div>
        </div>
    );
}

/** Media kursus: video promosi (bila ada) dan thumbnail dalam satu track geser. */
function CourseMedia({ title, videoUrl, thumbnailUrl }: { title: string; videoUrl?: string; thumbnailUrl?: string }) {
    const track = useRef<HTMLDivElement>(null);
    const video = useRef<HTMLVideoElement>(null);
    const [active, setActive] = useState(0);
    const count = Number(Boolean(videoUrl)) + Number(Boolean(thumbnailUrl));
    if (!count) return null;
    const goTo = (index: number) => {
        const el = track.current;
        if (el) el.scrollTo({ left: index * el.clientWidth, behavior: 'instant' });
    };
    return (
        <div role="region" aria-label="Pratinjau kursus" className="relative overflow-hidden">
            <div
                ref={track}
                tabIndex={count > 1 ? 0 : undefined}
                className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                        e.preventDefault();
                        goTo(Math.max(0, Math.min(count - 1, active + (e.key === 'ArrowRight' ? 1 : -1))));
                    }
                }}
                onScroll={(e) => {
                    const index = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth);
                    setActive(index);
                    if (index > 0) video.current?.pause();
                }}
            >
                {videoUrl && (
                    <div className="aspect-[16/9] w-full shrink-0 snap-center bg-black">
                        <video
                            ref={video}
                            aria-label="Video pengenalan kursus"
                            autoPlay
                            muted
                            controls
                            playsInline
                            preload="metadata"
                            poster={thumbnailUrl}
                            src={videoUrl}
                            className="h-full w-full object-contain"
                        />
                    </div>
                )}
                {thumbnailUrl && (
                    <img
                        src={thumbnailUrl}
                        alt={title}
                        className="aspect-[16/9] w-full shrink-0 snap-center object-cover"
                    />
                )}
            </div>
            {count > 1 && (
                <>
                    <button
                        type="button"
                        aria-label="Media sebelumnya"
                        disabled={active === 0}
                        onClick={() => goTo(active - 1)}
                        className="absolute top-1/2 left-2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-xl text-white disabled:invisible"
                    >
                        ‹
                    </button>
                    <button
                        type="button"
                        aria-label="Media berikutnya"
                        disabled={active === count - 1}
                        onClick={() => goTo(active + 1)}
                        className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-xl text-white disabled:invisible"
                    >
                        ›
                    </button>
                    <div className="absolute top-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/60 px-1.5 py-0.5">
                        {Array.from({ length: count }, (_, index) => (
                            <button
                                key={index}
                                type="button"
                                aria-label={index === 0 ? 'Tampilkan video promosi' : 'Tampilkan gambar kursus'}
                                aria-pressed={active === index}
                                onClick={() => goTo(index)}
                                className="grid size-2 place-items-center"
                            >
                                <span
                                    className={cn(
                                        'h-[3px] w-[3px] rounded-full',
                                        active === index ? 'bg-white' : 'bg-white/40',
                                    )}
                                />
                            </button>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}

function CurriculumRow({
    index,
    section,
    courseId,
    terdaftar,
    onPreview,
}: {
    index: number;
    section: Bab;
    courseId: number;
    terdaftar: boolean;
    onPreview: (lecture: CourseLecture) => void;
}) {
    const [open, setOpen] = useState(index === 1);
    const all = [...section.subsections.flatMap((s) => s.lectures), ...section.lectures];
    const total = all.reduce((a, l) => a + l.durationSec, 0);
    const subOffsets = section.subsections.map((_s, i) =>
        section.subsections.slice(0, i).reduce((a, s2) => a + s2.lectures.length, 0),
    );
    const directOffset = section.subsections.reduce((a, s) => a + s.lectures.length, 0);
    const row = (l: CourseLecture, li: number) => {
        const clickable = terdaftar || l.isPreview;
        return (
            <li
                key={l.id}
                className={cn(
                    'flex flex-wrap items-center gap-2 px-4 py-3 text-sm sm:flex-nowrap sm:gap-3',
                    clickable && 'cursor-pointer hover:bg-[#ebeffa]/60',
                )}
                onClick={
                    terdaftar
                        ? () => router.visit(`/belajar/${courseId}?lecture=${l.id}`)
                        : l.isPreview
                          ? () => onPreview(l)
                          : undefined
                }
            >
                <span className="w-16 shrink-0 font-mono text-[10px] text-[#556475]">
                    T{String(index).padStart(2, '0')}·L{String(li + 1).padStart(2, '0')}
                </span>
                <span className="order-first w-full min-w-0 font-medium break-words sm:order-none sm:w-auto sm:flex-1">
                    {l.title}
                </span>
                {l.isPreview && !terdaftar && <Chip tone="brand">▶ PRATINJAU</Chip>}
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
    };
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
                <span className="min-w-0 flex-1 font-bold break-words">{section.title}</span>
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

/** Pratinjau materi lewat modal ala halaman lama (video, artikel, atau berkas). */
function PreviewModal({
    slug,
    pratinjau,
    onClose,
}: {
    slug: string;
    pratinjau: { id: number; title: string };
    onClose: () => void;
}) {
    const [materi, setMateri] = useState<PratinjauMateri | null>(null);
    const [galat, setGalat] = useState('');

    useEffect(() => {
        let batal = false;
        mintaJson<PratinjauMateri>(`/api/courses/${encodeURIComponent(slug)}/lectures/${pratinjau.id}/preview`)
            .then((hasil) => {
                if (!batal) setMateri(hasil);
            })
            .catch((e) => {
                if (!batal) setGalat(pesanGalat(e));
            });
        return () => {
            batal = true;
        };
    }, [slug, pratinjau.id]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    // Fragmen `#toolbar=0` menyembunyikan toolbar viewer PDF saat unduh dinonaktifkan.
    const fileSrc =
        materi?.lecture_type === 'file' && materi.material_url
            ? `${materi.material_url}${materi.material_downloadable ? '' : '#toolbar=0&navpanes=0&scrollbar=1'}`
            : null;

    return (
        <div
            className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label={`Pratinjau ${pratinjau.title}`}
        >
            <div
                className="w-full max-w-3xl overflow-hidden rounded-[12px] bg-white shadow-xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center justify-between border-b border-[#e6e3f1] px-4 py-3">
                    <p className="truncate text-sm font-bold">
                        <Chip tone="brand" className="mr-2">
                            PRATINJAU
                        </Chip>
                        {pratinjau.title}
                    </p>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Tutup pratinjau"
                        className="font-mono text-xs text-[#556475] underline"
                    >
                        tutup ✕
                    </button>
                </div>
                {galat ? (
                    <div className="grid aspect-video w-full place-content-center bg-black px-6 text-center text-sm text-white/70">
                        {galat}
                    </div>
                ) : !materi ? (
                    <div className="aspect-video w-full animate-pulse bg-black" />
                ) : materi.lecture_type === 'video' && materi.video_url ? (
                    <video
                        key={materi.id}
                        src={materi.video_url}
                        controls
                        autoPlay
                        className="aspect-video w-full bg-black"
                    />
                ) : materi.lecture_type === 'article' ? (
                    <div className="max-h-[70vh] overflow-y-auto px-6 py-6">
                        <div
                            className={KELAS_ARTIKEL}
                            dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(materi.body ?? '') }}
                        />
                    </div>
                ) : materi.lecture_type === 'file' && fileSrc ? (
                    <div className="px-6 py-4">
                        {materi.material_downloadable && materi.material_url ? (
                            <div className="mb-3 flex items-center justify-between gap-3">
                                <p className="truncate text-sm font-bold">{materi.material_name || 'Materi'}</p>
                                <a href={materi.material_url} target="_blank" rel="noreferrer">
                                    <Button size="sm" className="text-xs">
                                        ⬇ Unduh Materi
                                    </Button>
                                </a>
                            </div>
                        ) : (
                            <p className="mb-3 text-center text-sm font-bold">{materi.material_name || 'Materi'}</p>
                        )}
                        <iframe
                            src={fileSrc}
                            title={materi.material_name || 'Pratinjau materi'}
                            onContextMenu={materi.material_downloadable ? undefined : (e) => e.preventDefault()}
                            className="h-[60vh] w-full rounded-lg border border-[#e6e3f1] bg-white"
                        />
                    </div>
                ) : (
                    <div className="grid aspect-video w-full place-content-center bg-black text-center text-sm text-white/70">
                        Pratinjau tidak tersedia.
                    </div>
                )}
            </div>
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
