import { Ban, Plus, UserRoundCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, router, useForm } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/confirm-dialog';
import { Dialog } from '../../components/ui/dialog';
import { Input, Label } from '../../components/ui/input';
import { LABEL_PERAN } from '../../lib/panel-nav';
import { toast } from '../../lib/toast';
import { formatTanggal } from '../../lib/utils';
import type { AuthUser } from '../../types';

type Role = AuthUser['role'];

interface PenggunaAman {
    id: number;
    name: string;
    email: string;
    role: Role;
    bio: string;
    avatarUrl: string;
    isActive: boolean;
    hasUserPassword: boolean;
    createdAt: string;
}

interface PenggunaProps {
    pengguna: { items: PenggunaAman[]; total: number; page: number; limit: number };
    filters: { role: string | null; q: string | null };
}

const selectClass =
    'h-11 w-full min-w-0 cursor-pointer appearance-none rounded-lg border border-[#d4dced] bg-white px-3.5 text-base outline-none transition hover:border-[#2f57ef] focus:border-[#2f57ef] focus:ring-2 focus:ring-[#2f57ef]/40 sm:text-[15px]';

/** Inisial avatar: huruf pertama dari 2 kata pertama nama (port lama). */
function userInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
}

function queryString(page: number, filters: PenggunaProps['filters']): string {
    const params = new URLSearchParams();
    if (filters.role) params.set('role', filters.role);
    if (filters.q) params.set('q', filters.q);
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    return qs ? `?${qs}` : '';
}

/**
 * Port TabUsers lama (Admin.tsx): daftar + cari/filter peran, tambah pengguna,
 * ubah peran/status, ekspor CSV. Modal/sidebar admin lama tidak diport
 * (gelombang fondasi menunda DashboardSidebar); bentuknya kartu sehalaman.
 */
export default function Pengguna({ pengguna, filters }: PenggunaProps) {
    const filter = useForm({ q: filters.q ?? '', role: filters.role ?? '' });
    const buat = useForm({ name: '', email: '', password: '', role: 'mentor' });
    const [buatOpen, setBuatOpen] = useState(false);
    const [konfirmasiSandi, setKonfirmasiSandi] = useState('');

    const submitFilter = (event: FormEvent) => {
        event.preventDefault();
        router.get(
            '/admin/pengguna',
            { q: filter.data.q || undefined, role: filter.data.role || undefined },
            { preserveScroll: true },
        );
    };

    const submitBuat = (event: FormEvent) => {
        event.preventDefault();
        buat.post('/admin/pengguna', {
            preserveScroll: true,
            onSuccess: () => {
                buat.reset();
                setKonfirmasiSandi('');
                setBuatOpen(false);
            },
        });
    };

    const patchUser = (id: number, body: { role?: Role; is_active?: boolean }, nama: string) => {
        router.patch(`/admin/pengguna/${id}`, body, {
            preserveScroll: true,
            onSuccess: () => {
                if (body.role) toast.success(`Peran ${nama} diubah menjadi ${LABEL_PERAN[body.role]}.`);
            },
        });
    };

    const ubahPeran = (u: PenggunaAman, next: Role) => {
        if (next === u.role) return;
        void confirmDialog({
            title: `Ubah peran "${u.name}"?`,
            message:
                `Peran akan diubah dari ${LABEL_PERAN[u.role]} menjadi ${LABEL_PERAN[next]}. ` +
                (next === 'admin'
                    ? 'Peran Admin memberi akses penuh ke seluruh data aplikasi.'
                    : 'Hak akses menyesuaikan peran baru.'),
            confirmText: 'Ubah Peran',
            danger: next === 'admin',
        }).then((ok) => {
            if (ok) patchUser(u.id, { role: next }, u.name);
        });
    };

    const ubahStatus = (u: PenggunaAman) => {
        void confirmDialog(
            u.isActive
                ? {
                      title: `Nonaktifkan akun "${u.name}"?`,
                      message: 'Pengguna tidak akan bisa masuk sampai akunnya diaktifkan kembali.',
                      confirmText: 'Nonaktifkan',
                      danger: true,
                  }
                : {
                      title: `Aktifkan akun "${u.name}"?`,
                      message: 'Pengguna akan bisa masuk dan mengakses kursus kembali.',
                      confirmText: 'Aktifkan',
                  },
        ).then((ok) => {
            if (ok) patchUser(u.id, { is_active: !u.isActive }, u.name);
        });
    };

    const { items, total, page, limit } = pengguna;
    const pages = Math.max(1, Math.ceil(total / limit));

    return (
        <div className="w-full px-4 py-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-3xl font-extrabold tracking-tight">Daftar Pengguna</h1>
                <Button type="button" onClick={() => setBuatOpen(true)}>
                    <Plus aria-hidden className="mr-1 inline size-4" /> Tambah Pengguna
                </Button>
            </div>
            <p className="mt-2 text-sm text-[#556475]">{total} pengguna terdaftar.</p>

            <Dialog open={buatOpen} onClose={() => setBuatOpen(false)} title="Tambah Pengguna" subtitle="Akun baru">
                <form onSubmit={submitBuat} className="grid gap-4 sm:grid-cols-2">
                    <div>
                        <Label htmlFor="baru-nama">Nama lengkap</Label>
                        <Input
                            id="baru-nama"
                            required
                            maxLength={80}
                            value={buat.data.name}
                            onChange={(event) => buat.setData('name', event.target.value)}
                        />
                        {buat.errors.name && (
                            <p role="alert" className="mt-1 text-sm text-red-600">
                                {buat.errors.name}
                            </p>
                        )}
                    </div>
                    <div>
                        <Label htmlFor="baru-email">Email</Label>
                        <Input
                            id="baru-email"
                            type="email"
                            required
                            maxLength={160}
                            value={buat.data.email}
                            onChange={(event) => buat.setData('email', event.target.value)}
                        />
                        {buat.errors.email && (
                            <p role="alert" className="mt-1 text-sm text-red-600">
                                {buat.errors.email}
                            </p>
                        )}
                    </div>
                    <div>
                        <Label htmlFor="baru-sandi">Password (min. 8 karakter)</Label>
                        <Input
                            id="baru-sandi"
                            type="password"
                            autoComplete="new-password"
                            required
                            minLength={8}
                            maxLength={72}
                            value={buat.data.password}
                            onChange={(event) => buat.setData('password', event.target.value)}
                        />
                        {buat.errors.password && (
                            <p role="alert" className="mt-1 text-sm text-red-600">
                                {buat.errors.password}
                            </p>
                        )}
                    </div>
                    <div>
                        <Label htmlFor="baru-konfirmasi">Ulangi password</Label>
                        <Input
                            id="baru-konfirmasi"
                            type="password"
                            autoComplete="new-password"
                            required
                            minLength={8}
                            maxLength={72}
                            value={konfirmasiSandi}
                            onChange={(event) => setKonfirmasiSandi(event.target.value)}
                        />
                        {konfirmasiSandi.length > 0 && konfirmasiSandi !== buat.data.password && (
                            <p role="alert" className="mt-1 text-sm text-red-600">
                                Konfirmasi belum sama dengan password.
                            </p>
                        )}
                    </div>
                    <div>
                        <Label htmlFor="baru-peran">Peran</Label>
                        <select
                            id="baru-peran"
                            className={selectClass}
                            value={buat.data.role}
                            onChange={(event) => buat.setData('role', event.target.value)}
                        >
                            <option value="student">{LABEL_PERAN.student}</option>
                            <option value="mentor">{LABEL_PERAN.mentor}</option>
                            <option value="writer">{LABEL_PERAN.writer}</option>
                            <option value="creator">{LABEL_PERAN.creator}</option>
                        </select>
                        {buat.errors.role && (
                            <p role="alert" className="mt-1 text-sm text-red-600">
                                {buat.errors.role}
                            </p>
                        )}
                    </div>
                    <div className="flex justify-end gap-2 sm:col-span-2">
                        <Button type="button" variant="outline" onClick={() => setBuatOpen(false)}>
                            Batal
                        </Button>
                        <Button
                            type="submit"
                            disabled={
                                buat.processing ||
                                buat.data.password.length < 8 ||
                                buat.data.password !== konfirmasiSandi
                            }
                        >
                            {buat.processing ? 'Menyimpan…' : 'Tambah Pengguna'}
                        </Button>
                    </div>
                </form>
            </Dialog>

            <section className="mt-6 overflow-x-auto rounded-2xl border border-[#e6e3f1] bg-white shadow-[0_10px_30px_-18px_rgba(25,35,53,0.25)]">
                <form
                    onSubmit={submitFilter}
                    className="flex flex-wrap items-end gap-3 border-b border-[#e6e3f1] px-6 py-4"
                >
                    <div className="min-w-52 flex-1">
                        <Label htmlFor="cari">Cari nama/email</Label>
                        <Input
                            id="cari"
                            value={filter.data.q}
                            onChange={(event) => filter.setData('q', event.target.value)}
                            placeholder="Cari nama/email..."
                        />
                    </div>
                    <div className="w-40">
                        <Label htmlFor="filter-peran">Peran</Label>
                        <select
                            id="filter-peran"
                            aria-label="Filter peran pengguna"
                            className={selectClass}
                            value={filter.data.role}
                            onChange={(event) => filter.setData('role', event.target.value)}
                        >
                            <option value="">Semua Peran</option>
                            <option value="student">{LABEL_PERAN.student}</option>
                            <option value="mentor">{LABEL_PERAN.mentor}</option>
                            <option value="writer">{LABEL_PERAN.writer}</option>
                            <option value="creator">{LABEL_PERAN.creator}</option>
                            <option value="admin">{LABEL_PERAN.admin}</option>
                        </select>
                    </div>
                    <Button type="submit" variant="outline">
                        Terapkan
                    </Button>
                    <a
                        href={`/admin/pengguna/export${queryString(1, filters)}`}
                        className="inline-flex h-11 items-center justify-center rounded-lg border-2 border-[#d4dced] px-5 text-sm font-semibold transition hover:border-[#2f57ef] hover:text-[#2f57ef]"
                    >
                        Unduh CSV
                    </a>
                </form>

                <table className="w-full min-w-[680px] text-left text-sm">
                    <thead>
                        <tr className="border-b border-[#e6e3f1] text-xs tracking-wide text-[#556475] uppercase">
                            <th className="px-6 py-3 text-center font-bold">Pengguna</th>
                            <th className="px-6 py-3 text-center font-bold">Peran</th>
                            <th className="px-6 py-3 text-center font-bold">Status</th>
                            <th className="px-6 py-3 text-center font-bold">Bergabung</th>
                            <th className="px-6 py-3 text-center font-bold">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.length === 0 && (
                            <tr>
                                <td colSpan={5} className="px-6 py-10 text-center text-[#556475]">
                                    Tidak ada pengguna yang cocok.
                                </td>
                            </tr>
                        )}
                        {items.map((u) => (
                            <tr key={u.id} className="border-b border-[#e6e3f1]/60 last:border-0">
                                <td className="px-6 py-3">
                                    <div className="flex items-center gap-3">
                                        <span
                                            aria-hidden
                                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#ebeffa] font-mono text-[10px] font-bold text-[#2f57ef]"
                                        >
                                            {userInitials(u.name)}
                                        </span>
                                        <div className="grid min-w-0 leading-tight">
                                            <span className="truncate font-semibold">{u.name}</span>
                                            <span className="truncate font-mono text-[11px] text-[#556475]">
                                                {u.email}
                                            </span>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-3 text-center">
                                    <select
                                        aria-label={`Ubah peran ${u.name}`}
                                        className={`${selectClass} h-9 w-32 text-[13px]`}
                                        value={u.role}
                                        onChange={(event) => ubahPeran(u, event.target.value as Role)}
                                    >
                                        <option value="student">{LABEL_PERAN.student}</option>
                                        <option value="mentor">{LABEL_PERAN.mentor}</option>
                                        <option value="writer">{LABEL_PERAN.writer}</option>
                                        <option value="creator">{LABEL_PERAN.creator}</option>
                                        <option value="admin">{LABEL_PERAN.admin}</option>
                                    </select>
                                </td>
                                <td className="px-6 py-3 text-center">
                                    <span
                                        className={
                                            u.isActive
                                                ? 'inline-block rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.08em] text-emerald-700 uppercase'
                                                : 'inline-block rounded-full border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.08em] text-rose-600 uppercase'
                                        }
                                    >
                                        {u.isActive ? 'aktif' : 'nonaktif'}
                                    </span>
                                </td>
                                <td className="px-6 py-3 text-center whitespace-nowrap text-[13px] text-[#556475]">
                                    {formatTanggal(u.createdAt)}
                                </td>
                                <td className="px-6 py-3 text-center">
                                    <button
                                        type="button"
                                        onClick={() => ubahStatus(u)}
                                        className={
                                            u.isActive
                                                ? 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.08em] text-rose-500 uppercase transition hover:bg-rose-500/10'
                                                : 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.08em] text-emerald-600 uppercase transition hover:bg-emerald-500/10'
                                        }
                                    >
                                        {u.isActive ? (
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
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>

                {pages > 1 && (
                    <div className="flex items-center justify-between border-t border-[#e6e3f1] px-6 py-4 text-sm">
                        <span className="text-[#556475]">
                            Halaman {page} dari {pages}
                        </span>
                        <div className="flex gap-2">
                            {page > 1 && (
                                <Link
                                    href={`/admin/pengguna${queryString(page - 1, filters)}`}
                                    className="rounded-lg border-2 border-[#d4dced] px-4 py-2 font-semibold hover:border-[#2f57ef] hover:text-[#2f57ef]"
                                >
                                    Sebelumnya
                                </Link>
                            )}
                            {page < pages && (
                                <Link
                                    href={`/admin/pengguna${queryString(page + 1, filters)}`}
                                    className="rounded-lg border-2 border-[#d4dced] px-4 py-2 font-semibold hover:border-[#2f57ef] hover:text-[#2f57ef]"
                                >
                                    Berikutnya
                                </Link>
                            )}
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}
