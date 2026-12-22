import { Link } from '@inertiajs/react';

import { AdminNav } from './KursusModerasi';

/**
 * Indeks panel admin `/admin` (padanan tab Dashboard Admin lama).
 * Hanya tautan bagian: angka ringkasan lintas modul (kursus, pengguna,
 * pendapatan) tidak diambil di sini — tiap halaman bagian memuat datanya
 * sendiri, dan dashboard agregat bisa menyusul lewat kontrak kernel.
 */

const BAGIAN = [
    {
        to: '/admin/kursus',
        judul: 'Review Kursus',
        isi: 'Setujui, tolak, atau tandai unggulan kursus yang menunggu review.',
    },
    {
        to: '/admin/kategori',
        judul: 'Kategori',
        isi: 'Tambah, ubah, dan hapus kategori katalog.',
    },
    {
        to: '/admin/kupon',
        judul: 'Kupon',
        isi: 'Kelola kupon diskon semua mentor: aktif/nonaktif, hapus, buat.',
    },
    {
        to: '/admin/halaman',
        judul: 'Halaman',
        isi: 'Sunting konten halaman statis publik (privasi, ketentuan, dst.).',
    },
    {
        to: '/admin/artikel',
        judul: 'Artikel',
        isi: 'Tulis dan kelola artikel blog publik.',
    },
    {
        to: '/admin/pengguna',
        judul: 'Pengguna',
        isi: 'Cari pengguna, ubah peran/status, tambah akun, ekspor CSV.',
    },
    {
        to: '/admin/pembayaran',
        judul: 'Pembayaran',
        isi: 'Riwayat transaksi kursus dan unduh invoice.',
    },
    {
        to: '/admin/payout',
        judul: 'Payout',
        isi: 'Catat pencairan mentor, bayar, atau tolak pengajuan.',
    },
    {
        to: '/admin/sertifikat',
        judul: 'Sertifikat',
        isi: 'Semua sertifikat terbit beserta pemilik dan kursusnya.',
    },
    {
        to: '/admin/audit-logs',
        judul: 'Audit Log',
        isi: 'Log aktivitas admin dan sistem dengan filter.',
    },
] as const;

export default function Dashboard() {
    return (
        <main className="mx-auto w-full max-w-7xl px-4 py-8 xl:px-6">
            <AdminNav active="dashboard" />
            <h1 className="text-2xl font-extrabold tracking-tight text-[#192335]">Panel Admin</h1>
            <p className="mt-1 text-sm text-[#556475]">Semua bagian administrasi LMS.</p>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {BAGIAN.map((b) => (
                    <Link
                        key={b.to}
                        href={b.to}
                        className="rounded-[12px] border border-[#e6e3f1] bg-white p-5 shadow-sm transition hover:border-[#2f57ef] hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#2f57ef]/40 focus-visible:outline-none"
                    >
                        <p className="font-bold text-[#192335]">{b.judul}</p>
                        <p className="mt-1 text-sm text-[#556475]">{b.isi}</p>
                    </Link>
                ))}
            </div>
        </main>
    );
}
