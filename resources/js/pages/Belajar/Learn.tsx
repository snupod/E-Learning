import { router, useForm } from '@inertiajs/react';
import DOMPurify from 'dompurify';
import {
    BookOpen,
    Check,
    CheckCircle2,
    FileText,
    MessageCircleQuestion,
    NotebookPen,
    PlayCircle,
    Trophy,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/confirm-dialog';
import { unggahBerkas } from '../../lib/unggah';
import { cn, formatTanggal, formatDuration } from '../../lib/utils';

const KONFIG_SANITASI = {
    ALLOWED_TAGS: [
        'a',
        'b',
        'blockquote',
        'br',
        'code',
        'div',
        'em',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'hr',
        'i',
        'img',
        'li',
        'ol',
        'p',
        'pre',
        's',
        'small',
        'span',
        'strong',
        'sub',
        'sup',
        'table',
        'tbody',
        'td',
        'th',
        'thead',
        'tr',
        'u',
        'ul',
    ],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'colspan', 'rowspan'],
    ALLOW_DATA_ATTR: false,
};

/**
 * Halaman belajar siswa. Layout panel (sidebar + header konten) dipilih
 * resolver app.tsx lewat daftar HALAMAN_PANEL.
 */

interface Kursus {
    id: number;
    title: string;
    slug: string;
    summary: string;
    mentor_name: string;
    thumbnail_url: string | null;
}

interface ItemRingkas {
    id: number;
    title: string;
    lecture_type: string;
    order: number;
    duration_sec: number;
    sub_section_id: number | null;
    is_preview: boolean;
}

interface Bab {
    id: number;
    title: string;
    order: number;
    items: ItemRingkas[];
    subsections: { id: number; title: string; order: number; items: ItemRingkas[] }[];
}

interface Kuis {
    pass_score: number;
    max_attempts: number;
    attempts_used: number;
    attempts_left: number;
    passed: boolean;
    best_score: number | null;
    pending_review: boolean;
    essay_count: number;
    show_answers: boolean;
    questions: { prompt: string; question_type: string; options: string[] | null }[];
}

interface DetailItem {
    id: number;
    title: string;
    lecture_type: string;
    order: number;
    duration_sec: number;
    video_url: string | null;
    video_key: string | null;
    body: string | null;
    material_url: string | null;
    material_name: string | null;
    material_downloadable: boolean;
    quiz: Kuis | null;
}

interface PengumpulanSaya {
    id: number;
    text: string;
    file_key: string | null;
    file_name: string | null;
    status: string;
    score: number | null;
    feedback: string | null;
    submitted_at: string;
    attempts_left: number | null;
    passed: boolean | null;
    correct: number | null;
    total: number | null;
}

interface Tugas {
    id: number;
    title: string;
    instructions: string;
    assignment_type: string;
    questions: { prompt: string; options: string[]; is_multi: boolean }[];
    max_score: number;
    pass_score: number | null;
    max_attempts: number | null;
    show_answers: boolean | null;
    due_at: string | null;
    my_submission: PengumpulanSaya | null;
}

interface Catatan {
    lecture_id: number;
    body: string;
    updated_at: string;
}

const BERKAS_KELAS =
    'w-full min-w-0 rounded-lg border border-[#d4dced] bg-white px-3.5 py-2.5 text-[15px] transition outline-none placeholder:text-[#556475] hover:border-[#2f57ef] focus:border-[#2f57ef] focus:ring-2 focus:ring-[#2f57ef]/40';

function embedYoutube(raw: string | null): string | null {
    if (!raw) return null;
    const m = raw.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);
    return m ? `https://www.youtube.com/embed/${m[1]}` : null;
}

function ikonTipe(tipe: string) {
    if (tipe === 'video') return <PlayCircle className="h-4 w-4 shrink-0" />;
    if (tipe === 'quiz') return <CheckCircle2 className="h-4 w-4 shrink-0" />;
    if (tipe === 'discussion') return <MessageCircleQuestion className="h-4 w-4 shrink-0" />;
    if (tipe === 'file') return <FileText className="h-4 w-4 shrink-0" />;
    return <BookOpen className="h-4 w-4 shrink-0" />;
}

// ---------------------------------------------------------------------------
// Kuis
// ---------------------------------------------------------------------------

function BagianKuis({ courseId, lecture, quiz }: { courseId: number; lecture: DetailItem; quiz: Kuis }) {
    const [jawaban, setJawaban] = useState<(number | string)[]>(() =>
        quiz.questions.map((q) => (q.question_type === 'essay' ? '' : -1)),
    );
    const form = useForm({ answers: jawaban });

    const kirim = () => {
        form.setData('answers', jawaban);
        form.post(`/belajar/${courseId}/lectures/${lecture.id}/quiz-attempt`, { preserveScroll: true });
    };

    const habis = quiz.attempts_left <= 0;

    return (
        <section className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-6 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold">Kuis</h2>
                <span className="font-mono text-[11px] text-[#556475]">
                    Nilai lulus {quiz.pass_score} · Percobaan {quiz.attempts_used}/{quiz.max_attempts}
                    {quiz.best_score != null ? ` · Terbaik ${quiz.best_score}` : ''}
                </span>
                {quiz.passed && (
                    <span className="rounded-full bg-[#e9f9ee] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-widest text-[#146c2e]">
                        LULUS
                    </span>
                )}
                {quiz.pending_review && (
                    <span className="rounded-full bg-[#fff4e0] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-widest text-[#8a6100]">
                        MENUNGGU PENILAIAN ESAI
                    </span>
                )}
            </div>

            <div className="mt-5 space-y-6">
                {quiz.questions.map((q, qi) => (
                    <fieldset key={qi}>
                        <legend className="text-sm leading-relaxed font-semibold">
                            {qi + 1}. {q.prompt}
                        </legend>
                        {q.question_type === 'essay' ? (
                            <textarea
                                className={`${BERKAS_KELAS} mt-2`}
                                rows={4}
                                value={typeof jawaban[qi] === 'string' ? (jawaban[qi] as string) : ''}
                                disabled={habis}
                                onChange={(e) => {
                                    const next = [...jawaban];
                                    next[qi] = e.target.value;
                                    setJawaban(next);
                                }}
                                placeholder="Tulis jawaban esai Anda…"
                            />
                        ) : (
                            <div className="mt-2 space-y-1.5">
                                {(q.options ?? []).map((opsi, oi) => (
                                    <label
                                        key={oi}
                                        className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#e6e3f1] px-3.5 py-2.5 text-sm transition hover:border-[#2f57ef]"
                                    >
                                        <input
                                            type="radio"
                                            name={`kuis-${lecture.id}-${qi}`}
                                            checked={jawaban[qi] === oi}
                                            disabled={habis}
                                            onChange={() => {
                                                const next = [...jawaban];
                                                next[qi] = oi;
                                                setJawaban(next);
                                            }}
                                        />
                                        <span>{opsi}</span>
                                    </label>
                                ))}
                            </div>
                        )}
                    </fieldset>
                ))}
            </div>

            {form.errors.answers && <p className="mt-3 text-sm font-semibold text-[#b00020]">{form.errors.answers}</p>}
            <Button className="mt-5" disabled={habis || form.processing} onClick={kirim}>
                {habis ? 'Percobaan habis' : form.processing ? 'Mengirim…' : 'Kirim Jawaban'}
            </Button>
        </section>
    );
}

// ---------------------------------------------------------------------------
// Catatan
// ---------------------------------------------------------------------------

function BagianCatatan({
    courseId,
    lecture,
    awal,
    daftar,
}: {
    courseId: number;
    lecture: DetailItem;
    awal: string;
    daftar: Catatan[];
}) {
    const form = useForm({ body: awal });
    return (
        <section className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-lg font-extrabold">
                <NotebookPen className="h-5 w-5 text-[#2f57ef]" /> Catatan pribadi — {lecture.title}
            </h2>
            <textarea
                className={`${BERKAS_KELAS} mt-4`}
                rows={5}
                value={form.data.body}
                onChange={(e) => form.setData('body', e.target.value)}
                placeholder="Tulis catatan Anda untuk materi ini…"
            />
            {form.errors.body && <p className="mt-2 text-sm font-semibold text-[#b00020]">{form.errors.body}</p>}
            <div className="mt-3 flex items-center gap-3">
                <Button
                    size="sm"
                    disabled={form.processing || form.data.body === awal}
                    onClick={() =>
                        form.post(`/belajar/${courseId}/lectures/${lecture.id}/catatan`, { preserveScroll: true })
                    }
                >
                    {form.processing ? 'Menyimpan…' : 'Simpan Catatan'}
                </Button>
                {daftar.length > 0 && (
                    <span className="font-mono text-[11px] text-[#556475]">{daftar.length} catatan di kursus ini</span>
                )}
            </div>
        </section>
    );
}

// ---------------------------------------------------------------------------
// Tugas (termasuk alur lampiran browser lama: presign → PUT → kumpul)
// ---------------------------------------------------------------------------

function KartuTugas({ tugas }: { tugas: Tugas }) {
    const isMcq = tugas.assignment_type === 'mcq';
    const [jawaban, setJawaban] = useState<(number | number[])[]>(() =>
        tugas.questions.map((q) => (q.is_multi ? [] : -1)),
    );
    const [teks, setTeks] = useState('');
    const [fileKey, setFileKey] = useState<string | null>(null);
    const [fileName, setFileName] = useState<string | null>(null);
    const [mengunggah, setMengunggah] = useState(false);
    const [galatUnggah, setGalatUnggah] = useState<string | null>(null);
    const form = useForm({
        text: '',
        file_key: null as string | null,
        file_name: null as string | null,
        answers: [] as (number | number[])[],
    });

    const pilihFile = async (file: File | null) => {
        if (!file) return;
        setMengunggah(true);
        setGalatUnggah(null);
        try {
            const key = await unggahBerkas('attachment', file);
            setFileKey(key);
            setFileName(file.name);
        } catch {
            setGalatUnggah('Gagal mengunggah lampiran. Coba lagi.');
        } finally {
            setMengunggah(false);
        }
    };

    const kirim = () => {
        form.setData({
            text: isMcq ? '' : teks,
            file_key: fileKey,
            file_name: fileName,
            answers: isMcq ? jawaban : [],
        });
        form.post(`/belajar/tugas/${tugas.id}/kumpul`, { preserveScroll: true });
    };

    const sub = tugas.my_submission;

    return (
        <article className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-6 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-extrabold">{tugas.title}</h3>
                <span className="font-mono text-[10px] font-bold tracking-widest text-[#556475] uppercase">
                    {isMcq ? 'Pilihan ganda' : 'Esai'} · Skor maks {tugas.max_score}
                    {tugas.due_at ? ` · Batas ${formatTanggal(tugas.due_at)}` : ''}
                </span>
            </div>
            {tugas.instructions && (
                <div
                    className="mt-2 text-sm whitespace-pre-line text-[#33415c]"
                    dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(tugas.instructions, KONFIG_SANITASI) }}
                />
            )}

            {sub && (
                <div className="mt-4 rounded-lg border border-[#e6e3f1] bg-[#f5f7fa] px-4 py-3 text-sm">
                    <p className="font-semibold">
                        Pengumpulan terakhir: {sub.status}
                        {sub.score != null ? ` · Nilai ${sub.score}/${tugas.max_score}` : ''}
                        {sub.correct != null && sub.total != null ? ` · Benar ${sub.correct}/${sub.total}` : ''}
                    </p>
                    {sub.feedback && <p className="mt-1 text-[#556475]">Umpan balik mentor: {sub.feedback}</p>}
                    {sub.file_name && (
                        <p className="mt-1 font-mono text-[11px] text-[#556475]">Lampiran: {sub.file_name}</p>
                    )}
                </div>
            )}

            {isMcq && tugas.questions.length > 0 && (
                <div className="mt-4 space-y-5">
                    {tugas.questions.map((q, qi) => (
                        <fieldset key={qi}>
                            <legend className="text-sm font-semibold">
                                {qi + 1}. {q.prompt}
                            </legend>
                            <div className="mt-2 space-y-1.5">
                                {q.options.map((opsi, oi) => {
                                    const terpilih = q.is_multi
                                        ? Array.isArray(jawaban[qi]) && (jawaban[qi] as number[]).includes(oi)
                                        : jawaban[qi] === oi;
                                    return (
                                        <label
                                            key={oi}
                                            className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#e6e3f1] px-3.5 py-2.5 text-sm transition hover:border-[#2f57ef]"
                                        >
                                            <input
                                                type={q.is_multi ? 'checkbox' : 'radio'}
                                                name={`tugas-${tugas.id}-${qi}`}
                                                checked={terpilih}
                                                onChange={() => {
                                                    const next = [...jawaban];
                                                    if (q.is_multi) {
                                                        const kini = Array.isArray(next[qi])
                                                            ? [...(next[qi] as number[])]
                                                            : [];
                                                        next[qi] = kini.includes(oi)
                                                            ? kini.filter((v) => v !== oi)
                                                            : [...kini, oi];
                                                    } else {
                                                        next[qi] = oi;
                                                    }
                                                    setJawaban(next);
                                                }}
                                            />
                                            <span>{opsi}</span>
                                        </label>
                                    );
                                })}
                            </div>
                        </fieldset>
                    ))}
                </div>
            )}

            {!isMcq && (
                <textarea
                    className={`${BERKAS_KELAS} mt-4`}
                    rows={4}
                    value={teks}
                    onChange={(e) => setTeks(e.target.value)}
                    placeholder="Tulis jawaban tugas Anda di sini…"
                />
            )}

            <div className="mt-4 flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center rounded-lg border border-[#d4dced] px-4 py-2 text-xs font-semibold transition hover:border-[#2f57ef] hover:text-[#2f57ef]">
                    {mengunggah ? 'Mengunggah…' : fileName ? `Ganti file (${fileName})` : 'Lampirkan file'}
                    <input
                        type="file"
                        className="hidden"
                        disabled={mengunggah}
                        onChange={(e) => void pilihFile(e.target.files?.[0] ?? null)}
                    />
                </label>
                {galatUnggah && <span className="text-sm font-semibold text-[#b00020]">{galatUnggah}</span>}
            </div>

            {form.errors.text && <p className="mt-2 text-sm font-semibold text-[#b00020]">{form.errors.text}</p>}
            <Button className="mt-4" size="sm" disabled={form.processing || mengunggah} onClick={kirim}>
                {form.processing ? 'Mengirim…' : sub ? 'Perbarui Jawaban Tugas' : 'Kirim Tugas'}
            </Button>
        </article>
    );
}

// ---------------------------------------------------------------------------
// Pengumuman + diskusi (API JSON existing; batas modul melarang import
// sosial dari belajar — lihat CATATAN web-belajar)
// ---------------------------------------------------------------------------

interface Pengumuman {
    id: number;
    title: string;
    body: string;
    created_at: string;
}

interface Balasan {
    id: number;
    body: string;
    created_at: string;
    author_name: string;
    author_role: string;
}

interface Thread {
    id: number;
    lecture_id: number | null;
    body: string;
    created_at: string;
    author_name: string;
    author_role: string;
    replies: Balasan[];
}

async function jSon<T>(url: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, {
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        ...init,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
}

function BagianPengumuman({ courseId }: { courseId: number }) {
    const [items, setItems] = useState<Pengumuman[]>([]);
    useEffect(() => {
        let hidup = true;
        jSon<{ items: Pengumuman[] }>(`/api/courses/${courseId}/announcements`)
            .then((d) => hidup && setItems(d.items))
            .catch(() => hidup && setItems([]));
        return () => {
            hidup = false;
        };
    }, [courseId]);

    if (items.length === 0) return null;
    return (
        <section className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-6 shadow-sm">
            <h2 className="text-lg font-extrabold">Pengumuman kursus</h2>
            <div className="mt-4 space-y-4">
                {items.map((p) => (
                    <article key={p.id} className="border-b border-[#e6e3f1] pb-4 last:border-0 last:pb-0">
                        <p className="font-bold">{p.title}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#556475]">{formatTanggal(p.created_at)}</p>
                        <p className="mt-1.5 text-sm whitespace-pre-line">{p.body}</p>
                    </article>
                ))}
            </div>
        </section>
    );
}

function BagianDiskusi({ courseId, lectureId }: { courseId: number; lectureId: number | null }) {
    const [threads, setThreads] = useState<Thread[]>([]);
    const [body, setBody] = useState('');
    const [balasan, setBalasan] = useState<Record<number, string>>({});
    const [sibuk, setSibuk] = useState(false);
    const [urut, setUrut] = useState<'terbaru' | 'terlama'>('terbaru');
    const [filter, setFilter] = useState<'semua' | 'belum-dijawab'>('semua');

    const muat = async () => {
        try {
            const d = await jSon<{ items: Thread[] }>(`/api/discussions/course/${courseId}`);
            setThreads(d.items);
        } catch {
            setThreads([]);
        }
    };

    useEffect(() => {
        void muat();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [courseId]);

    const tampil = (lectureId == null ? threads : threads.filter((t) => t.lecture_id === lectureId))
        .filter((t) => filter === 'semua' || t.replies.length === 0)
        .sort((a, b) =>
            urut === 'terbaru'
                ? new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                : new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
        );

    const kirimThread = async () => {
        if (body.trim().length < 3) return;
        setSibuk(true);
        try {
            await jSon(`/api/discussions/course/${courseId}`, {
                method: 'POST',
                body: JSON.stringify({ body: body.trim(), lecture_id: lectureId }),
            });
            setBody('');
            await muat();
        } catch {
            // pesan galat sederhana; muat ulang daftar apa adanya
        } finally {
            setSibuk(false);
        }
    };

    const kirimBalasan = async (threadId: number) => {
        const teks = (balasan[threadId] ?? '').trim();
        if (teks.length < 2) return;
        setSibuk(true);
        try {
            await jSon(`/api/discussions/thread/${threadId}/replies`, {
                method: 'POST',
                body: JSON.stringify({ body: teks }),
            });
            setBalasan((prev) => ({ ...prev, [threadId]: '' }));
            await muat();
        } catch {
            // abaikan; pengguna dapat mencoba lagi
        } finally {
            setSibuk(false);
        }
    };

    return (
        <section className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-lg font-extrabold">
                <MessageCircleQuestion className="h-5 w-5 text-[#2f57ef]" /> Diskusi materi
            </h2>
            <div className="mt-4 flex gap-2">
                <textarea
                    className={BERKAS_KELAS}
                    rows={2}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Mulai diskusi pada materi ini…"
                />
                <Button size="sm" disabled={sibuk || body.trim().length < 3} onClick={() => void kirimThread()}>
                    Kirim
                </Button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
                <select
                    aria-label="Urutkan diskusi"
                    value={urut}
                    onChange={(e) => setUrut(e.target.value as 'terbaru' | 'terlama')}
                    className="h-9 rounded-lg border border-[#d4dced] bg-white px-2.5 text-xs"
                >
                    <option value="terbaru">Terbaru</option>
                    <option value="terlama">Terlama</option>
                </select>
                <select
                    aria-label="Filter diskusi"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value as 'semua' | 'belum-dijawab')}
                    className="h-9 rounded-lg border border-[#d4dced] bg-white px-2.5 text-xs"
                >
                    <option value="semua">Semua diskusi</option>
                    <option value="belum-dijawab">Belum dijawab</option>
                </select>
                <span className="font-mono text-[10px] text-[#556475]">{tampil.length} diskusi</span>
            </div>

            <div className="mt-6 space-y-5">
                {tampil.length === 0 ? (
                    <p className="py-4 text-center font-mono text-xs text-[#556475]">
                        Belum ada diskusi. Mulai percakapan pertama di atas.
                    </p>
                ) : (
                    tampil.map((t) => (
                        <article key={t.id} className="border-b border-[#e6e3f1] pb-5 last:border-0 last:pb-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold">{t.author_name}</span>
                                <span className="rounded-full bg-[#eef2ff] px-2 py-0.5 font-mono text-[9px] font-bold tracking-widest text-[#2f57ef] uppercase">
                                    {t.author_role}
                                </span>
                                <span className="ml-auto font-mono text-[10px] text-[#556475]">
                                    {formatTanggal(t.created_at)}
                                </span>
                            </div>
                            <p className="mt-1.5 text-sm whitespace-pre-line">{t.body}</p>
                            {t.replies.length > 0 && (
                                <div className="mt-3 space-y-3 border-l-2 border-[#e6e3f1] pl-4">
                                    {t.replies.map((r) => (
                                        <div key={r.id}>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-xs font-bold">{r.author_name}</span>
                                                <span className="font-mono text-[10px] text-[#556475]">
                                                    {formatTanggal(r.created_at)}
                                                </span>
                                            </div>
                                            <p className="mt-0.5 text-sm whitespace-pre-line">{r.body}</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <div className="mt-3 flex gap-2">
                                <textarea
                                    className={BERKAS_KELAS}
                                    rows={2}
                                    value={balasan[t.id] ?? ''}
                                    onChange={(e) => setBalasan((prev) => ({ ...prev, [t.id]: e.target.value }))}
                                    placeholder="Balas diskusi…"
                                />
                                <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={sibuk || (balasan[t.id] ?? '').trim().length < 2}
                                    onClick={() => void kirimBalasan(t.id)}
                                >
                                    Balas
                                </Button>
                            </div>
                        </article>
                    ))
                )}
            </div>
        </section>
    );
}

// ---------------------------------------------------------------------------
// Halaman
// ---------------------------------------------------------------------------

/** CTA sertifikat saat seluruh materi selesai (percent >= 100), seperti IssueButton di frontend lama. */
function BannerSertifikat({ courseId }: { courseId: number }) {
    const form = useForm({ course_id: courseId });
    return (
        <section className="flex flex-wrap items-center gap-4 rounded-[12px] border border-[#c9d6ff] bg-[#eef2ff] px-5 py-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-[#2f57ef]">
                <Trophy className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
                <p className="font-extrabold">Selamat! Seluruh materi selesai.</p>
                <p className="mt-0.5 text-sm text-[#556475]">
                    Sertifikat kelulusan sudah siap diambil dan dapat diunduh di halaman sertifikat.
                </p>
            </div>
            <Button
                variant="violet"
                size="sm"
                className="text-xs"
                disabled={form.processing}
                onClick={() => form.post('/sertifikat-saya/terbit', { preserveScroll: true })}
            >
                {form.processing ? 'Mencetak...' : 'Ambil Sertifikat'}
            </Button>
        </section>
    );
}

function Learn({
    course,
    curriculum,
    progres,
    lecture,
    tugas,
    catatan_aktif,
    catatan_daftar,
    positions,
    selesai,
    terdaftar,
}: {
    course: Kursus;
    curriculum: Bab[];
    progres: { percent: number; done: number; total: number };
    lecture: DetailItem | null;
    tugas: Tugas[];
    catatan_aktif: string | null;
    catatan_daftar: Catatan[];
    positions: Record<number, number>;
    selesai: number[];
    terdaftar: boolean;
}) {
    const selesaiForm = useForm({});
    const [menandai, setMenandai] = useState<number | null>(null);
    const selesaiSet = new Set(selesai);
    const [tabSidebar, setTabSidebar] = useState<'kurikulum' | 'catatan'>('kurikulum');
    const youtube = lecture ? embedYoutube(lecture.video_key) : null;
    const posisiTersimpan = useRef(0);

    /**
     * Simpan posisi tonton ke API (maks tiap 10 detik seperti frontend lama).
     * Posisi 0 dikirim sekali saat mulai agar server mencatat waktu mulai;
     * server sendiri yang menolak lompatan waktu atau kecepatan dipercepat.
     */
    const simpanPosisi = (video: HTMLVideoElement, selesai = false) => {
        if (!lecture) return;
        const posisi = selesai ? Math.ceil(video.currentTime) : Math.floor(video.currentTime);
        if (!selesai && posisi === posisiTersimpan.current) return;
        if (!selesai && posisi > 0 && posisi - posisiTersimpan.current < 10) return;
        posisiTersimpan.current = posisi;
        void jSon(`/api/enrollments/${course.id}/lectures/${lecture.id}/position`, {
            method: 'POST',
            body: JSON.stringify({
                position_sec: posisi,
                duration_sec: Math.floor(video.duration || 0),
                finished: selesai,
            }),
        }).catch(() => undefined);
    };

    const buka = (id: number) => {
        router.get(`/belajar/${course.id}`, { lecture: id }, { preserveScroll: true });
    };

    const tandai = async (item: ItemRingkas) => {
        const ok = await confirmDialog({
            title: 'Tandai materi selesai?',
            message: `"${item.title}" akan ditandai selesai dan progres kursus ikut diperbarui.`,
            confirmText: 'Tandai Selesai',
        });
        if (!ok) return;
        setMenandai(item.id);
        router.post(
            `/belajar/${course.id}/lectures/${item.id}/selesai`,
            {},
            { preserveScroll: true, preserveState: true, onFinish: () => setMenandai(null) },
        );
    };

    // Urutan materi datar (bab lalu sub-bab) untuk tombol Sebelumnya/Berikutnya.
    const urutan = curriculum.flatMap((bab) => [...bab.items, ...bab.subsections.flatMap((sub) => sub.items)]);
    const indeks = lecture ? urutan.findIndex((item) => item.id === lecture.id) : -1;
    const sebelumnya = indeks > 0 ? urutan[indeks - 1] : null;
    const berikutnya = indeks >= 0 && indeks < urutan.length - 1 ? urutan[indeks + 1] : null;

    const barisItem = (item: ItemRingkas) => {
        const aktif = lecture?.id === item.id;
        const lunas = selesaiSet.has(item.id);
        return (
            <div
                key={item.id}
                className={cn(
                    'flex items-center gap-1 rounded-lg transition',
                    aktif ? 'bg-[#2f57ef]/10' : 'hover:bg-[#f5f7fa]',
                )}
            >
                <button
                    type="button"
                    onClick={() => buka(item.id)}
                    className={cn(
                        'flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5 text-left text-sm',
                        aktif && 'font-semibold text-[#2f57ef]',
                    )}
                >
                    {ikonTipe(item.lecture_type)}
                    <span className="min-w-0 flex-1 truncate">{item.title}</span>
                    {item.duration_sec > 0 && (
                        <span className="font-mono text-[10px] text-[#556475]">
                            {formatDuration(item.duration_sec)}
                        </span>
                    )}
                </button>
                {lunas ? (
                    <span
                        aria-label="Selesai"
                        title="Selesai"
                        className="mr-3 grid h-4 w-4 shrink-0 place-items-center rounded-[3px] bg-[#2f57ef] text-white"
                    >
                        <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                ) : terdaftar ? (
                    <button
                        type="button"
                        aria-label={`Tandai selesai: ${item.title}`}
                        title="Tandai selesai"
                        disabled={menandai === item.id}
                        onClick={() => void tandai(item)}
                        className="mr-3 grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border border-[#d4dced] text-transparent transition hover:border-[#2f57ef] hover:text-[#2f57ef] disabled:opacity-50"
                    >
                        <Check className="h-3 w-3 stroke-[3]" />
                    </button>
                ) : null}
            </div>
        );
    };

    return (
        <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-4 py-6 lg:flex-row lg:items-start">
            <aside className="w-full shrink-0 lg:sticky lg:top-6 lg:w-80">
                <div className="rounded-[12px] border border-[#e6e3f1] bg-white p-4 shadow-sm">
                    {course.thumbnail_url && (
                        <img
                            src={course.thumbnail_url}
                            alt={course.title}
                            className="mb-3 h-28 w-full rounded-xl object-cover"
                        />
                    )}
                    <h1 className="leading-snug font-extrabold">{course.title}</h1>
                    <p className="mt-1 text-xs text-[#556475]">Mentor: {course.mentor_name}</p>
                    <div className="mt-3 flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#e6e3f1]">
                            <div
                                className="h-full rounded-full bg-[#2f57ef]"
                                style={{ width: `${progres.percent}%` }}
                            />
                        </div>
                        <span className="font-mono text-xs font-bold">{progres.percent}%</span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-[#556475]">
                        {progres.done}/{progres.total} materi selesai
                    </p>

                    <div className="mt-4 flex gap-2">
                        <button
                            type="button"
                            onClick={() => setTabSidebar('kurikulum')}
                            className={
                                tabSidebar === 'kurikulum'
                                    ? 'flex-1 rounded-lg bg-[#2f57ef] px-3 py-2 text-xs font-bold text-white'
                                    : 'flex-1 rounded-lg border border-[#d4dced] px-3 py-2 text-xs font-bold text-[#556475] hover:border-[#2f57ef]'
                            }
                        >
                            Kurikulum
                        </button>
                        <button
                            type="button"
                            onClick={() => setTabSidebar('catatan')}
                            className={
                                tabSidebar === 'catatan'
                                    ? 'flex-1 rounded-lg bg-[#2f57ef] px-3 py-2 text-xs font-bold text-white'
                                    : 'flex-1 rounded-lg border border-[#d4dced] px-3 py-2 text-xs font-bold text-[#556475] hover:border-[#2f57ef]'
                            }
                        >
                            Catatan ({catatan_daftar.length})
                        </button>
                    </div>

                    {tabSidebar === 'kurikulum' ? (
                        <div className="mt-3 space-y-4">
                            {curriculum.map((bab) => (
                                <div key={bab.id}>
                                    <p className="px-1 font-mono text-[10px] font-bold tracking-widest text-[#556475] uppercase">
                                        {bab.title}
                                    </p>
                                    <div className="mt-1.5 space-y-1">
                                        {bab.items.map(barisItem)}
                                        {bab.subsections.map((sub) => (
                                            <div key={sub.id} className="pl-3">
                                                <p className="px-1 pt-1 text-xs font-bold text-[#33415c]">
                                                    {sub.title}
                                                </p>
                                                <div className="mt-1 space-y-1">{sub.items.map(barisItem)}</div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                            {curriculum.length === 0 && (
                                <p className="px-1 text-sm text-[#556475]">Kurikulum belum tersedia.</p>
                            )}
                        </div>
                    ) : (
                        <div className="mt-3 space-y-2">
                            {catatan_daftar.length === 0 ? (
                                <p className="px-1 text-sm text-[#556475]">
                                    Belum ada catatan. Tulis catatan pada materi yang sedang dibuka.
                                </p>
                            ) : (
                                catatan_daftar.map((c) => (
                                    <button
                                        key={c.lecture_id}
                                        type="button"
                                        onClick={() => buka(c.lecture_id)}
                                        className="w-full rounded-lg border border-[#e6e3f1] px-3 py-2.5 text-left transition hover:border-[#2f57ef]"
                                    >
                                        <p className="line-clamp-2 text-sm">{c.body}</p>
                                        <p className="mt-1 font-mono text-[10px] text-[#556475]">
                                            {formatTanggal(c.updated_at)}
                                        </p>
                                    </button>
                                ))
                            )}
                        </div>
                    )}
                </div>
            </aside>

            <div className="min-w-0 flex-1 space-y-6">
                {progres.percent >= 100 && <BannerSertifikat courseId={course.id} />}
                {lecture ? (
                    <>
                        <div className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-6 shadow-sm">
                            <p className="font-mono text-[10px] font-bold tracking-widest text-[#556475] uppercase">
                                {lecture.lecture_type}
                                {lecture.duration_sec > 0 ? ` · ${formatDuration(lecture.duration_sec)}` : ''}
                            </p>
                            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">{lecture.title}</h2>

                            <div className="mt-5">
                                {lecture.lecture_type === 'video' &&
                                    (youtube ? (
                                        <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
                                            <iframe
                                                className="h-full w-full"
                                                src={youtube}
                                                title={lecture.title}
                                                frameBorder={0}
                                                allow="accelerometer; encrypted-media; picture-in-picture"
                                                allowFullScreen
                                            />
                                        </div>
                                    ) : lecture.video_url ? (
                                        <video
                                            controls
                                            playsInline
                                            className="aspect-video w-full rounded-xl bg-black"
                                            src={lecture.video_url}
                                            onLoadedMetadata={(e) => {
                                                const video = e.currentTarget;
                                                const mulai = positions[lecture.id] ?? 0;
                                                posisiTersimpan.current = mulai;
                                                if (mulai > 0 && mulai < video.duration - 2) {
                                                    video.currentTime = mulai;
                                                } else {
                                                    simpanPosisi(video);
                                                }
                                            }}
                                            onRateChange={(e) => {
                                                // Paritas lama: pemutaran selalu kecepatan normal.
                                                if (e.currentTarget.playbackRate !== 1) {
                                                    e.currentTarget.playbackRate = 1;
                                                }
                                            }}
                                            onTimeUpdate={(e) => simpanPosisi(e.currentTarget)}
                                            onEnded={(e) => simpanPosisi(e.currentTarget, true)}
                                        />
                                    ) : (
                                        <p className="text-sm text-[#556475]">Video belum tersedia.</p>
                                    ))}

                                {lecture.lecture_type === 'article' && lecture.body && (
                                    <div
                                        className="prose max-w-none text-[15px] leading-relaxed"
                                        dangerouslySetInnerHTML={{
                                            __html: DOMPurify.sanitize(lecture.body, KONFIG_SANITASI),
                                        }}
                                    />
                                )}

                                {(lecture.lecture_type === 'file' || lecture.material_url) && lecture.material_url && (
                                    <div className="rounded-xl border border-[#e6e3f1] bg-[#f5f7fa] px-5 py-4">
                                        <p className="flex items-center gap-2 text-sm font-semibold">
                                            <FileText className="h-4 w-4 text-[#2f57ef]" />
                                            {lecture.material_name ?? 'Berkas materi'}
                                        </p>
                                        <p className="mt-1 text-xs text-[#556475]">
                                            {lecture.material_downloadable
                                                ? 'Berkas ini dapat diunduh.'
                                                : 'Berkas ini hanya dapat dilihat.'}
                                        </p>
                                        <a
                                            href={lecture.material_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="mt-3 inline-flex h-10 items-center rounded-lg bg-[#2f57ef] px-4 text-sm font-bold text-white transition hover:bg-[#2443c8]"
                                        >
                                            {lecture.material_downloadable ? 'Unduh Berkas' : 'Buka Berkas'}
                                        </a>
                                    </div>
                                )}

                                {lecture.lecture_type === 'discussion' && (
                                    <p className="text-sm text-[#556475]">
                                        Ruang diskusi materi ada di bagian Diskusi di bawah.
                                    </p>
                                )}
                            </div>

                            {lecture.lecture_type !== 'quiz' && lecture.lecture_type !== 'discussion' && (
                                <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#e6e3f1] pt-4">
                                    <div>
                                        {sebelumnya && (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="text-xs"
                                                onClick={() => buka(sebelumnya.id)}
                                            >
                                                ← {sebelumnya.title.slice(0, 24)}
                                            </Button>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        {terdaftar && !selesaiSet.has(lecture.id) && (
                                            <Button
                                                size="sm"
                                                disabled={selesaiForm.processing}
                                                onClick={() =>
                                                    selesaiForm.post(
                                                        `/belajar/${course.id}/lectures/${lecture.id}/selesai`,
                                                        { preserveScroll: true },
                                                    )
                                                }
                                            >
                                                {selesaiForm.processing ? 'Menyimpan…' : 'Tandai Selesai'}
                                            </Button>
                                        )}
                                        {berikutnya && (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="text-xs"
                                                onClick={() => buka(berikutnya.id)}
                                            >
                                                {berikutnya.title.slice(0, 24)} →
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        {lecture.quiz && (
                            <BagianKuis key={lecture.id} courseId={course.id} lecture={lecture} quiz={lecture.quiz} />
                        )}

                        <BagianCatatan
                            key={lecture.id}
                            courseId={course.id}
                            lecture={lecture}
                            awal={catatan_aktif ?? ''}
                            daftar={catatan_daftar}
                        />
                    </>
                ) : (
                    <div className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-12 text-center shadow-sm">
                        <p className="text-lg font-extrabold">Belum ada materi</p>
                        <p className="mt-1.5 text-sm text-[#556475]">Kurikulum kursus ini belum memiliki materi.</p>
                    </div>
                )}

                {tugas.length > 0 && (
                    <section className="space-y-4">
                        <h2 className="text-xl font-extrabold tracking-tight">Tugas</h2>
                        {tugas.map((t) => (
                            <KartuTugas key={t.id} tugas={t} />
                        ))}
                    </section>
                )}

                <BagianPengumuman courseId={course.id} />
                <BagianDiskusi courseId={course.id} lectureId={lecture?.id ?? null} />
            </div>
        </div>
    );
}

export default Learn;
