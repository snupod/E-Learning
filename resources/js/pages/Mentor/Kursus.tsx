import { Link, router, useForm } from '@inertiajs/react';
import { Archive, ArchiveRestore, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/confirm-dialog';
import { CurrencyInput } from '../../components/ui/currency-input';
import { Dialog } from '../../components/ui/dialog';
import { Input, Label } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { Stamp, statusTone } from '../../components/ui/stamp';
import { Textarea } from '../../components/ui/textarea';
import { UnggahMedia } from '../../components/ui/unggah-media';
import { selesaikanThumbnail, unggahBerkas } from '../../lib/unggah';
import { toast } from '../../lib/toast';
import { cn, formatRupiah } from '../../lib/utils';

/**
 * Port daftar kursus mentor + form buat kursus (CourseForm lama) ke props
 * Inertia. Mutasi lewat useForm/router; kunci form snake_case mengikuti
 * struct input Rust (`SimpanKursus`).
 */

export interface KartuKursus {
    id: number;
    title: string;
    slug: string;
    summary: string;
    price: number;
    currency: string;
    status: string;
    difficulty: string;
    language: string;
    studentsCount: number;
    ratingAvg: number;
    ratingCount: number;
    isFree: boolean;
    mentorId: number;
    categoryId: number | null;
    categoryName: string;
    hasThumbnail: boolean;
    featured: boolean;
    rejectionNote: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface KategoriOpsi {
    id: number;
    name: string;
    slug: string;
    description: string;
}

interface KursusProps {
    courses: KartuKursus[];
    total: number;
    categories: KategoriOpsi[];
    filters: { status: string | null };
}

const DIFFICULTY_OPTIONS = [
    { value: 'beginner', label: 'Pemula' },
    { value: 'intermediate', label: 'Menengah' },
    { value: 'advanced', label: 'Mahir' },
];
const LANGUAGE_OPTIONS = [
    { value: 'id', label: 'Bahasa Indonesia' },
    { value: 'en', label: 'English' },
];
const STATUS_LABELS: Record<string, string> = {
    draft: 'Draf',
    pending_review: 'Menunggu Peninjauan',
    published: 'Terbit',
    rejected: 'Ditolak',
    archived: 'Arsip',
};

export default function Kursus({ courses, total, categories, filters }: KursusProps) {
    const [learningsText, setLearningsText] = useState('');
    const [reqsText, setReqsText] = useState('');
    const [buatOpen, setBuatOpen] = useState(false);
    const form = useForm({
        title: '',
        category_id: categories[0]?.id ?? 0,
        summary: '',
        description: '',
        price: 0,
        difficulty: 'beginner',
        language: 'id',
        learnings: [] as string[],
        requirements: [] as string[],
        thumbnail_key: '',
        promo_video_key: '',
    });
    form.transform((data) => ({
        ...data,
        learnings: learningsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        requirements: reqsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
    }));

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post('/mentor/courses', { onSuccess: () => setBuatOpen(false) });
    };

    const duplikat = (c: KartuKursus) => {
        void confirmDialog({
            title: 'Duplikat kursus?',
            message: `Duplikat kursus "${c.title}" menjadi draf baru (termasuk kurikulum dan tugas)?`,
            confirmText: 'Ya, Duplikat',
        }).then((ok) => {
            if (ok)
                router.post(
                    `/mentor/courses/${c.id}/duplicate`,
                    {},
                    { onSuccess: () => toast.success('Kursus diduplikasi sebagai draf baru.') },
                );
        });
    };

    const arsip = (c: KartuKursus) => {
        void confirmDialog({
            title: 'Arsipkan kursus ini?',
            message: 'Kursus disembunyikan dari katalog. Siswa yang sudah terdaftar tetap dapat mengakses.',
            confirmText: 'Arsipkan',
        }).then((ok) => {
            if (ok) router.post(`/mentor/courses/${c.id}/archive`, {}, { preserveScroll: true });
        });
    };

    return (
        <main className="mx-auto w-full max-w-7xl px-4 py-8 xl:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-extrabold tracking-tight">Kursus Saya</h1>
                    <p className="mt-1 font-mono text-[11px] tracking-widest text-[#556475] uppercase">
                        {total} kursus
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Select
                        aria-label="Filter status"
                        variant="sm"
                        className="w-48"
                        value={filters.status ?? ''}
                        onChange={(e) =>
                            router.get('/mentor/kursus', e.target.value ? { status: e.target.value } : {}, {
                                preserveState: true,
                            })
                        }
                    >
                        <option value="">Semua status</option>
                        {Object.entries(STATUS_LABELS).map(([v, l]) => (
                            <option key={v} value={v}>
                                {l}
                            </option>
                        ))}
                    </Select>
                    <Button type="button" className="text-xs" onClick={() => setBuatOpen(true)}>
                        <Plus aria-hidden className="mr-1 inline size-3.5" /> Buat Kursus
                    </Button>
                </div>
            </div>

            <div className="mt-6 overflow-x-auto rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
                <table className="w-full min-w-[820px] text-sm">
                    <thead>
                        <tr className="border-b border-[#e6e3f1] text-left font-mono text-[10px] tracking-[0.14em] text-[#556475] uppercase">
                            <th className="px-4 py-3">Kursus</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Harga</th>
                            <th className="px-4 py-3">Siswa</th>
                            <th className="px-4 py-3 text-right">Aksi</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e6e3f1]">
                        {courses.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="px-4 py-10 text-center text-[#556475]">
                                    Belum ada kursus pada filter ini.
                                </td>
                            </tr>
                        ) : (
                            courses.map((c) => (
                                <tr key={c.id}>
                                    <td className="px-4 py-3">
                                        <span className="block font-semibold">{c.title}</span>
                                        <span className="block font-mono text-[11px] text-[#556475]">
                                            {c.categoryName} · /courses/{c.slug}
                                        </span>
                                        {c.status === 'rejected' && c.rejectionNote && (
                                            <span className="mt-1 line-clamp-2 block text-[11px] text-rose-600">
                                                Catatan: {c.rejectionNote}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3">
                                        <Stamp tone={statusTone(c.status)}>{STATUS_LABELS[c.status] ?? c.status}</Stamp>
                                    </td>
                                    <td className="px-4 py-3 font-mono text-xs">
                                        {c.isFree ? 'GRATIS' : formatRupiah(c.price)}
                                    </td>
                                    <td className="px-4 py-3 font-mono text-xs">{c.studentsCount}</td>
                                    <td className="px-4 py-3">
                                        <div className="flex justify-end gap-2 whitespace-nowrap">
                                            <Link href={`/belajar/${c.id}?preview=1`}>
                                                <Button size="sm" variant="outline" className="text-xs">
                                                    Pratinjau
                                                </Button>
                                            </Link>
                                            <Link href={`/mentor/courses/${c.id}`}>
                                                <Button size="sm" variant="outline" className="text-xs">
                                                    Susun
                                                </Button>
                                            </Link>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                className="text-xs"
                                                onClick={() => duplikat(c)}
                                            >
                                                Duplikat
                                            </Button>
                                            {c.status === 'archived' ? (
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="text-xs"
                                                    onClick={() =>
                                                        router.post(
                                                            `/mentor/courses/${c.id}/unarchive`,
                                                            {},
                                                            { preserveScroll: true },
                                                        )
                                                    }
                                                >
                                                    <ArchiveRestore className="size-3.5" /> Batal Arsip
                                                </Button>
                                            ) : (
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="text-xs"
                                                    disabled={c.status === 'pending_review'}
                                                    onClick={() => arsip(c)}
                                                >
                                                    <Archive className="size-3.5" /> Arsip
                                                </Button>
                                            )}
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                className="text-xs text-rose-600"
                                                onClick={() => {
                                                    void confirmDialog({
                                                        title: 'Hapus kursus?',
                                                        message: `Hapus kursus "${c.title}"?`,
                                                        confirmText: 'Hapus',
                                                        danger: true,
                                                    }).then((ok) => {
                                                        if (ok) router.delete(`/mentor/courses/${c.id}`);
                                                    });
                                                }}
                                            >
                                                Hapus
                                            </Button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            <Dialog
                open={buatOpen}
                onClose={() => setBuatOpen(false)}
                title="Susun kursus baru"
                subtitle="Status awal: draf — setelah ditinjau diterbitkan"
                lebar="max-w-3xl"
            >
                <form onSubmit={submit}>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Judul" error={form.errors.title}>
                            <Input value={form.data.title} onChange={(e) => form.setData('title', e.target.value)} />
                        </Field>
                        <Field label="Kategori" error={form.errors.category_id}>
                            <Select
                                value={form.data.category_id}
                                onChange={(e) => form.setData('category_id', Number(e.target.value))}
                            >
                                {categories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.name}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label="Harga (0 gratis)" error={form.errors.price}>
                            <CurrencyInput value={form.data.price} onChange={(value) => form.setData('price', value)} />
                        </Field>
                        <Field label="Tingkat kesulitan" error={form.errors.difficulty}>
                            <Select
                                value={form.data.difficulty}
                                onChange={(e) => form.setData('difficulty', e.target.value)}
                            >
                                {DIFFICULTY_OPTIONS.map((d) => (
                                    <option key={d.value} value={d.value}>
                                        {d.label}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label="Bahasa" error={form.errors.language}>
                            <Select
                                value={form.data.language}
                                onChange={(e) => form.setData('language', e.target.value)}
                            >
                                {LANGUAGE_OPTIONS.map((l) => (
                                    <option key={l.value} value={l.value}>
                                        {l.label}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label="Ringkasan (10–300 karakter)" error={form.errors.summary}>
                            <Input
                                value={form.data.summary}
                                onChange={(e) => form.setData('summary', e.target.value)}
                            />
                        </Field>
                        <Field
                            label={`Deskripsi (min 100 karakter — ${form.data.description.trim().length}/100)`}
                            error={form.errors.description}
                            full
                        >
                            <Textarea
                                rows={5}
                                value={form.data.description}
                                onChange={(e) => form.setData('description', e.target.value)}
                                placeholder="Jelaskan materi, manfaat, dan target peserta kursus (minimal 100 karakter)."
                            />
                        </Field>
                        <Field label="Yang dipelajari (1 poin per baris — maks 120 karakter/baris)">
                            <Textarea
                                rows={4}
                                value={learningsText}
                                onChange={(e) => setLearningsText(e.target.value)}
                                placeholder={
                                    'Contoh:\nMemahami protokol keselamatan pasien\nMampu menerapkan komunikasi SBAR'
                                }
                            />
                        </Field>
                        <Field label="Prasyarat (1 poin per baris — maks 160 karakter/baris)">
                            <Textarea
                                rows={4}
                                value={reqsText}
                                onChange={(e) => setReqsText(e.target.value)}
                                placeholder="Contoh: Tidak ada prasyarat khusus"
                            />
                        </Field>
                        <Field label="Thumbnail (opsional)" error={form.errors.thumbnail_key}>
                            <UnggahMedia
                                label="Unggah thumbnail"
                                accept="image/jpeg,image/png,image/webp"
                                value={form.data.thumbnail_key}
                                onChange={(value) => form.setData('thumbnail_key', value)}
                                unggah={async (file) => selesaikanThumbnail(await unggahBerkas('thumbnail', file))}
                                hint="JPG/PNG/WEBP · maks 5 MB"
                            />
                        </Field>
                        <Field label="Video promo (opsional)" error={form.errors.promo_video_key}>
                            <UnggahMedia
                                label="Unggah video promo"
                                accept="video/mp4,video/webm,video/quicktime"
                                value={form.data.promo_video_key}
                                onChange={(value) => form.setData('promo_video_key', value)}
                                unggah={(file) => unggahBerkas('video', file)}
                                hint="MP4/WEBM/MOV · maks 600 MB"
                                pratinjau={false}
                            />
                        </Field>
                    </div>
                    <div className="mt-5 flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setBuatOpen(false)}>
                            Batal
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing ? 'Menyimpan…' : 'Buat Draf'}
                        </Button>
                    </div>
                </form>
            </Dialog>
        </main>
    );
}

function Field({
    label,
    error,
    full,
    children,
}: {
    label: string;
    error?: string;
    full?: boolean;
    children: ReactNode;
}) {
    return (
        <div className={cn(full && 'sm:col-span-2')}>
            <Label>{label}</Label>
            {children}
            {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
        </div>
    );
}
