import { usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { Footer } from '../components/Footer';
import { Header } from '../components/Header';
import { ConfirmHost } from '../components/ui/confirm-dialog';
import { Toaster } from '../components/ui/toaster';
import type { PageProps } from '../types';

/**
 * Shell utama semua halaman (layout default Inertia — lihat app.tsx).
 * Port dari pola `Shelled` + Header/Footer lama di apps/web/src/App.tsx.
 * Banner membaca shared props `flash` (success/error) dan legacy `status`.
 * ConfirmHost/Toaster dipasang sekali di sini seperti root SPA lama.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
    const { props } = usePage<PageProps>();
    const { flash, status } = props;
    const success = flash?.success ?? status;
    const error = flash?.error;

    return (
        <div className="flex min-h-screen flex-col bg-[#f5f7fa] text-[#192335]">
            <Header />
            <ConfirmHost />
            <Toaster />
            {success && (
                <div
                    role="status"
                    className="border-b border-[#bfe6c8] bg-[#e9f9ee] px-4 py-3 text-center text-sm font-semibold text-[#146c2e] sm:px-10"
                >
                    {success}
                </div>
            )}
            {error && (
                <div
                    role="alert"
                    className="border-b border-[#f6c1c3] bg-[#feecec] px-4 py-3 text-center text-sm font-semibold text-[#b00020] sm:px-10"
                >
                    {error}
                </div>
            )}
            <main className="flex-1">{children}</main>
            <Footer />
        </div>
    );
}
