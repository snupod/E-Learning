import { router, useForm } from '@inertiajs/react';
import DOMPurify from 'dompurify';
import {
    BookOpen,
    Check,
    CheckCircle2,
    FileText,
    Maximize2,
    MessageCircleQuestion,
    Minimize2,
    NotebookPen,
    Pause,
    Play,
    PlayCircle,
    Trophy,
    Volume2,
    VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { FlashcardDeck, type FlashcardQuestion, type FlashcardReviewItem } from '../../components/FlashcardDeck';
import { LessonYoutube } from '../../components/LessonYoutube';
import { Alert, AlertDescription } from '../../components/ui/alert';
import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/confirm-dialog';
import { unggahBerkas } from '../../lib/unggah';
import { cn, formatTanggal, formatDuration } from '../../lib/utils';
import { PenyimpanPosisi, VideoWatch } from '../../lib/video-watch';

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
    percobaan_terakhir: PercobaanTerakhir | null;
}

interface ReviewPercobaan {
    index: number;
    correct: boolean;
    correct_index: number | null;
}

/** Percobaan kuis terakhir tersimpan: skor + kunci per soal untuk pratinjau ulang. */
interface PercobaanTerakhir {
    score: number;
    passed: boolean;
    correct: number;
    total: number;
    status: string;
    review: ReviewPercobaan[];
    answers: (number | string | null)[];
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

/** Ubah tautan YouTube (watch / youtu.be / embed / shorts) menjadi URL embed, atau null jika bukan YouTube. */
function toYoutubeEmbedUrl(raw: string): string | null {
    try {
        const u = new URL(raw);
        const host = u.hostname.replace(/^www\./, '').toLowerCase();
        let id = '';
        if (host === 'youtu.be') {
            id = u.pathname.split('/').filter(Boolean)[0] ?? '';
        } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
            if (u.pathname.startsWith('/embed/') || u.pathname.startsWith('/shorts/')) {
                id = u.pathname.split('/')[2] ?? '';
            } else {
                id = u.searchParams.get('v') ?? '';
            }
        }
        return /^[\w-]{6,}$/.test(id) ? `https://www.youtube.com/embed/${id}` : null;
    } catch {
        return null;
    }
}

/** Waktu pemutar "m:ss" yang tetap menampilkan 0:00 (formatDuration(0) = ""). */
function waktuVideo(sec: number): string {
    return formatDuration(Math.max(0, Math.floor(sec || 0))) || '0:00';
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

/**
 * Ringkasan evaluasi setelah percobaan (port `EvaluationSummaryCard` lama):
 * status lulus/menunggu/kesempatan habis, statistik, aksi ulangi + lanjut,
 * dan pratinjau jawaban lewat FlashcardDeck (read-only).
 *
 * Catatan data: props halaman tidak membawa daftar review per soal (kunci
 * benar/salah), jadi pratinjau hanya menampilkan soal + jawaban siswa dan
 * kunci jawaban tidak diwarnai.
 */
function RingkasanEvaluasi({
    skor,
    judulSkor = 'Nilai Anda',
    maxSkor = 100,
    batasLulus,
    benar,
    total,
    percobaanTerpakai,
    percobaanSisa,
    maksPercobaan,
    lulus,
    menunggu = false,
    catatan,
    onUlangi,
    labelUlangi = 'Ulangi Ujian',
    onLanjut,
    onPratinjau,
}: {
    skor: number;
    judulSkor?: string;
    maxSkor?: number;
    batasLulus: number;
    benar?: number | null;
    total?: number | null;
    percobaanTerpakai: number;
    percobaanSisa: number;
    maksPercobaan: number;
    lulus: boolean;
    menunggu?: boolean;
    catatan?: string;
    onUlangi?: () => void;
    labelUlangi?: string;
    onLanjut?: () => void;
    onPratinjau?: () => void;
}) {
    if (menunggu) {
        return (
            <div className="space-y-4">
                <div className="text-center">
                    <p className="text-2xl font-extrabold text-[#2443c8]">MENUNGGU PENILAIAN</p>
                    <p className="mt-1 text-sm text-[#556475]">
                        Jawaban esai Anda sedang dinilai mentor. Nilai akan muncul di halaman Nilai setelah dikoreksi.
                    </p>
                </div>
                <Alert variant="success">
                    <AlertDescription className="font-mono text-xs">
                        JAWABAN TERKIRIM · MENUNGGU PENILAIAN MENTOR
                    </AlertDescription>
                </Alert>
                {onLanjut && (
                    <div className="flex justify-end pt-2">
                        <Button onClick={onLanjut}>Lanjut ke Materi Berikutnya →</Button>
                    </div>
                )}
            </div>
        );
    }

    const adaBenar = benar != null && total != null;
    const salah = Math.max(0, (total ?? 0) - (benar ?? 0));

    return (
        <div className="space-y-4">
            <div className="text-center">
                {lulus ? (
                    <>
                        <p className="text-2xl font-extrabold text-[#2443c8]">LULUS</p>
                        <p className="mt-1 font-mono text-xs tracking-widest text-[#556475]">EVALUASI SUDAH DIKUASAI</p>
                    </>
                ) : percobaanSisa > 0 || maksPercobaan === 0 ? (
                    <>
                        <p className="text-2xl font-extrabold text-[#b00020]">BELUM LULUS</p>
                        <p className="mt-1 font-mono text-xs tracking-widest text-[#556475]">
                            {maksPercobaan === 0
                                ? 'MASIH BISA MENGULANG — PERCOBAAN TANPA BATAS'
                                : 'NILAI BELUM MENCAPAI BATAS MINIMUM'}
                        </p>
                    </>
                ) : (
                    <>
                        <p className="text-2xl font-extrabold text-[#b00020]">KESEMPATAN HABIS</p>
                        <p className="mt-1 font-mono text-xs tracking-widest text-[#556475]">
                            {percobaanTerpakai} PERCOBAAN TERCATAT
                        </p>
                    </>
                )}
            </div>

            <Alert variant={lulus ? 'success' : 'destructive'}>
                <AlertDescription className="font-mono text-xs">
                    {adaBenar
                        ? `SKOR: ${skor}${maxSkor !== 100 ? ` / ${maxSkor}` : ''} · BENAR ${benar}/${total} ${lulus ? '· LULUS' : `· PERCOBAAN TERSISA ${percobaanSisa}`}`
                        : `${judulSkor.toUpperCase()}: ${skor} · MINIMUM ${batasLulus} ${lulus ? '· LULUS' : `· PERCOBAAN TERSISA ${percobaanSisa}`}`}
                </AlertDescription>
            </Alert>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-[#e6e3f1] bg-[#f5f7fa]/70 p-3">
                    <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                        {judulSkor}
                    </p>
                    <p
                        className={cn(
                            'mt-1 font-mono text-xl font-extrabold',
                            lulus ? 'text-emerald-600' : 'text-[#b00020]',
                        )}
                    >
                        {skor}
                        {maxSkor !== 100 && <span className="text-xs font-semibold text-[#556475]"> / {maxSkor}</span>}
                    </p>
                </div>
                <div className="rounded-lg border border-[#e6e3f1] bg-[#f5f7fa]/70 p-3">
                    <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                        Minimum Nilai
                    </p>
                    <p className="mt-1 font-mono text-xl font-extrabold text-[#192335]">{batasLulus}</p>
                </div>
                {adaBenar ? (
                    <div className="rounded-lg border border-[#e6e3f1] bg-[#f5f7fa]/70 p-3">
                        <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                            Jawaban Benar / Salah
                        </p>
                        <p className="mt-1 font-mono text-sm font-bold text-[#192335]">
                            <span className="text-emerald-600">{benar} Benar</span> ·{' '}
                            <span className="text-[#b00020]">{salah} Salah</span>
                        </p>
                    </div>
                ) : (
                    <div className="rounded-lg border border-[#e6e3f1] bg-[#f5f7fa]/70 p-3">
                        <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                            Percobaan Terpakai
                        </p>
                        <p className="mt-1 font-mono text-xl font-extrabold text-[#192335]">{percobaanTerpakai}</p>
                    </div>
                )}
                <div className="rounded-lg border border-[#e6e3f1] bg-[#f5f7fa]/70 p-3">
                    <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                        Sisa Percobaan
                    </p>
                    <p className="mt-1 font-mono text-xl font-extrabold text-[#192335]">
                        {maksPercobaan === 0 ? (
                            <span title="Percobaan tanpa batas">∞</span>
                        ) : (
                            <>
                                {percobaanSisa}
                                <span className="text-xs font-semibold text-[#556475]"> / {maksPercobaan}</span>
                            </>
                        )}
                    </p>
                </div>
            </div>

            {catatan && <p className="text-center font-mono text-[11px] text-[#556475]">{catatan}</p>}

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {onPratinjau && (
                    <Button variant="outline" onClick={onPratinjau}>
                        👁 Pratinjau Jawaban
                    </Button>
                )}
                {!lulus && (percobaanSisa > 0 || maksPercobaan === 0) && onUlangi && (
                    <Button onClick={onUlangi}>{labelUlangi}</Button>
                )}
                {onLanjut && (
                    <Button variant="violet" onClick={onLanjut}>
                        Lanjut ke Materi Berikutnya →
                    </Button>
                )}
            </div>
        </div>
    );
}

function soalKuis(q: Kuis['questions'][number]): FlashcardQuestion {
    return {
        prompt: q.prompt,
        options: q.options,
        type: q.question_type === 'essay' ? 'essay' : 'mcq',
    };
}

function BagianKuis({
    courseId,
    lecture,
    quiz,
    onLanjut,
}: {
    courseId: number;
    lecture: DetailItem;
    quiz: Kuis;
    onLanjut?: () => void;
}) {
    const [jawaban, setJawaban] = useState<(number | string)[]>(() =>
        quiz.questions.map((q) => (q.question_type === 'essay' ? '' : -1)),
    );
    const [seed, setSeed] = useState(0);
    const [setelahKirim, setSetelahKirim] = useState(false);
    const [pratinjau, setPratinjau] = useState(false);
    const form = useForm({ answers: jawaban });
    const soal = useMemo(() => quiz.questions.map(soalKuis), [quiz.questions]);
    const habis = quiz.max_attempts > 0 && quiz.attempts_left <= 0;
    const lengkap = quiz.questions.every((q, qi) => {
        const a = jawaban[qi];
        if (q.question_type === 'essay') return typeof a === 'string' && a.trim().length > 0;
        return typeof a === 'number' && a >= 0;
    });
    const adaJawaban = jawaban.some((a) => (typeof a === 'string' ? a.trim().length > 0 : a !== -1));
    const ringkasan = quiz.passed || quiz.pending_review || habis || setelahKirim;
    // Pratinjau memakai percobaan tersimpan (ada setelah redirect) supaya kunci
    // benar/salah tetap tampil; sebelum ada percobaan pakai jawaban lokal.
    const percobaan = quiz.percobaan_terakhir;
    const reviewPratinjau: FlashcardReviewItem[] | undefined = percobaan?.review.map((r) => ({
        index: r.index,
        correct: r.correct,
        correctIndex: r.correct_index ?? undefined,
    }));
    const jawabanPratinjau: (number | string | number[] | undefined)[] = percobaan
        ? percobaan.answers.map((a) => a ?? undefined)
        : jawaban;

    const kirim = () => {
        form.setData('answers', jawaban);
        form.post(`/belajar/${courseId}/lectures/${lecture.id}/quiz-attempt`, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => setSetelahKirim(true),
        });
    };

    const ulangi = () => {
        setSetelahKirim(false);
        setPratinjau(false);
        setJawaban(quiz.questions.map((q) => (q.question_type === 'essay' ? '' : -1)));
        setSeed((s) => s + 1);
    };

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

            {ringkasan ? (
                <div className="mt-5">
                    {pratinjau ? (
                        <div className="space-y-4">
                            <FlashcardDeck
                                questions={soal}
                                answers={jawabanPratinjau}
                                nameKey={`pratinjau-kuis-${lecture.id}`}
                                review={reviewPratinjau}
                                readOnly
                            />
                            <div className="flex justify-center">
                                <Button variant="outline" className="text-xs" onClick={() => setPratinjau(false)}>
                                    ← Kembali ke Ringkasan
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <RingkasanEvaluasi
                            skor={percobaan?.score ?? quiz.best_score ?? 0}
                            judulSkor={percobaan ? 'Nilai Percobaan Terakhir' : 'Nilai Terbaik'}
                            batasLulus={quiz.pass_score}
                            percobaanTerpakai={quiz.attempts_used}
                            percobaanSisa={quiz.attempts_left}
                            maksPercobaan={quiz.max_attempts}
                            lulus={quiz.passed}
                            menunggu={quiz.pending_review}
                            catatan={quiz.essay_count > 0 ? `${quiz.essay_count} soal esai dinilai mentor.` : undefined}
                            onUlangi={ulangi}
                            onLanjut={onLanjut}
                            onPratinjau={percobaan || adaJawaban ? () => setPratinjau(true) : undefined}
                        />
                    )}
                </div>
            ) : (
                <>
                    <div className="mt-5">
                        <FlashcardDeck
                            key={`kuis-${lecture.id}-${seed}`}
                            questions={soal}
                            answers={jawaban}
                            nameKey={`kuis-${lecture.id}`}
                            shuffleSeed={seed}
                            onAnswer={(qi, v) => {
                                if (Array.isArray(v)) return;
                                setJawaban((prev) => {
                                    const next = [...prev];
                                    next[qi] = v;
                                    return next;
                                });
                            }}
                        />
                    </div>
                    <Button className="mt-5" disabled={habis || form.processing || !lengkap} onClick={kirim}>
                        {habis ? 'Percobaan habis' : form.processing ? 'Menilai…' : 'Kirim Jawaban'}
                    </Button>
                    {!lengkap && (
                        <p className="mt-2 font-mono text-[10px] text-[#556475]">
                            Jawab semua pertanyaan untuk mengirim.
                        </p>
                    )}
                </>
            )}
            {form.errors.answers && <p className="mt-3 text-sm font-semibold text-[#b00020]">{form.errors.answers}</p>}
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

function soalTugas(q: Tugas['questions'][number]): FlashcardQuestion {
    return { prompt: q.prompt, options: q.options, multi: q.is_multi };
}

function KartuTugas({ tugas }: { tugas: Tugas }) {
    const isMcq = tugas.assignment_type === 'mcq';
    const [jawaban, setJawaban] = useState<(number | number[])[]>(() =>
        tugas.questions.map((q) => (q.is_multi ? [] : -1)),
    );
    const [seed, setSeed] = useState(0);
    const [ulang, setUlang] = useState(false);
    const [pratinjau, setPratinjau] = useState(false);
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
    const soal = useMemo(() => tugas.questions.map(soalTugas), [tugas.questions]);
    const sub = tugas.my_submission;
    const maksPercobaan = tugas.max_attempts ?? 3;
    const sisaPercobaan = sub?.attempts_left ?? (sub ? Math.max(0, maksPercobaan - 1) : maksPercobaan);
    const lulus = sub?.passed ?? (sub?.status === 'graded' && (sub.score ?? 0) >= (tugas.pass_score ?? 70));
    const menunggu = Boolean(sub) && sub?.status !== 'graded';
    const lengkap = tugas.questions.every((q, i) => {
        const a = jawaban[i];
        return q.is_multi ? Array.isArray(a) && a.length > 0 : typeof a === 'number' && a >= 0;
    });
    const ringkasan = isMcq && Boolean(sub) && !ulang;
    const adaJawaban = jawaban.some((a) => (Array.isArray(a) ? a.length > 0 : a !== -1));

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
        form.post(`/belajar/tugas/${tugas.id}/kumpul`, {
            preserveScroll: true,
            preserveState: isMcq,
            onSuccess: () => setUlang(false),
        });
    };

    const mulaiUlang = () => {
        setUlang(true);
        setPratinjau(false);
        setJawaban(tugas.questions.map((q) => (q.is_multi ? [] : -1)));
        setSeed((s) => s + 1);
    };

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

            {sub && !isMcq && (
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

            {isMcq &&
                (ringkasan ? (
                    <div className="mt-4">
                        {pratinjau ? (
                            <div className="space-y-4">
                                <FlashcardDeck
                                    questions={soal}
                                    answers={jawaban}
                                    nameKey={`pratinjau-tugas-${tugas.id}`}
                                    readOnly
                                />
                                <div className="flex justify-center">
                                    <Button variant="outline" className="text-xs" onClick={() => setPratinjau(false)}>
                                        ← Kembali ke Ringkasan
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <RingkasanEvaluasi
                                skor={sub?.score ?? 0}
                                maxSkor={tugas.max_score}
                                batasLulus={tugas.pass_score ?? 70}
                                benar={sub?.correct}
                                total={sub?.total}
                                percobaanTerpakai={Math.max(0, maksPercobaan - sisaPercobaan)}
                                percobaanSisa={sisaPercobaan}
                                maksPercobaan={maksPercobaan}
                                lulus={lulus}
                                menunggu={menunggu}
                                labelUlangi="Ulangi Tugas"
                                onUlangi={mulaiUlang}
                                onPratinjau={adaJawaban ? () => setPratinjau(true) : undefined}
                            />
                        )}
                    </div>
                ) : tugas.questions.length > 0 ? (
                    <div className="mt-4 space-y-3">
                        <FlashcardDeck
                            key={`tugas-${tugas.id}-${seed}`}
                            questions={soal}
                            answers={jawaban}
                            nameKey={`tugas-${tugas.id}`}
                            shuffleSeed={seed}
                            onAnswer={(qi, v) => {
                                setJawaban((prev) => {
                                    const next = [...prev];
                                    next[qi] = v as number | number[];
                                    return next;
                                });
                            }}
                            onSubmit={kirim}
                            submitDisabled={form.processing || !lengkap}
                        />
                        {!lengkap && (
                            <p className="font-mono text-[10px] text-[#556475]">
                                Jawab semua pertanyaan untuk mengirim.
                            </p>
                        )}
                        {form.errors.answers && (
                            <p className="text-sm font-semibold text-[#b00020]">{form.errors.answers}</p>
                        )}
                    </div>
                ) : null)}

            {!isMcq && (
                <textarea
                    className={`${BERKAS_KELAS} mt-4`}
                    rows={4}
                    value={teks}
                    onChange={(e) => setTeks(e.target.value)}
                    placeholder="Tulis jawaban tugas Anda di sini…"
                />
            )}

            {!ringkasan && (
                <>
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

                    {form.errors.text && (
                        <p className="mt-2 text-sm font-semibold text-[#b00020]">{form.errors.text}</p>
                    )}
                    {(!isMcq || tugas.questions.length === 0) && (
                        <Button className="mt-4" size="sm" disabled={form.processing || mengunggah} onClick={kirim}>
                            {form.processing ? 'Mengirim…' : sub ? 'Perbarui Jawaban Tugas' : 'Kirim Tugas'}
                        </Button>
                    )}
                </>
            )}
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

// ---------------------------------------------------------------------------
// Pemutar video: berkas (kontrol sendiri) + YouTube (LessonYoutube)
// ---------------------------------------------------------------------------

/** Antrean simpan posisi untuk satu materi lewat endpoint posisi yang ada. */
function penyimpanPosisi(courseId: number, lectureId: number): PenyimpanPosisi {
    return new PenyimpanPosisi((posisi, durasi, selesai) =>
        jSon(`/api/enrollments/${courseId}/lectures/${lectureId}/position`, {
            method: 'POST',
            body: JSON.stringify({ position_sec: posisi, duration_sec: durasi, finished: selesai }),
        }),
    );
}

/**
 * Pemutar video berkas dengan bilah kontrol sendiri (port Learn lama):
 * kecepatan selalu 1×, lompatan waktu ditolak selama materi belum selesai,
 * dan posisi disimpan lewat endpoint posisi yang sama (maks tiap 10 detik).
 * Server tetap otoritatif — klien hanya melaporkan posisi yang wajar dan
 * tidak pernah menandai materi selesai sendiri.
 */
function PemutarVideo({
    courseId,
    lecture,
    positionAwal,
    sudahSelesai,
}: {
    courseId: number;
    lecture: DetailItem;
    positionAwal: number;
    sudahSelesai: boolean;
}) {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const wrapRef = useRef<HTMLDivElement | null>(null);
    const watchRef = useRef(new VideoWatch());
    const penyimpan = useMemo(() => penyimpanPosisi(courseId, lecture.id), [courseId, lecture.id]);
    const [bermain, setBermain] = useState(false);
    const [bisu, setBisu] = useState(false);
    const [waktu, setWaktu] = useState(positionAwal);
    const [durasi, setDurasi] = useState(lecture.duration_sec);
    const [teksCC, setTeksCC] = useState(false);
    const [layarPenuh, setLayarPenuh] = useState(false);
    /** Sudah tuntas di server: boleh lewati waktu (paritas frontend lama). */
    const bolehLewat = sudahSelesai;

    useEffect(() => {
        const ubah = () => setLayarPenuh(Boolean(document.fullscreenElement));
        document.addEventListener('fullscreenchange', ubah);
        return () => document.removeEventListener('fullscreenchange', ubah);
    }, []);

    const putarJeda = () => {
        const v = videoRef.current;
        if (!v) return;
        if (v.paused) {
            if (v.ended) {
                watchRef.current = new VideoWatch();
                penyimpan.reset();
                v.currentTime = 0;
                penyimpan.simpan(0, v.duration);
            }
            void v.play().catch(() => undefined);
        } else {
            v.pause();
        }
    };

    const toggleBisu = () => {
        const v = videoRef.current;
        if (v) v.muted = !v.muted;
        setBisu((b) => !b);
    };

    const toggleLayarPenuh = () => {
        if (!document.fullscreenElement) {
            void wrapRef.current?.requestFullscreen?.().catch(() => undefined);
        } else {
            void document.exitFullscreen?.().catch(() => undefined);
        }
    };

    const rasio = durasi > 0 ? Math.min(100, Math.round((waktu / durasi) * 100)) : 0;

    return (
        <div ref={wrapRef} className="overflow-hidden rounded-xl border border-[#e6e3f1] bg-[#f5f7fa]">
            <div className="relative bg-black">
                <video
                    ref={videoRef}
                    src={lecture.video_url ?? undefined}
                    playsInline
                    disablePictureInPicture
                    className="aspect-video max-h-[68vh] w-full bg-black"
                    onPlay={() => {
                        watchRef.current.playing();
                        setBermain(true);
                    }}
                    onPause={() => setBermain(false)}
                    onLoadedMetadata={(e) => {
                        const el = e.currentTarget;
                        const mulai = positionAwal > 0 && positionAwal < el.duration - 2 ? Math.floor(positionAwal) : 0;
                        watchRef.current = new VideoWatch();
                        watchRef.current.position = mulai;
                        penyimpan.reset(mulai > 0 ? mulai : -1);
                        el.currentTime = mulai;
                        el.defaultPlaybackRate = 1;
                        el.playbackRate = 1;
                        setWaktu(mulai);
                        setDurasi(el.duration || 0);
                        // Posisi 0 memulai jam tonton server; resume tidak mengulanginya.
                        if (mulai === 0) penyimpan.simpan(0, el.duration);
                    }}
                    onRateChange={(e) => {
                        // Paritas lama: pemutaran selalu kecepatan normal.
                        if (e.currentTarget.playbackRate !== 1) e.currentTarget.playbackRate = 1;
                    }}
                    onSeeking={(e) => {
                        const el = e.currentTarget;
                        if (!bolehLewat && Math.abs(el.currentTime - watchRef.current.position) > 0.05) {
                            el.currentTime = watchRef.current.position;
                        }
                    }}
                    onTimeUpdate={(e) => {
                        const el = e.currentTarget;
                        if (el.seeking) return;
                        const watch = watchRef.current;
                        if (!bolehLewat && !watch.update(el.currentTime, !el.paused || el.ended)) {
                            el.currentTime = watch.position;
                            return;
                        }
                        setWaktu(el.currentTime);
                        setDurasi(el.duration || 0);
                        penyimpan.simpan(el.currentTime, el.duration);
                    }}
                    onEnded={(e) => {
                        setBermain(false);
                        const el = e.currentTarget;
                        const watch = watchRef.current;
                        if (bolehLewat || (watch.update(el.currentTime, true) && watch.finished(el.duration))) {
                            penyimpan.simpan(el.currentTime, el.duration, true);
                        } else {
                            el.currentTime = watch.position;
                        }
                    }}
                />
                {!bermain && (
                    <button
                        type="button"
                        aria-label="Putar materi"
                        onClick={putarJeda}
                        className="absolute top-1/2 left-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-[#192335] shadow-2xl transition hover:scale-105"
                    >
                        <Play className="ml-0.5 h-7 w-7 fill-current" />
                    </button>
                )}
                {teksCC && (
                    <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded bg-black/80 px-3 py-1 text-center text-xs text-white">
                        {lecture.title} — Subtitle otomatis aktif
                    </div>
                )}
            </div>

            {/* Progres pemutaran dan kontrol tanpa percepatan atau lompat waktu. */}
            <div className="px-3 pt-2 pb-2.5 sm:px-5">
                {bolehLewat && (
                    <input
                        type="range"
                        aria-label="Posisi video"
                        min={0}
                        max={durasi || 0}
                        step={0.1}
                        value={waktu}
                        onChange={(e) => {
                            if (videoRef.current) videoRef.current.currentTime = Number(e.target.value);
                        }}
                        className="mb-2 w-full"
                    />
                )}
                <div className="mb-2 h-1 w-full overflow-hidden rounded-full bg-[#d4dced]">
                    <div
                        className="h-full rounded-full bg-[#2f57ef] transition-all"
                        style={{ width: `${bolehLewat ? 100 : rasio}%` }}
                    />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#33415c]">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <button
                            type="button"
                            aria-label={bermain ? 'Jeda video' : 'Putar video'}
                            onClick={putarJeda}
                            className="rounded p-1.5 hover:bg-[#e6e3f1]"
                        >
                            {bermain ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                        </button>
                        <span className="text-[11px] text-[#556475]">
                            {bolehLewat ? '1× · Video selesai, boleh lewati waktu' : '1× · Tonton sampai selesai'}
                        </span>
                        <span className="font-mono text-[11px] text-[#556475]">
                            {waktuVideo(waktu)} / {waktuVideo(durasi || lecture.duration_sec)}
                        </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            aria-label="Suara"
                            onClick={toggleBisu}
                            className="rounded p-1.5 hover:bg-[#e6e3f1]"
                        >
                            {bisu ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                        </button>
                        <button
                            type="button"
                            onClick={() => setTeksCC((v) => !v)}
                            className={
                                teksCC
                                    ? 'rounded bg-[#2f57ef] px-2 py-1 font-mono text-[11px] text-white transition'
                                    : 'rounded px-2 py-1 font-mono text-[11px] text-[#556475] transition hover:bg-[#e6e3f1]'
                            }
                        >
                            CC
                        </button>
                        <button
                            type="button"
                            aria-label="Layar penuh"
                            onClick={toggleLayarPenuh}
                            className="rounded p-1.5 hover:bg-[#e6e3f1]"
                        >
                            {layarPenuh ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

/** YouTube: LessonYoutube (iframe API) + simpan posisi lewat endpoint yang sama. */
function PemutarYoutube({
    courseId,
    lecture,
    positionAwal,
    sudahSelesai,
}: {
    courseId: number;
    lecture: DetailItem;
    positionAwal: number;
    sudahSelesai: boolean;
}) {
    const embed = toYoutubeEmbedUrl(lecture.video_key ?? lecture.video_url ?? '');
    const penyimpan = useMemo(() => {
        const antre = penyimpanPosisi(courseId, lecture.id);
        // Posisi tersimpan tidak perlu dikirim ulang saat pemutar siap.
        antre.reset(positionAwal > 0 ? Math.floor(positionAwal) : -1);
        return antre;
    }, [courseId, lecture.id, positionAwal]);
    if (!embed) return null;
    return (
        <LessonYoutube
            url={embed}
            title={lecture.title}
            startAt={positionAwal}
            allowSeeking={sudahSelesai}
            onProgress={(posisi, durasi) => penyimpan.simpan(posisi, durasi)}
            onFinished={(posisi, durasi) => penyimpan.simpan(posisi, durasi, true)}
        />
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
                {!terdaftar && (
                    <div className="rounded-[12px] border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800">
                        Mode pratinjau: Anda melihat kursus sebagai siswa (tanpa pendaftaran). Progres &amp; kuis penuh
                        dinonaktifkan.
                    </div>
                )}
                {progres.percent >= 100 && <BannerSertifikat courseId={course.id} />}
                {lecture ? (
                    <>
                        <div className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-6 shadow-sm">
                            <p className="font-mono text-[10px] font-bold tracking-widest text-[#556475] uppercase">
                                {(
                                    {
                                        article: 'Artikel',
                                        video: 'Video',
                                        quiz: 'Kuis',
                                        file: 'Dokumen',
                                        discussion: 'Diskusi',
                                    } as Record<string, string>
                                )[lecture.lecture_type] ?? lecture.lecture_type}
                                {lecture.duration_sec > 0 ? ` · ${formatDuration(lecture.duration_sec)}` : ''}
                            </p>
                            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">{lecture.title}</h2>

                            <div className="mt-5">
                                {lecture.lecture_type === 'video' &&
                                    (toYoutubeEmbedUrl(lecture.video_key ?? lecture.video_url ?? '') ? (
                                        <PemutarYoutube
                                            key={lecture.id}
                                            courseId={course.id}
                                            lecture={lecture}
                                            positionAwal={positions[lecture.id] ?? 0}
                                            sudahSelesai={selesaiSet.has(lecture.id)}
                                        />
                                    ) : lecture.video_url ? (
                                        <PemutarVideo
                                            key={lecture.id}
                                            courseId={course.id}
                                            lecture={lecture}
                                            positionAwal={positions[lecture.id] ?? 0}
                                            sudahSelesai={selesaiSet.has(lecture.id)}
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
                                        {/* Pratinjau inline seperti halaman lama; toolbar bawaan
                                            viewer disembunyikan bila unduhan dinonaktifkan. */}
                                        <iframe
                                            src={`${lecture.material_url}#toolbar=0&navpanes=0&scrollbar=1`}
                                            title={lecture.material_name ?? 'Pratinjau materi'}
                                            onContextMenu={
                                                lecture.material_downloadable ? undefined : (e) => e.preventDefault()
                                            }
                                            className="mt-3 h-[60vh] w-full rounded-lg border border-[#e6e3f1] bg-white"
                                        />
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
                                        {terdaftar &&
                                            !selesaiSet.has(lecture.id) &&
                                            lecture.lecture_type !== 'quiz' &&
                                            lecture.lecture_type !== 'video' && (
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
                            <BagianKuis
                                key={lecture.id}
                                courseId={course.id}
                                lecture={lecture}
                                quiz={lecture.quiz}
                                onLanjut={berikutnya ? () => buka(berikutnya.id) : undefined}
                            />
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
