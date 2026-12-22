import { router, useForm } from '@inertiajs/react';
import { GraduationCap } from 'lucide-react';
import { useEffect } from 'react';

import { Button } from '../../components/ui/button';
import { toast } from '../../lib/toast';
import { formatTanggal } from '../../lib/utils';

interface Sertifikat {
    id: number;
    code: string;
    course_id: number;
    course_title: string | null;
    status: string;
    issued_at: string;
    pdf_url: string | null;
}

interface KursusSelesai {
    course_id: number;
    title: string;
}

async function unduhPdf(url: string, code: string): Promise<void> {
    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = `sertifikat-${code}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(objUrl), 30_000);
        toast.success('Sertifikat diunduh.');
    } catch {
        toast.error('Gagal mengunduh sertifikat. Coba lagi.');
    }
}

function TombolTerbit({ kursus }: { kursus: KursusSelesai }) {
    const form = useForm({ course_id: kursus.course_id });
    return (
        <Button
            size="sm"
            variant="violet"
            className="text-xs"
            disabled={form.processing}
            onClick={() => form.post('/sertifikat-saya/terbit', { preserveScroll: true })}
        >
            {form.processing ? 'Mencetak...' : `Ambil Sertifikat — ${kursus.title}`}
        </Button>
    );
}

export default function SertifikatSaya({
    sertifikat,
    kursus_selesai,
}: {
    sertifikat: Sertifikat[];
    kursus_selesai: KursusSelesai[];
}) {
    // Sertifikat dirender lewat antrean: segarkan berkala selama masih diproses
    // (paritas tab sertifikat aplikasi lama yang memantau tiap 2 detik).
    useEffect(() => {
        if (!sertifikat.some((c) => c.status === 'processing')) return;
        const timer = window.setInterval(() => router.reload({ only: ['sertifikat'] }), 2000);
        return () => window.clearInterval(timer);
    }, [sertifikat]);

    // Kursus yang sertifikatnya sudah terbit tidak ditawarkan lagi.
    const belumTerbit = kursus_selesai.filter((k) => !sertifikat.some((c) => c.course_id === k.course_id));

    return (
        <div className="mx-auto w-full max-w-6xl px-4 py-10">
            <h1 className="text-3xl font-extrabold tracking-tight">Sertifikat Saya</h1>

            {belumTerbit.length > 0 && (
                <section className="mt-8 rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-6 shadow-sm">
                    <h2 className="text-base font-extrabold">Kursus selesai — belum terbit?</h2>
                    <p className="mt-1 text-sm text-[#556475]">
                        Sertifikat dirender melalui antrean; unduhan muncul begitu statusnya siap.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                        {belumTerbit.map((k) => (
                            <TombolTerbit key={k.course_id} kursus={k} />
                        ))}
                    </div>
                </section>
            )}

            {sertifikat.length === 0 ? (
                <div className="mt-8 rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-12 text-center shadow-sm">
                    <GraduationCap className="mx-auto mb-4 h-10 w-10 text-[#2f57ef]" />
                    <p className="text-lg font-extrabold">Belum ada sertifikat</p>
                    <p className="mt-1.5 text-sm text-[#556475]">
                        Selesaikan seluruh materi kursus untuk mencetak sertifikat berkode unik.
                    </p>
                </div>
            ) : (
                <div className="mt-8 grid gap-4 md:grid-cols-2">
                    {sertifikat.map((c) => (
                        <div key={c.id} className="rounded-[12px] border border-[#e6e3f1] bg-white px-6 py-6 shadow-sm">
                            <p className="font-mono text-[10px] tracking-widest text-[#556475] uppercase">
                                Kode Verifikasi
                            </p>
                            <p className="font-mono text-lg font-bold text-[#2f57ef]">{c.code}</p>
                            <p className="mt-2 text-sm">{c.course_title ?? 'Kursus'}</p>
                            <p className="font-mono text-[11px] text-[#556475]">
                                {formatTanggal(c.issued_at)} · {c.status === 'ready' ? 'Siap unduh' : 'Diproses'}
                            </p>
                            {c.pdf_url && (
                                <button
                                    type="button"
                                    onClick={() => void unduhPdf(c.pdf_url as string, c.code)}
                                    className="mt-4 inline-block rounded-lg border border-[#d4dced] px-4 py-2 text-xs font-semibold hover:border-[#2f57ef] hover:text-[#2f57ef]"
                                >
                                    Unduh PDF
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
