import { useForm } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import { AdminNav } from './KursusModerasi';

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
        <details className="rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
            <summary className="flex cursor-pointer flex-wrap items-baseline gap-2 px-5 py-4">
                <span className="font-bold text-[#192335]">{halaman.title}</span>
                <span className="font-mono text-xs text-[#556475]">/{halaman.slug}</span>
                {halaman.updated_at && (
                    <span className="ml-auto text-xs text-[#556475]">Diubah {halaman.updated_at}</span>
                )}
            </summary>
            <form
                onSubmit={(event) => {
                    event.preventDefault();
                    form.patch(`/admin/halaman/${halaman.slug}`, { preserveScroll: true });
                }}
                className="grid gap-4 border-t border-[#e6e3f1] px-5 py-4"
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
                    <Label htmlFor={`isi-${halaman.slug}`}>Isi</Label>
                    <Textarea
                        id={`isi-${halaman.slug}`}
                        value={form.data.content}
                        rows={10}
                        onChange={(event) => form.setData('content', event.target.value)}
                    />
                    {form.errors.content && (
                        <p role="alert" className="mt-1 text-sm text-red-600">
                            {form.errors.content}
                        </p>
                    )}
                </div>
                <div className="flex items-center gap-3">
                    <Button type="submit" disabled={form.processing}>
                        Simpan
                    </Button>
                    {form.recentlySuccessful && <span className="text-sm text-green-700">Tersimpan.</span>}
                </div>
            </form>
        </details>
    );
}

export default function Halaman({ halaman }: Props) {
    return (
        <main className="mx-auto w-full max-w-5xl px-4 py-8 xl:px-6">
            <AdminNav active="halaman" />
            <h1 className="text-2xl font-extrabold tracking-tight text-[#192335]">Halaman Situs</h1>
            <p className="mt-1 text-sm text-[#556475]">
                Konten halaman statis publik (privasi, ketentuan, dan slug resmi lainnya).
            </p>
            <div className="mt-6 grid gap-3">
                {halaman.map((h) => (
                    <FormHalaman key={h.slug} halaman={h} />
                ))}
            </div>
        </main>
    );
}
