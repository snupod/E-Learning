import { router, useForm } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import { useState } from 'react';

import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/confirm-dialog';
import { Dialog } from '../../components/ui/dialog';
import { Input, Label } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import type { KategoriOpsi } from '../Mentor/Kursus';

/**
 * Port TabCategories Admin lama ke props Inertia: daftar + buat/ubah/hapus
 * kategori. Form tambah dan ubah tampil di modal, seperti `CreateCategoryModal`
 * aplikasi lama; hapus tetap lewat ConfirmDialog.
 */

interface KategoriProps {
    categories: KategoriOpsi[];
}

export default function Kategori({ categories }: KategoriProps) {
    const [buatOpen, setBuatOpen] = useState(false);
    const form = useForm({ name: '', description: '' });

    const simpanBaru = () => {
        form.post('/admin/kategori', {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                setBuatOpen(false);
            },
        });
    };

    return (
        <main className="mx-auto w-full max-w-7xl px-4 py-8 xl:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-extrabold tracking-tight">Daftar Kategori</h1>
                <Button type="button" className="text-xs" onClick={() => setBuatOpen(true)}>
                    <Plus aria-hidden className="mr-1 inline size-3.5" /> Tambah Kategori
                </Button>
            </div>

            <Dialog open={buatOpen} onClose={() => setBuatOpen(false)} title="Tambah Kategori" subtitle="Kategori baru">
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        simpanBaru();
                    }}
                >
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <Label htmlFor="kat-name">Nama Kategori</Label>
                            <Input
                                id="kat-name"
                                placeholder="Nama kategori baru..."
                                value={form.data.name}
                                onChange={(e) => form.setData('name', e.target.value)}
                                minLength={2}
                            />
                            {form.data.name.trim().length > 0 && form.data.name.trim().length < 2 && (
                                <p className="mt-2 text-xs text-rose-600">Nama kategori minimal 2 karakter.</p>
                            )}
                            {form.errors.name && <p className="mt-1 text-xs text-rose-600">{form.errors.name}</p>}
                        </div>
                        <div>
                            <Label htmlFor="kat-desc">Deskripsi (opsional)</Label>
                            <Input
                                id="kat-desc"
                                value={form.data.description}
                                onChange={(e) => form.setData('description', e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="mt-5 flex justify-end gap-2">
                        <Button type="button" variant="outline" className="text-xs" onClick={() => setBuatOpen(false)}>
                            Batal
                        </Button>
                        <Button
                            type="submit"
                            className="text-xs"
                            disabled={form.data.name.trim().length < 2 || form.processing}
                        >
                            {form.processing ? 'Menyimpan…' : 'Simpan'}
                        </Button>
                    </div>
                </form>
            </Dialog>

            <div className="mt-6 overflow-x-auto rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
                <table className="w-full min-w-[520px] text-sm">
                    <thead>
                        <tr className="border-b border-[#e6e3f1] text-left font-mono text-[10px] tracking-[0.14em] text-[#556475] uppercase">
                            <th className="px-4 py-3">Kategori</th>
                            <th className="px-4 py-3">Slug</th>
                            <th className="px-4 py-3">&nbsp;</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e6e3f1]">
                        {categories.length === 0 ? (
                            <tr>
                                <td colSpan={3} className="px-4 py-10 text-center text-[#556475]">
                                    Belum ada kategori.
                                </td>
                            </tr>
                        ) : (
                            categories.map((c) => <KategoriRow key={c.id} kategori={c} />)
                        )}
                    </tbody>
                </table>
            </div>
        </main>
    );
}

function KategoriRow({ kategori }: { kategori: KategoriOpsi }) {
    const [open, setOpen] = useState(false);
    const form = useForm({ name: kategori.name, description: kategori.description });

    return (
        <>
            <tr>
                <td className="px-4 py-3 font-semibold">{kategori.name}</td>
                <td className="px-4 py-3 font-mono text-xs text-[#556475]">{kategori.slug}</td>
                <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" className="text-xs" onClick={() => setOpen(true)}>
                            Ubah
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            className="text-xs text-rose-600"
                            onClick={() => {
                                void confirmDialog({
                                    title: 'Hapus kategori?',
                                    message: `Hapus kategori "${kategori.name}"? Kategori yang dihapus tidak dapat dikembalikan.`,
                                    confirmText: 'Hapus',
                                    danger: true,
                                }).then((ok) => {
                                    if (ok) router.delete(`/admin/kategori/${kategori.id}`, { preserveScroll: true });
                                });
                            }}
                        >
                            Hapus
                        </Button>
                    </div>
                </td>
            </tr>
            <Dialog open={open} onClose={() => setOpen(false)} title="Ubah Kategori" subtitle={kategori.slug}>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.patch(`/admin/kategori/${kategori.id}`, {
                            preserveScroll: true,
                            onSuccess: () => setOpen(false),
                        });
                    }}
                >
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                            <Label>Nama</Label>
                            <Input value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} />
                            {form.errors.name && <p className="mt-1 text-xs text-rose-600">{form.errors.name}</p>}
                        </div>
                        <div>
                            <Label>Deskripsi</Label>
                            <Textarea
                                rows={1}
                                value={form.data.description}
                                onChange={(e) => form.setData('description', e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="mt-5 flex justify-end gap-2">
                        <Button type="button" variant="outline" className="text-xs" onClick={() => setOpen(false)}>
                            Batal
                        </Button>
                        <Button type="submit" className="text-xs" disabled={form.processing}>
                            Simpan
                        </Button>
                    </div>
                </form>
            </Dialog>
        </>
    );
}
