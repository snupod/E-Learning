import { router, useForm } from '@inertiajs/react';
import { MessageCircleQuestion } from 'lucide-react';
import { useState } from 'react';

import { Button } from '../../components/ui/button';
import { formatTanggal } from '../../lib/utils';

interface Belum {
    id: number;
    course_id: number;
    course_title: string;
    lecture_id: number | null;
    lecture_title: string | null;
    body: string;
    created_at: string;
    author_name: string;
    author_role: string;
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
    course_id: number;
    lecture_id: number | null;
    body: string;
    created_at: string;
    author_name: string;
    author_role: string;
    replies: Balasan[];
}

const BERKAS_KELAS =
    'w-full min-w-0 rounded-lg border border-[#d4dced] bg-white px-3.5 py-2.5 text-[15px] transition outline-none placeholder:text-[#556475] hover:border-[#2f57ef] focus:border-[#2f57ef] focus:ring-2 focus:ring-[#2f57ef]/40';

function FormulirBalasan({ threadId }: { threadId: number }) {
    const form = useForm({ body: '', parent_reply_id: null as number | null });
    return (
        <div className="mt-3 flex gap-2">
            <textarea
                className={BERKAS_KELAS}
                rows={2}
                value={form.data.body}
                onChange={(e) => form.setData('body', e.target.value)}
                placeholder="Tulis balasan sebagai mentor…"
            />
            <Button
                size="sm"
                disabled={form.processing || form.data.body.trim().length < 2}
                onClick={() => form.post(`/mentor/tanya-jawab/${threadId}/balasan`, { preserveScroll: true })}
            >
                {form.processing ? 'Mengirim…' : 'Kirim Balasan'}
            </Button>
        </div>
    );
}

export default function TanyaJawab({
    belum,
    total_belum,
    threads,
    course_id,
    course_title,
}: {
    belum: Belum[];
    total_belum: number;
    threads: Thread[];
    course_id: number | null;
    course_title: string | null;
}) {
    const [membalasId, setMembalasId] = useState<number | null>(null);

    const perKursus = new Map<number, { title: string; jumlah: number }>();
    for (const b of belum) {
        const kini = perKursus.get(b.course_id) ?? { title: b.course_title, jumlah: 0 };
        kini.jumlah += 1;
        perKursus.set(b.course_id, kini);
    }

    return (
        <div className="mx-auto w-full max-w-6xl px-4 py-10">
            <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-3xl font-extrabold tracking-tight">Tanya Jawab</h1>
                {total_belum > 0 && (
                    <span className="rounded-full bg-[#2f57ef] px-3 py-1 font-mono text-[11px] font-bold text-white">
                        {total_belum} belum dijawab
                    </span>
                )}
            </div>

            {course_id == null ? (
                <div className="mt-8 rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
                    <div className="border-b border-[#e6e3f1] px-6 py-4">
                        <h2 className="font-extrabold">Daftar Kursus</h2>
                        <p className="font-mono text-[11px] text-[#556475]">
                            {perKursus.size} kursus dengan pertanyaan belum dijawab
                        </p>
                    </div>
                    {perKursus.size === 0 ? (
                        <p className="px-6 py-10 text-center font-mono text-xs text-[#556475]">
                            <MessageCircleQuestion className="mx-auto mb-3 h-8 w-8 text-[#2f57ef]" />
                            Tidak ada pertanyaan yang belum dijawab. Kerja bagus!
                        </p>
                    ) : (
                        <ul className="divide-y divide-[#e6e3f1]">
                            {[...perKursus.entries()].map(([id, info]) => (
                                <li key={id} className="flex items-center justify-between gap-3 px-6 py-4">
                                    <span className="min-w-0">
                                        <span className="block truncate font-semibold">{info.title}</span>
                                        <span className="font-mono text-[11px] text-[#556475]">
                                            {info.jumlah} pertanyaan belum dijawab
                                        </span>
                                    </span>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="text-xs"
                                        onClick={() => router.get('/mentor/tanya-jawab', { course: id })}
                                    >
                                        Detail
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            ) : (
                <>
                    <div className="mt-6 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <h2 className="truncate text-lg font-extrabold">{course_title ?? `Kursus ${course_id}`}</h2>
                            <p className="font-mono text-[11px] text-[#556475]">{threads.length} thread diskusi</p>
                        </div>
                        <Button
                            size="sm"
                            variant="outline"
                            className="text-xs"
                            onClick={() => router.get('/mentor/tanya-jawab')}
                        >
                            ← Kembali ke daftar kursus
                        </Button>
                    </div>

                    <div className="mt-6 space-y-4">
                        {threads.length === 0 ? (
                            <p className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-10 text-center font-mono text-xs text-[#556475]">
                                Belum ada diskusi pada kursus ini.
                            </p>
                        ) : (
                            threads.map((t) => (
                                <article
                                    key={t.id}
                                    className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-5 shadow-sm"
                                >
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

                                    {membalasId === t.id ? (
                                        <FormulirBalasan threadId={t.id} />
                                    ) : (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="mt-3 text-xs"
                                            onClick={() => setMembalasId(t.id)}
                                        >
                                            Balas sebagai mentor
                                        </Button>
                                    )}
                                </article>
                            ))
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
