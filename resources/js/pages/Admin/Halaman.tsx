import { useForm } from '@inertiajs/react';
import { useState } from 'react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import { cn } from '../../lib/utils';

/**
 * Port TabPages Admin lama: sunting halaman situs statis (privasi, ketentuan,
 * dst.). Tiap halaman satu form PATCH /admin/halaman/{slug}; daftar berasal
 * dari props Inertia (slug resmi digabung baris DB).
 */

interface HalamanDto {
    id: string;
    slug: string;
    title: string;
    content: string;
    updated_at: string | null;
}

interface Props {
    halaman: HalamanDto[];
}

function FormHalaman({ halaman }: { halaman: HalamanDto }) {
    const form = useForm({ title: halaman.title, content: halaman.content });

    return (
        <div className="rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
            <div className="flex flex-wrap items-baseline gap-2 border-b border-[#e6e3f1] px-5 py-4">
                <span className="font-bold text-[#192335]">{halaman.title}</span>
                <span className="font-mono text-xs text-[#556475]">/{halaman.slug}</span>
                <span className="ml-auto font-mono text-[10px] tracking-widest text-[#556475] uppercase">
                    {halaman.updated_at
                        ? `Diperbarui: ${new Date(halaman.updated_at).toLocaleString('id-ID')}`
                        : 'Belum disimpan'}
                </span>
            </div>
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    form.patch(`/admin/halaman/${halaman.slug}`, { preserveScroll: true });
                }}
                className="grid gap-4 px-5 py-4"
            >
                <div>
                    <Label htmlFor={`judul-${halaman.slug}`}>Judul</Label>
                    <Input
                        id={`judul-${halaman.slug}`}
                        value={form.data.title}
                        maxLength={160}
                        onChange={(event) => form.setData('title', event.target.value)}
                    />
                    {form.errors.title && (
                        <p role="alert" className="mt-1 text-sm text-red-600">
                            {form.errors.title}
                        </p>
                    )}
                </div>
                <div>
                    <Label htmlFor={`isi-${halaman.slug}`}>Isi (HTML)</Label>
                    <p className="mt-1 mb-2 text-xs text-[#556475]">
                        Kolom ini berisi HTML mentah, bukan teks biasa — mis.{' '}
                        <code className="font-mono">{'<h2>Judul Bagian</h2>'}</code>,{' '}
                        <code className="font-mono">{'<p>Paragraf teks.</p>'}</code>,{' '}
                        <code className="font-mono">{'<ul><li>Daftar</li></ul>'}</code>. Saat ditampilkan, HTML otomatis
                        dibersihkan.
                    </p>
                    <Textarea
                        id={`isi-${halaman.slug}`}
                        value={form.data.content}
                        rows={10}
                        onChange={(event) => form.setData('content', event.target.value)}
                        className="font-mono text-sm leading-relaxed"
                    />
                    {form.errors.content && (
                        <p role="alert" className="mt-1 text-sm text-red-600">
                            {form.errors.content}
                        </p>
                    )}
                </div>
                <div className="flex items-center gap-3">
                    <Button type="submit" disabled={form.processing}>
                        Simpan Halaman
                    </Button>
                    <a
                        href={`/${halaman.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-xs font-semibold text-[#2f57ef] underline"
                    >
                        Lihat halaman publik
                    </a>
                    {form.recentlySuccessful && <span className="text-sm text-green-700">Tersimpan.</span>}
                </div>
            </form>
        </div>
    );
}

export default function Halaman({ halaman }: Props) {
    const [aktif, setAktif] = useState(halaman[0]?.slug ?? '');
    const current = halaman.find((h) => h.slug === aktif) ?? halaman[0];

    return (
        <main className="mx-auto w-full max-w-5xl px-4 py-8 xl:px-6">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#192335]">Halaman Situs</h1>
            <p className="mt-1 text-sm text-[#556475]">
                Konten halaman statis publik (privasi, ketentuan, dan slug resmi lainnya).
            </p>
            {/* Tab per halaman seperti UI lama; satu editor untuk halaman aktif. */}
            <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
                {halaman.map((h) => (
                    <button
                        key={h.slug}
                        type="button"
                        onClick={() => setAktif(h.slug)}
                        className={cn(
                            'shrink-0 rounded-lg border px-3.5 py-2 text-xs font-bold transition',
                            current?.slug === h.slug
                                ? 'border-[#2f57ef] bg-[#2f57ef]/10 text-[#2f57ef]'
                                : 'border-[#d4dced] bg-white text-[#556475] hover:border-[#2f57ef] hover:text-[#2f57ef]',
                        )}
                    >
                        {h.title}
                    </button>
                ))}
            </div>
            <div className="mt-4">{current && <FormHalaman key={current.slug} halaman={current} />}</div>
        </main>
    );
}
