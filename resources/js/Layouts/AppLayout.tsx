import type { ReactNode } from 'react';

import { FlashBanner } from '../components/FlashBanner';
import { Footer } from '../components/Footer';
import { Header } from '../components/Header';
import { ConfirmHost } from '../components/ui/confirm-dialog';
import { Toaster } from '../components/ui/toaster';

/**
 * Shell utama halaman publik (layout default Inertia — lihat app.tsx).
 * Port dari pola `Shelled` + Header/Footer lama di apps/web/src/App.tsx.
 * Banner flash dibaca bersama dari `FlashBanner` (shared props `flash`/
 * `status`), ConfirmHost/Toaster dipasang sekali di sini seperti root SPA lama.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
    return (
        <div className="flex min-h-screen flex-col bg-[#f5f7fa] text-[#192335]">
            <Header />
            <ConfirmHost />
            <Toaster />
            <FlashBanner />
            <main className="flex-1">{children}</main>
            <Footer />
        </div>
    );
}
