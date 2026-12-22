import { usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { Footer } from '../components/Footer';
import { Header } from '../components/Header';
import { ConfirmHost } from '../components/ui/confirm-dialog';
import { Toaster } from '../components/ui/toaster';
import type { PageProps } from '../types';

/**
 * Layout halaman auth: Header + Footer publik dan kartu polos di tengah,
 * sama seperti apps/web lama (AuthPage memakai Header lalu ChartCard max-w-md
 * di dalam main max-w-6xl, dibungkus `Shelled` yang menambah Footer).
 * Banner flash dari shared props tetap ditampilkan.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
    const { props } = usePage<PageProps>();
    const { flash, status } = props;
    const success = flash?.success ?? status;
    const error = flash?.error;

    return (
        <div className="flex min-h-screen flex-col bg-[#f5f7fa] text-[#192335]">
            <Header />
            <ConfirmHost />
            <Toaster />
            <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-14">
                <div className="w-full max-w-md">
                    {success && (
                        <div
                            role="status"
                            className="mb-4 rounded-lg border border-[#bfe6c8] bg-[#e9f9ee] px-4 py-3 text-center text-sm font-semibold text-[#146c2e]"
                        >
                            {success}
                        </div>
                    )}
                    {error && (
                        <div
                            role="alert"
                            className="mb-4 rounded-lg border border-[#f6c1c3] bg-[#feecec] px-4 py-3 text-center text-sm font-semibold text-[#b00020]"
                        >
                            {error}
                        </div>
                    )}
                    <div className="rounded-2xl border border-[#e6e3f1] bg-white p-6 shadow-[0_10px_30px_-18px_rgba(25,35,53,0.25)] sm:p-8">
                        {children}
                    </div>
                </div>
            </main>
            <Footer />
        </div>
    );
}
