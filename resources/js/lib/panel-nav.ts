import {
    Award,
    BookOpen,
    ClipboardCheck,
    Compass,
    FileText,
    GraduationCap,
    LayoutDashboard,
    MessageCircleQuestionMark,
    Newspaper,
    ScrollText,
    Star,
    Tags,
    Ticket,
    UserRound,
    Users,
    Wallet,
    type LucideIcon,
} from 'lucide-react';

import type { AuthUser } from '../types';

/**
 * Menu panel per peran, hasil port dari `MENTOR_NAV`/`TABS` panel lama
 * (apps/web: Mentor.tsx, Admin.tsx) yang kini hidup di satu tempat.
 * Siswa tidak punya sidebar di aplikasi lama (halaman belajar memakai Header
 * publik); menunya di sini disusun dari rute pasca-login yang ada.
 */

export interface PanelNavItem {
    key: string;
    label: string;
    href: string;
    icon: LucideIcon;
    /** Awalan path yang dianggap aktif untuk item ini; bawaan `[href]`. */
    match?: string[];
    /** Nama grup; item berurutan dengan grup sama disatukan di sidebar. */
    group?: string;
    /** Sumber angka badge di sidebar; diisi komponen dari data yang tersedia. */
    badgeSumber?: 'pertanyaan-belum-dijawab';
}

export interface PanelNav {
    caption: string;
    items: PanelNavItem[];
}

const SISWA: PanelNavItem[] = [
    { key: 'belajar', label: 'Belajar Saya', href: '/belajar', icon: BookOpen, group: 'Belajar' },
    { key: 'sertifikat', label: 'Sertifikat Saya', href: '/sertifikat-saya', icon: Award, group: 'Belajar' },
    { key: 'katalog', label: 'Jelajahi Katalog', href: '/courses', icon: Compass, group: 'Jelajahi' },
    { key: 'profil', label: 'Profil Saya', href: '/profil', icon: UserRound, group: 'Akun' },
];

const MENTOR: PanelNavItem[] = [
    { key: 'dashboard', label: 'Dashboard', href: '/mentor', icon: LayoutDashboard, group: 'Utama' },
    {
        key: 'kursus',
        label: 'Daftar Kursus',
        href: '/mentor/kursus',
        icon: GraduationCap,
        match: ['/mentor/kursus', '/mentor/courses'],
        group: 'Kursus',
    },
    {
        key: 'tanya-jawab',
        label: 'Tanya Jawab',
        href: '/mentor/tanya-jawab',
        icon: MessageCircleQuestionMark,
        group: 'Interaksi',
        badgeSumber: 'pertanyaan-belum-dijawab',
    },
    { key: 'ulasan', label: 'Ulasan', href: '/mentor/ulasan', icon: Star, group: 'Interaksi' },
    { key: 'peserta', label: 'Peserta', href: '/mentor/peserta', icon: Users, group: 'Interaksi' },
    { key: 'kupon', label: 'Kupon', href: '/mentor/kupon', icon: Ticket, group: 'Monetisasi' },
    { key: 'pendapatan', label: 'Pendapatan', href: '/mentor/pendapatan', icon: Wallet, group: 'Monetisasi' },
];

const ADMIN: PanelNavItem[] = [
    { key: 'dashboard', label: 'Dashboard', href: '/admin', icon: LayoutDashboard, group: 'Utama' },
    { key: 'kursus', label: 'Review Kursus', href: '/admin/kursus', icon: ClipboardCheck, group: 'Utama' },
    { key: 'pengguna', label: 'Pengguna', href: '/admin/pengguna', icon: Users, group: 'Pengguna' },
    { key: 'pembayaran', label: 'Pembayaran', href: '/admin/pembayaran', icon: Wallet, group: 'Keuangan' },
    { key: 'kupon', label: 'Kupon', href: '/admin/kupon', icon: Ticket, group: 'Keuangan' },
    { key: 'kategori', label: 'Kategori', href: '/admin/kategori', icon: Tags, group: 'Konten' },
    { key: 'halaman', label: 'Halaman', href: '/admin/halaman', icon: FileText, group: 'Konten' },
    { key: 'artikel', label: 'Artikel', href: '/admin/artikel', icon: Newspaper, group: 'Konten' },
    { key: 'sertifikat', label: 'Sertifikat', href: '/admin/sertifikat', icon: Award, group: 'Konten' },
    { key: 'audit', label: 'Audit Log', href: '/admin/audit-logs', icon: ScrollText, group: 'Sistem' },
];

const PENULIS: PanelNavItem[] = [
    { key: 'artikel', label: 'Artikel', href: '/admin/artikel', icon: Newspaper, group: 'Konten' },
];

/** Label tampilan peran (UI lama: student = "Peserta"). */
export const LABEL_PERAN: Record<AuthUser['role'], string> = {
    student: 'Peserta',
    mentor: 'Mentor',
    creator: 'Pembuat Kursus',
    writer: 'Penulis',
    admin: 'Admin',
};

/** Tautan panel per peran untuk Header dan menu akun. */
export function panelPeran(role: AuthUser['role'] | undefined): { label: string; href: string } | null {
    if (role === 'admin') return { label: 'Panel Admin', href: '/admin' };
    if (role === 'writer') return { label: 'Panel Penulis', href: '/admin/artikel' };
    if (role === 'creator' || role === 'mentor') return { label: 'Panel Mentor', href: '/mentor' };
    if (role === 'student') return { label: 'Panel Siswa', href: '/belajar' };
    return null;
}

export function navPanel(role: AuthUser['role'] | undefined): PanelNav {
    if (role === 'admin') return { caption: 'Panel Admin', items: ADMIN };
    if (role === 'writer') return { caption: 'Panel Penulis', items: PENULIS };
    if (role === 'creator' || role === 'mentor') return { caption: 'Panel Mentor', items: MENTOR };
    return { caption: 'Panel Siswa', items: SISWA };
}

/** Label cadangan breadcrumb saat URL berada di luar menu utama peran saat ini. */
export function labelAktifFallback(url: string): string | null {
    const path = (url.split('?')[0] ?? '/').replace(/\/+$/, '') || '/';
    if (path.startsWith('/mentor/courses/')) return 'Editor Kursus';
    if (path === '/mentor/kursus' || path.startsWith('/mentor/kursus/')) return 'Daftar Kursus';
    if (path.startsWith('/mentor/')) return itemAktif(MENTOR, url)?.label ?? 'Panel Mentor';
    if (path === '/mentor') return 'Panel Mentor';
    if (path === '/belajar' || path.startsWith('/belajar/')) return 'Belajar Saya';
    if (path === '/sertifikat-saya') return 'Sertifikat Saya';
    if (path === '/profil') return 'Profil Saya';
    if (path.startsWith('/admin/')) return itemAktif(ADMIN, url)?.label ?? 'Panel Admin';
    if (path === '/admin') return 'Panel Admin';
    return null;
}

/** Item dengan awalan path terpanjang yang cocok dengan URL saat ini. */
export function itemAktif(items: PanelNavItem[], url: string): PanelNavItem | null {
    const path = (url.split('?')[0] ?? '/').replace(/\/+$/, '') || '/';
    let aktif: PanelNavItem | null = null;
    let panjang = -1;
    for (const item of items) {
        for (const awalan of item.match ?? [item.href]) {
            if ((path === awalan || path.startsWith(`${awalan}/`)) && awalan.length > panjang) {
                aktif = item;
                panjang = awalan.length;
            }
        }
    }
    return aktif;
}
