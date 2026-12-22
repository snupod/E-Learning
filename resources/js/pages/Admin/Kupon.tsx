import { Ban, Plus, Trash2, UserRoundCheck } from 'lucide-react';
import { router, useForm } from '@inertiajs/react';
import { useState } from 'react';

import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/confirm-dialog';
import { Dialog } from '../../components/ui/dialog';
import { Input, Label } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { cn, formatRupiah, formatTanggal } from '../../lib/utils';
import type { Kupon, OpsiKursusKupon } from '../Mentor/Kupon';

/**
 * Port TabCoupons Admin lama: daftar semua kupon (pemilik mentor), toggle
 * aktif, hapus, dan form buat kupon dengan pemilihan mentor + cakupan kursus.
 * Mutasi lewat rute web Inertia `/admin/kupon`.
 */

interface KuponAdmin extends Kupon {
    mentorId: number | null;
    mentorName: string | null;
}

interface OpsiMentor {
    id: number;
    name: string;
}

interface Props {
    coupons: KuponAdmin[];
    total: number;
    courses: OpsiKursusKupon[];
    mentors: OpsiMentor[];
}

export default function KuponAdmin({ coupons, total, courses, mentors }: Props) {
    const [applyAll, setApplyAll] = useState(true);
    const [buatOpen, setBuatOpen] = useState(false);
    const form = useForm({
        code: '',
        mentor_id: '',
        course_ids: [] as number[],
        discount_type: 'percent',
        discount_value: 10,
        max_uses: 0,
        valid_until: null as string | null,
        is_active: true,
    });
    form.transform((data) => ({
        ...data,
        code: data.code.trim().toUpperCase(),
        mentor_id: data.mentor_id ? Number(data.mentor_id) : null,
        course_ids: applyAll ? [] : data.course_ids,
        valid_until: data.valid_until ? `${data.valid_until}T23:59:59Z` : null,
    }));

    const toggleCourse = (id: number, checked: boolean) => {
        form.setData(
            'course_ids',
            checked ? [...form.data.course_ids, id] : form.data.course_ids.filter((c) => c !== id),
        );
    };

    return (
        <main className="mx-auto w-full max-w-7xl px-4 py-8 xl:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-extrabold tracking-tight">Daftar Kupon</h1>
                    <p className="mt-1 font-mono text-[11px] tracking-widest text-[#556475] uppercase">{total} kupon</p>
                </div>
                <Button type="button" className="text-xs" onClick={() => setBuatOpen(true)}>
                    <Plus aria-hidden className="mr-1 inline size-3.5" /> Buat Kupon
                </Button>
            </div>

            <div className="mt-6 overflow-x-auto rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
                <table className="w-full min-w-[980px] text-sm">
                    <thead>
                        <tr className="border-b border-[#e6e3f1] text-left font-mono text-[10px] tracking-[0.14em] text-[#556475] uppercase">
                            <th className="px-4 py-3">Kode</th>
                            <th className="px-4 py-3">Mentor</th>
                            <th className="px-4 py-3">Berlaku di Kursus</th>
                            <th className="px-4 py-3">Diskon</th>
                            <th className="px-4 py-3">Pakai</th>
                            <th className="px-4 py-3">Kadaluarsa</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-center">Aksi</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e6e3f1]">
                        {coupons.length === 0 ? (
                            <tr>
                                <td colSpan={8} className="px-4 py-10 text-center text-[#556475]">
                                    Belum ada kupon.
                                </td>
                            </tr>
                        ) : (
                            coupons.map((c) => (
                                <tr key={c.id}>
                                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#2f57ef]">{c.code}</td>
                                    <td className="px-4 py-3">
                                        {c.mentorName ?? <span className="text-[#556475]">—</span>}
                                    </td>
                                    <td className="px-4 py-3">
                                        {c.courseTitles.length > 0 ? (
                                            <span className="block text-xs">
                                                {c.courseTitles.length === 1
                                                    ? c.courseTitles[0]
                                                    : `${c.courseTitles.length} kursus: ${c.courseTitles.join(', ')}`}
                                            </span>
                                        ) : c.mentorName ? (
                                            <span className="text-xs font-semibold text-[#2f57ef]">
                                                Semua kursus {c.mentorName}
                                            </span>
                                        ) : (
                                            <span className="font-mono text-[10px] text-[#556475]">
                                                tidak berlaku (tanpa pemilik)
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 font-semibold">
                                        {c.discountType === 'percent'
                                            ? `${c.discountValue}%`
                                            : formatRupiah(c.discountValue)}
                                    </td>
                                    <td className="px-4 py-3 font-mono text-xs">
                                        <span className="inline-flex flex-col items-end gap-1 whitespace-nowrap">
                                            <span>
                                                {c.usedCount}
                                                {c.maxUses > 0 ? ` / ${c.maxUses}` : ' / ∞'}
                                            </span>
                                            {c.maxUses > 0 && (
                                                <span className="h-1.5 w-16 overflow-hidden rounded-full bg-[#d4dced]">
                                                    <span
                                                        className="block h-full rounded-full bg-[#2f57ef]"
                                                        style={{
                                                            width: `${Math.min(100, Math.round((c.usedCount / c.maxUses) * 100))}%`,
                                                        }}
                                                    />
                                                </span>
                                            )}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 font-mono text-xs">
                                        <span className="inline-flex items-center gap-2 whitespace-nowrap">
                                            {c.validUntil ? formatTanggal(c.validUntil) : 'Tanpa batas'}
                                            {c.validUntil && new Date(c.validUntil).getTime() < Date.now() && (
                                                <span className="rounded-full bg-rose-50 px-2 py-0.5 font-mono text-[9px] font-bold tracking-widest text-rose-600 uppercase">
                                                    kadaluarsa
                                                </span>
                                            )}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">
                                        <span
                                            className={cn(
                                                'inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold',
                                                c.isActive
                                                    ? 'bg-emerald-50 text-emerald-600'
                                                    : 'bg-rose-50 text-rose-600',
                                            )}
                                        >
                                            {c.isActive ? 'aktif' : 'nonaktif'}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 text-center">
                                        <span className="inline-flex items-center justify-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const aksi = c.isActive ? 'Nonaktifkan' : 'Aktifkan';
                                                    void confirmDialog({
                                                        title: `${aksi} kupon "${c.code}"?`,
                                                        message: c.isActive
                                                            ? 'Kupon ini tidak dapat digunakan untuk transaksi baru setelah dinonaktifkan.'
                                                            : 'Kupon ini dapat digunakan kembali sesuai syarat dan masa berlakunya.',
                                                        confirmText: aksi,
                                                        danger: c.isActive,
                                                    }).then((ok) => {
                                                        if (ok)
                                                            router.patch(
                                                                `/admin/kupon/${c.id}`,
                                                                { is_active: !c.isActive },
                                                                { preserveScroll: true },
                                                            );
                                                    });
                                                }}
                                                className={cn(
                                                    'inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.08em] uppercase transition',
                                                    c.isActive
                                                        ? 'border-rose-500/40 text-rose-500 hover:bg-rose-500/10'
                                                        : 'border-emerald-500/40 text-emerald-600 hover:bg-emerald-500/10',
                                                )}
                                            >
                                                {c.isActive ? (
                                                    <>
                                                        <Ban aria-hidden className="size-3.5" />
                                                        Nonaktifkan
                                                    </>
                                                ) : (
                                                    <>
                                                        <UserRoundCheck aria-hidden className="size-3.5" />
                                                        Aktifkan
                                                    </>
                                                )}
                                            </button>
                                            {!c.isActive && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        void confirmDialog({
                                                            title: `Hapus kupon "${c.code}"?`,
                                                            message: 'Kupon yang dihapus tidak dapat dikembalikan.',
                                                            confirmText: 'Hapus',
                                                            danger: true,
                                                        }).then((ok) => {
                                                            if (ok) router.delete(`/admin/kupon/${c.id}`);
                                                        });
                                                    }}
                                                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.08em] text-rose-500 uppercase transition hover:bg-rose-500/10"
                                                >
                                                    <Trash2 aria-hidden className="size-3.5" />
                                                    Hapus
                                                </button>
                                            )}
                                        </span>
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
                title="Buat Kupon Baru"
                subtitle="Diskon untuk kursus mentor"
                lebar="max-w-2xl"
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post('/admin/kupon', {
                            onSuccess: () => {
                                form.reset();
                                setBuatOpen(false);
                            },
                        });
                    }}
                >
                    <div className="grid gap-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                                <Label htmlFor="k-code">Kode Kupon</Label>
                                <Input
                                    id="k-code"
                                    placeholder="DISKON10"
                                    value={form.data.code}
                                    onChange={(e) => form.setData('code', e.target.value.toUpperCase())}
                                />
                                {form.errors.code && <p className="mt-1 text-xs text-rose-600">{form.errors.code}</p>}
                            </div>
                            <div>
                                <Label htmlFor="k-mentor">Pemilik (mentor)</Label>
                                <Select
                                    id="k-mentor"
                                    value={form.data.mentor_id}
                                    onChange={(e) => form.setData('mentor_id', e.target.value)}
                                >
                                    <option value="">— milik saya (admin) —</option>
                                    {mentors.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.name}
                                        </option>
                                    ))}
                                </Select>
                                {form.errors.mentor_id && (
                                    <p className="mt-1 text-xs text-rose-600">{form.errors.mentor_id}</p>
                                )}
                            </div>
                        </div>

                        <div>
                            <Label>Cakupan Kursus</Label>
                            <label className="mt-1 mb-2 flex cursor-pointer items-center gap-2 rounded-lg border border-[#e6e3f1] bg-[#ebeffa]/40 px-3 py-2 text-sm font-medium">
                                <input
                                    type="checkbox"
                                    checked={applyAll}
                                    onChange={(e) => setApplyAll(e.target.checked)}
                                />
                                <span>Berlaku untuk semua kursus pemilik</span>
                            </label>
                            {!applyAll &&
                                (courses.length === 0 ? (
                                    <p className="rounded-lg border border-dashed border-[#d4dced] px-3 py-3 font-mono text-xs text-[#556475]">
                                        Belum ada kursus.
                                    </p>
                                ) : (
                                    <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-[#e6e3f1] p-3">
                                        {courses.map((c) => (
                                            <label
                                                key={c.id}
                                                className="flex cursor-pointer items-center gap-2 text-sm"
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={form.data.course_ids.includes(c.id)}
                                                    onChange={(e) => toggleCourse(c.id, e.target.checked)}
                                                />
                                                <span className="min-w-0 truncate">{c.title}</span>
                                                <span className="ml-auto font-mono text-[10px] text-[#556475]">
                                                    {c.status}
                                                </span>
                                            </label>
                                        ))}
                                    </div>
                                ))}
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                                <Label htmlFor="k-type">Tipe Diskon</Label>
                                <Select
                                    id="k-type"
                                    value={form.data.discount_type}
                                    onChange={(e) => form.setData('discount_type', e.target.value)}
                                >
                                    <option value="percent">Persen (%)</option>
                                    <option value="fixed">Nominal (Rp)</option>
                                </Select>
                            </div>
                            <div>
                                <Label htmlFor="k-value">Nilai Diskon</Label>
                                <Input
                                    id="k-value"
                                    type="number"
                                    min={1}
                                    value={form.data.discount_value}
                                    onChange={(e) => form.setData('discount_value', Number(e.target.value))}
                                />
                                {form.errors.discount_value && (
                                    <p className="mt-1 text-xs text-rose-600">{form.errors.discount_value}</p>
                                )}
                            </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                                <Label htmlFor="k-uses">Kuota (0 = ∞)</Label>
                                <Input
                                    id="k-uses"
                                    type="number"
                                    min={0}
                                    value={form.data.max_uses}
                                    onChange={(e) => form.setData('max_uses', Number(e.target.value))}
                                />
                            </div>
                            <div>
                                <Label htmlFor="k-until">Berlaku Sampai (opsional)</Label>
                                <Input
                                    id="k-until"
                                    type="date"
                                    value={form.data.valid_until ?? ''}
                                    onChange={(e) => form.setData('valid_until', e.target.value || null)}
                                />
                            </div>
                        </div>
                    </div>
                    <div className="mt-5 flex items-center justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setBuatOpen(false)}>
                            Batal
                        </Button>
                        <Button type="submit" disabled={form.data.code.trim().length < 3 || form.processing}>
                            {form.processing ? 'Menyimpan…' : 'Buat Kupon'}
                        </Button>
                    </div>
                </form>
            </Dialog>
        </main>
    );
}
