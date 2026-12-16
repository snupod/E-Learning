import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';

import type { PageProps } from '../types';

/**
 * Layout polos halaman auth (gelombang Auth mengaturnya per halaman:
 * `Login.layout = AuthLayout`). Tanpa Header/Footer; tetap tampilkan
 * banner flash dari shared props.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
    const { props } = usePage<PageProps>();
    const { flash, status } = props;
    const success = flash?.success ?? status;
    const error = flash?.error;

    return (
        <div className="grid min-h-screen place-items-center bg-[#f5f7fa] p-4 text-[#192335]">
            <div className="w-full max-w-md">
                <Link href="/" className="mb-6 flex items-center justify-center gap-2.5">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#192335] font-mono text-xs font-bold text-white">
                        AI
                    </span>
                    <span className="text-xl font-extrabold tracking-tight">
                        Arjuna{' '}
                        <span className="bg-gradient-to-r from-[#2443c8] to-[#7c2e9d] bg-clip-text text-transparent">
                            Insight
                        </span>
                    </span>
                </Link>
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
                <main className="rounded-2xl border border-[#e6e3f1] bg-white p-6 shadow-[0_10px_30px_-18px_rgba(25,35,53,0.25)] sm:p-8">
                    {children}
                </main>
            </div>
        </div>
    );
}
