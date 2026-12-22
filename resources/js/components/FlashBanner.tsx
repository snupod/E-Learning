import { usePage } from '@inertiajs/react';

import type { PageProps } from '../types';

/**
 * Banner flash bersama (success/error) dari shared props.
 * Dipakai AppLayout publik dan PanelLayout pasca-login.
 */
export function FlashBanner() {
    const { props } = usePage<PageProps>();
    const success = props.flash?.success ?? props.status;
    const error = props.flash?.error;

    if (!success && !error) return null;

    return (
        <>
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
        </>
    );
}
