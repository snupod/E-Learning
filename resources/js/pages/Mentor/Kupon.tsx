import { router, useForm } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import { useState } from 'react';

import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/confirm-dialog';
import { Dialog } from '../../components/ui/dialog';
import { Input, Label } from '../../components/ui/input';
import { Select } from '../../components/ui/select';
import { cn, formatRupiah, formatTanggal } from '../../lib/utils';

/**
 * Port MentorCouponsPage lama ke props Inertia: tabel kupon (toggle aktif,
 * hapus saat nonaktif) + form buat kupon. Mutasi via router Inertia.
 */

export interface Kupon {
    id: number;
    code: string;
    discountType: string;
    discountValue: number;
    maxUses: number;
    usedCount: number;
    validUntil: string | null;
    isActive: boolean;
    courseIds: number[];
    courseTitles: string[];
    createdAt: string;
}

export interface OpsiKursusKupon {
    id: number;
    title: string;
    status: string;
}

interface KuponProps {
    coupons: Kupon[];
    total: number;
    courses: OpsiKursusKupon[];
}

export default function Kupon({ coupons, total, courses }: KuponProps) {
    const [applyAll, setApplyAll] = useState(false);
    const [buatOpen, setBuatOpen] = useState(false);
    const form = useForm({
        code: '',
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
                    <h1 className="text-2xl font-extrabold tracking-tight">Kupon Saya</h1>
                    <p className="mt-1 font-mono text-[11px] tracking-widest text-[#556475] uppercase">{total} kupon</p>
                </div>
                <Button type="button" className="text-xs" onClick={() => setBuatOpen(true)}>
                    <Plus aria-hidden className="mr-1 inline size-3.5" /> Buat Kupon
                </Button>
            </div>

            <div className="mt-6 overflow-x-auto rounded-[12px] border border-[#e6e3f1] bg-white shadow-sm">
                <table className="w-full min-w-[820px] text-sm">
                    <thead>
                        <tr className="border-b border-[#e6e3f1] text-left font-mono text-[10px] tracking-[0.14em] text-[#556475] uppercase">
                            <th className="px-4 py-3">Kode</th>
                            <th className="px-4 py-3">Diskon</th>
                            <th className="px-4 py-3">Berlaku di Kursus</th>
                            <th className="px-4 py-3">Pakai</th>
                            <th className="px-4 py-3">Kadaluarsa</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-center">Aksi</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e6e3f1]">
                        {coupons.length === 0 ? (
                            <tr>
                                <td colSpan={7} className="px-4 py-10 text-center text-[#556475]">
                                    Belum ada kupon. Buat kupon lalu pilih kursus tempat kupon berlaku.
                                </td>
                            </tr>
                        ) : (
                            coupons.map((c) => (
                                <tr key={c.id}>
                                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#2f57ef]">{c.code}</td>
                                    <td className="px-4 py-3 font-semibold">
                                        {c.discountType === 'percent'
                                            ? `${c.discountValue}%`
                                            : formatRupiah(c.discountValue)}
                                    </td>
                                    <td className="px-4 py-3">
                                        {c.courseTitles.length > 0 ? (
                                            <span className="block text-xs">{c.courseTitles.join(', ')}</span>
                                        ) : (
                                            <span className="font-mono text-[10px] text-[#556475]">tanpa cakupan</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className="inline-flex flex-col gap-1 whitespace-nowrap">
                                            <span className="font-mono text-xs">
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
                                        {c.validUntil ? formatTanggal(c.validUntil) : 'Tanpa batas'}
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
                                                onClick={() =>
                                                    router.patch(
                                                        `/mentor/kupon/${c.id}`,
                                                        { is_active: !c.isActive },
                                                        { preserveScroll: true },
                                                    )
                                                }
                                                className={cn(
                                                    'inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.08em] uppercase transition',
                                                    c.isActive
                                                        ? 'border-rose-500/40 text-rose-500 hover:bg-rose-500/10'
                                                        : 'border-emerald-500/40 text-emerald-600 hover:bg-emerald-500/10',
                                                )}
                                            >
                                                {c.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                                            </button>
                                            {!c.isActive && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        void confirmDialog({
                                                            title: 'Hapus kupon?',
                                                            message: `Hapus kupon "${c.code}"? Kupon yang dihapus tidak dapat dikembalikan.`,
                                                            confirmText: 'Hapus',
                                                            danger: true,
                                                        }).then((ok) => {
                                                            if (ok) router.delete(`/mentor/kupon/${c.id}`);
                                                        });
                                                    }}
                                                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.08em] text-rose-500 uppercase transition hover:bg-rose-500/10"
                                                >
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
                subtitle={
                    applyAll ? 'Kupon berlaku untuk semua kursus Anda' : 'Kupon hanya berlaku untuk kursus yang dipilih'
                }
                lebar="max-w-2xl"
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post('/mentor/kupon', {
                            onSuccess: () => {
                                form.reset();
                                setBuatOpen(false);
                            },
                        });
                    }}
                >
                    <div className="space-y-4">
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
                            <Label>Cakupan Kursus</Label>
                            <label className="mt-1 mb-2 flex cursor-pointer items-center gap-2 rounded-lg border border-[#e6e3f1] bg-[#ebeffa]/40 px-3 py-2 text-sm font-medium">
                                <input
                                    type="checkbox"
                                    checked={applyAll}
                                    onChange={(e) => setApplyAll(e.target.checked)}
                                />
                                <span>Berlaku untuk semua kursus saya</span>
                            </label>
                            {!applyAll &&
                                (courses.length === 0 ? (
                                    <p className="rounded-lg border border-dashed border-[#d4dced] px-3 py-3 font-mono text-xs text-[#556475]">
                                        Anda belum punya kursus. Buat kursus dahulu.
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
                            {!applyAll && form.data.course_ids.length > 0 && (
                                <p className="mt-1 font-mono text-[10px] text-[#2f57ef]">
                                    {form.data.course_ids.length} kursus dipilih
                                </p>
                            )}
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
                                {form.errors.discount_type && (
                                    <p className="mt-1 text-xs text-rose-600">{form.errors.discount_type}</p>
                                )}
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
                        <Button
                            type="submit"
                            disabled={
                                form.data.code.trim().length < 3 ||
                                (!applyAll && form.data.course_ids.length === 0) ||
                                form.processing
                            }
                        >
                            {form.processing ? 'Menyimpan…' : 'Buat Kupon'}
                        </Button>
                    </div>
                </form>
            </Dialog>
        </main>
    );
}
