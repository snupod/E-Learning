import '../css/app.css';

import { createInertiaApp, router, type ResolvedComponent } from '@inertiajs/react';

import AppLayout from './Layouts/AppLayout';
import PanelLayout from './Layouts/PanelLayout';
import type { PageProps } from './types';

/**
 * Halaman pasca-login yang memakai shell panel (sidebar + header konten)
 * alih-alih Header/Footer publik. Satu daftar di sini agar tiap halaman
 * tidak perlu mengimpor layout sendiri.
 */
const HALAMAN_PANEL = new Set([
    'Admin/Artikel',
    'Admin/ArtikelEditor',
    'Admin/Audit',
    'Admin/Dashboard',
    'Admin/Halaman',
    'Admin/Kategori',
    'Admin/Kupon',
    'Admin/KursusModerasi',
    'Admin/Payout',
    'Admin/Pembayaran',
    'Admin/Pengguna',
    'Admin/Sertifikat',
    'Belajar/BelajarSaya',
    'Belajar/Learn',
    'Belajar/SertifikatSaya',
    'Mentor/Dashboard',
    'Mentor/Kupon',
    'Mentor/Kursus',
    'Mentor/KursusBuilder',
    'Mentor/Pendapatan',
    'Mentor/Peserta',
    'Mentor/TanyaJawab',
    'Mentor/Ulasan',
    'Profil/ProfilSaya',
]);

void createInertiaApp<PageProps>({
    serverHead: true,
    progress: {
        color: '#F53003',
    },
    // Layout default (Inertia v3, persistent): halaman panel memakai
    // PanelLayout, sisanya AppLayout. Halaman auth menimpa dengan
    // `Page.layout = AuthLayout` — resolve tidak menimpa yang sudah ada.
    resolve: async (name) => {
        const pages = import.meta.glob<{ default: ResolvedComponent }>('./pages/**/*.tsx');
        const page = await pages[`./pages/${name}.tsx`]?.();
        if (!page) {
            throw new Error(`Page not found: ${name}`);
        }
        if (!page.default.layout) {
            page.default.layout = HALAMAN_PANEL.has(name) ? PanelLayout : AppLayout;
        }
        return page.default;
    },
});

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}
