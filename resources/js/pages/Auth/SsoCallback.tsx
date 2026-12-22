import { Link, router, type ResolvedComponent } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

import AuthLayout from '../../Layouts/AuthLayout';

/**
 * Target redirect SSO (`domain::sso::url_pengembalian`:
 * `{origin}/callback?token=...`). Token dibaca dari URL, ditukar lewat
 * kontrak existing `POST /auth/sso/exchange` (JSON, grup web), lalu lanjut
 * ke panel sesuai peran pengguna; gagal tampilkan pesan tanpa membocorkan
 * isi token.
 */
function xsrfToken(): string | undefined {
    const cookie = document.cookie.split('; ').find((part) => part.startsWith('XSRF-TOKEN='));
    return cookie ? decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)) : undefined;
}

export default function SsoCallback() {
    const [galat, setGalat] = useState('');
    const sudahJalan = useRef(false);

    useEffect(() => {
        if (sudahJalan.current) return;
        sudahJalan.current = true;

        const token = new URLSearchParams(window.location.search).get('token');
        if (!token) {
            setGalat('Token SSO tidak ditemukan. Silakan masuk kembali.');
            return;
        }

        const xsrf = xsrfToken();
        void (async () => {
            try {
                const res = await fetch('/auth/sso/exchange', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        ...(xsrf ? { 'X-XSRF-TOKEN': xsrf, 'X-CSRF-TOKEN': xsrf } : {}),
                    },
                    body: JSON.stringify({ token }),
                });
                if (!res.ok) throw new Error('exchange gagal');
                const data = (await res.json()) as { user?: { role?: string } };
                const peran = data.user?.role;
                router.visit(peran === 'admin' ? '/admin' : peran === 'mentor' ? '/mentor' : '/belajar');
            } catch {
                setGalat('Token SSO tidak valid atau sudah kedaluwarsa. Silakan masuk kembali.');
            }
        })();
    }, []);

    return (
        <div className="space-y-4 text-center">
            <h1 className="text-2xl font-bold">Memproses masuk SSO</h1>
            {galat ? (
                <>
                    <p role="alert" className="text-sm text-red-600">
                        {galat}
                    </p>
                    <Link className="text-sm text-[#2f57ef] underline" href="/login">
                        Ke halaman masuk
                    </Link>
                </>
            ) : (
                <p className="text-sm text-[#556475]">Menukar token, mohon tunggu…</p>
            )}
        </div>
    );
}

(SsoCallback as ResolvedComponent).layout = AuthLayout;
