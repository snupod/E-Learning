import { useForm } from '@inertiajs/react';
import { useState } from 'react';

import { Button } from '../../components/ui/button';
import { toast } from '../../lib/toast';
import { formatTanggal } from '../../lib/utils';

interface Ulasan {
    id: number;
    course_id: number;
    user_id: number;
    rating: number;
    review: string | null;
    created_at: string;
    author_name: string;
    mentor_reply: string | null;
    replied_at: string | null;
    course_title?: string | null;
    course_slug?: string | null;
}

const BERKAS_KELAS =
    'w-full min-w-0 rounded-lg border border-[#d4dced] bg-white px-3.5 py-2.5 text-[15px] transition outline-none placeholder:text-[#556475] hover:border-[#2f57ef] focus:border-[#2f57ef] focus:ring-2 focus:ring-[#2f57ef]/40';

function Bintang({ rating }: { rating: number }) {
    return (
        <span className="font-mono text-sm" aria-label={`Rating ${rating} dari 5`}>
            <span className="text-[#f5a623]">{'★'.repeat(rating)}</span>
            <span className="text-[#d4dced]">{'★'.repeat(Math.max(0, 5 - rating))}</span>
        </span>
    );
}

function FormulirBalasan({ ulasanId, selesai }: { ulasanId: number; selesai: () => void }) {
    const form = useForm({ reply: '' });
    return (
        <div className="mt-3 space-y-2">
            <textarea
                className={BERKAS_KELAS}
                rows={2}
                value={form.data.reply}
                onChange={(e) => form.setData('reply', e.target.value)}
                placeholder="Tulis balasan…"
            />
            {form.errors.reply && <p className="text-sm font-semibold text-[#b00020]">{form.errors.reply}</p>}
            <div className="flex gap-2">
                <Button
                    size="sm"
                    className="text-xs"
                    disabled={form.processing || form.data.reply.trim().length < 2}
                    onClick={() =>
                        form.post(`/mentor/ulasan/${ulasanId}/balas`, {
                            preserveScroll: true,
                            onSuccess: () => {
                                toast.success('Balasan terkirim.');
                                selesai();
                            },
                        })
                    }
                >
                    {form.processing ? 'Mengirim…' : 'Kirim Balasan'}
                </Button>
                <Button size="sm" variant="ghost" className="text-xs" onClick={selesai}>
                    Batal
                </Button>
            </div>
        </div>
    );
}

export default function Ulasan({ ulasan, total }: { ulasan: Ulasan[]; total: number }) {
    const [membalasId, setMembalasId] = useState<number | null>(null);

    const perKursus = new Map<number, { title: string; items: Ulasan[] }>();
    for (const u of ulasan) {
        const kini = perKursus.get(u.course_id) ?? { title: u.course_title ?? 'Kursus', items: [] };
        kini.items.push(u);
        perKursus.set(u.course_id, kini);
    }

    return (
        <div className="mx-auto w-full max-w-6xl px-4 py-10">
            <h1 className="text-3xl font-extrabold tracking-tight">Ulasan</h1>
            <p className="mt-1 font-mono text-[11px] text-[#556475]">{total} ulasan pada kursus Anda</p>

            {perKursus.size === 0 ? (
                <p className="mt-8 rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-10 text-center font-mono text-xs text-[#556475]">
                    Belum ada ulasan untuk kursus Anda.
                </p>
            ) : (
                <div className="mt-8 space-y-8">
                    {[...perKursus.entries()].map(([courseId, grup]) => (
                        <section key={courseId}>
                            <h2 className="text-lg font-extrabold">{grup.title}</h2>
                            <p className="font-mono text-[11px] text-[#556475]">
                                {grup.items.length} ulasan ditampilkan
                            </p>
                            <div className="mt-3 space-y-4">
                                {grup.items.map((u) => (
                                    <article
                                        key={u.id}
                                        className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-5 shadow-sm"
                                    >
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-sm font-bold">{u.author_name}</span>
                                            <Bintang rating={u.rating} />
                                            <span className="ml-auto font-mono text-[10px] text-[#556475]">
                                                {formatTanggal(u.created_at)}
                                            </span>
                                        </div>
                                        {u.review && <p className="mt-2 text-sm whitespace-pre-line">{u.review}</p>}

                                        {u.mentor_reply ? (
                                            <div className="mt-3 rounded-lg border border-[#e6e3f1] bg-[#f5f7fa] px-4 py-3">
                                                <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[#2f57ef] uppercase">
                                                    Balasan Anda
                                                </p>
                                                <p className="mt-1 text-sm whitespace-pre-line">{u.mentor_reply}</p>
                                            </div>
                                        ) : membalasId === u.id ? (
                                            <FormulirBalasan ulasanId={u.id} selesai={() => setMembalasId(null)} />
                                        ) : (
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                className="mt-3 text-xs"
                                                onClick={() => setMembalasId(u.id)}
                                            >
                                                Balas ulasan
                                            </Button>
                                        )}
                                    </article>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            )}
        </div>
    );
}
