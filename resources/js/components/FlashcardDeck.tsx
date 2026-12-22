import { type ReactNode, useMemo, useState } from 'react';

import { cn } from '../lib/utils';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';

/** Satu soal kartu: kuis materi atau tugas pilihan ganda. */
export interface FlashcardQuestion {
    prompt: string;
    options?: string[] | null;
    type?: 'mcq' | 'essay';
    /** true = pilihan ganda kompleks: beberapa jawaban benar (jawaban siswa array). */
    multi?: boolean;
}

export interface FlashcardReviewItem {
    index: number;
    correct: boolean;
    correctIndex?: number;
    /** Kunci jamak (soal multi-jawaban) — hanya bila kunci boleh ditampilkan. */
    answerIndexes?: number[];
}

function shuffleOrder(n: number): number[] {
    const arr = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

/**
 * Port `FlashcardDeck` dari apps/web lama: kuis gaya flashcard, satu kartu soal
 * + kotak nomor kecil di samping.
 *
 * Mode `review`: kotak hijau/merah, kunci jawaban tampil di bawah soal bila
 * diizinkan. Urutan opsi diacak setiap `shuffleSeed` berganti (Coba Lagi).
 */
export function FlashcardDeck({
    questions,
    answers,
    onAnswer,
    nameKey,
    shuffleSeed = 0,
    review,
    sideActions,
    onSubmit,
    submitLabel,
    submitDisabled,
    readOnly = false,
}: {
    questions: FlashcardQuestion[];
    answers: Array<number | string | number[] | undefined>;
    onAnswer?: (qi: number, value: number | string | number[]) => void;
    nameKey: string;
    shuffleSeed?: number;
    review?: FlashcardReviewItem[];
    sideActions?: ReactNode;
    /** Saat diisi: soal terakhir menampilkan tombol kirim menggantikan "Berikutnya". */
    onSubmit?: () => void;
    submitLabel?: string;
    submitDisabled?: boolean;
    readOnly?: boolean;
}) {
    const [current, setCurrent] = useState(0);
    const reviewAktif = Boolean(review);
    const orders = useMemo(
        () =>
            questions.map((q) =>
                reviewAktif ? (q.options ?? []).map((_, i) => i) : shuffleOrder((q.options ?? []).length),
            ),
        [questions, shuffleSeed, reviewAktif],
    );
    const q = questions[current];
    if (!q) return null;
    const r = review?.find((x) => x.index === current);
    const answer = answers[current];
    const isEssay = q.type === 'essay';
    const isMulti = q.multi === true;
    const multiPicked = Array.isArray(answer) ? answer : [];
    const correctTexts = r
        ? r.answerIndexes
            ? r.answerIndexes.map((i) => (q.options ?? [])[i]).filter(Boolean)
            : typeof r.correctIndex === 'number'
              ? [(q.options ?? [])[r.correctIndex]]
              : []
        : [];
    const correctText =
        correctTexts.length === 1 ? correctTexts[0] : correctTexts.length > 1 ? correctTexts.join(', ') : undefined;

    return (
        <div className="flex flex-col gap-4 sm:flex-row">
            <div className="min-w-0 flex-1 rounded-xl border border-[#d4dced] bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#556475] uppercase">
                        Soal {current + 1} dari {questions.length}
                        {isEssay ? ' · esai' : ''}
                    </span>
                    {r && (
                        <span
                            className={cn(
                                'font-mono text-[11px] font-bold',
                                r.correct ? 'text-emerald-600' : 'text-[#b00020]',
                            )}
                        >
                            {r.correct ? '✓ Benar' : '✗ Salah'}
                        </span>
                    )}
                </div>
                <p className="text-base leading-snug font-semibold text-[#192335]">{q.prompt}</p>
                <div className="mt-4">
                    {isEssay ? (
                        <Textarea
                            rows={4}
                            placeholder="Tulis jawaban esai Anda di sini…"
                            disabled={reviewAktif || readOnly}
                            value={typeof answer === 'string' ? answer : ''}
                            onChange={(e) => {
                                if (readOnly) return;
                                onAnswer?.(current, e.target.value);
                            }}
                        />
                    ) : (
                        <div className="space-y-1.5">
                            {isMulti && <p className="mb-2 text-xs text-[#556475]">Pilih semua jawaban yang benar.</p>}
                            {(orders[current] ?? []).map((oi) => {
                                const opt = (q.options ?? [])[oi];
                                const picked = isMulti ? multiPicked.includes(oi) : answer === oi;
                                const isKey = r
                                    ? r.answerIndexes
                                        ? r.answerIndexes.includes(oi)
                                        : r.correctIndex === oi
                                    : false;
                                return (
                                    <label
                                        key={oi}
                                        className={cn(
                                            'flex items-center gap-2 rounded-lg border px-3 py-2 text-sm',
                                            reviewAktif || readOnly
                                                ? 'cursor-default'
                                                : 'cursor-pointer hover:border-[#2f57ef]',
                                            !reviewAktif &&
                                                'border-[#e6e3f1] has-[:checked]:border-[#2f57ef] has-[:checked]:bg-[#2f57ef]/10',
                                            reviewAktif &&
                                                picked &&
                                                r?.correct &&
                                                'border-emerald-500 bg-emerald-500/10',
                                            reviewAktif && picked && !r?.correct && 'border-red-500 bg-red-500/10',
                                            reviewAktif && isKey && !picked && 'border-emerald-500',
                                            reviewAktif && !picked && !isKey && 'border-[#e6e3f1]',
                                        )}
                                    >
                                        <input
                                            type={isMulti ? 'checkbox' : 'radio'}
                                            name={isMulti ? undefined : `${nameKey}-${current}`}
                                            disabled={reviewAktif || readOnly}
                                            checked={picked}
                                            onChange={() => {
                                                if (readOnly || !onAnswer) return;
                                                if (isMulti) {
                                                    const next = multiPicked.includes(oi)
                                                        ? multiPicked.filter((v) => v !== oi)
                                                        : [...multiPicked, oi];
                                                    onAnswer(current, next);
                                                } else {
                                                    onAnswer(current, oi);
                                                }
                                            }}
                                        />
                                        <span>{opt}</span>
                                    </label>
                                );
                            })}
                            {isMulti && !reviewAktif && (
                                <p className="font-mono text-[10px] text-[#556475]">
                                    Pilih semua jawaban yang benar — bisa lebih dari satu.
                                </p>
                            )}
                        </div>
                    )}
                </div>
                {correctText !== undefined && (
                    <p className="mt-3 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm font-medium text-emerald-700">
                        Jawaban benar: {correctText}
                    </p>
                )}
                <div className="mt-4 flex items-center justify-between gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        className="text-xs"
                        disabled={current === 0}
                        onClick={() => setCurrent((c) => Math.max(0, c - 1))}
                    >
                        ← Sebelumnya
                    </Button>
                    {current === questions.length - 1 && onSubmit ? (
                        <Button size="sm" className="text-xs" onClick={onSubmit} disabled={submitDisabled}>
                            {submitLabel ?? 'Kirim Jawaban Tugas'}
                        </Button>
                    ) : (
                        <Button
                            variant="outline"
                            size="sm"
                            className="text-xs"
                            disabled={current >= questions.length - 1}
                            onClick={() => setCurrent((c) => Math.min(questions.length - 1, c + 1))}
                        >
                            Berikutnya →
                        </Button>
                    )}
                </div>
            </div>
            <div className="flex flex-col justify-between gap-3 sm:w-44 sm:shrink-0">
                <div className="flex flex-wrap content-start gap-1.5">
                    {questions.map((_, i) => {
                        const item = review?.find((x) => x.index === i);
                        const ans = answers[i];
                        const answered = Array.isArray(ans)
                            ? ans.length > 0
                            : typeof ans === 'number'
                              ? ans >= 0
                              : typeof ans === 'string'
                                ? ans.trim().length > 0
                                : false;
                        return (
                            <button
                                key={i}
                                type="button"
                                aria-label={
                                    reviewAktif
                                        ? `Soal ${i + 1} ${item ? (item.correct ? 'benar' : 'salah') : 'esai'}`
                                        : `Ke soal ${i + 1}`
                                }
                                onClick={() => setCurrent(i)}
                                className={cn(
                                    'grid h-7 w-7 place-items-center rounded border font-mono text-[11px] font-bold transition',
                                    reviewAktif
                                        ? item
                                            ? item.correct
                                                ? 'border-emerald-600 bg-emerald-500 text-white'
                                                : 'border-red-600 bg-red-500 text-white'
                                            : 'border-[#d4dced] text-[#556475]'
                                        : answered
                                          ? 'border-[#2f57ef] bg-[#2f57ef]/15 text-[#2443c8]'
                                          : 'border-[#d4dced] text-[#556475]',
                                    i === current && 'ring-2 ring-[#2f57ef] ring-offset-1',
                                )}
                            >
                                {i + 1}
                            </button>
                        );
                    })}
                </div>
                {sideActions && <div className="flex flex-col gap-2">{sideActions}</div>}
            </div>
        </div>
    );
}
