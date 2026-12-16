import type { ResolvedComponent } from '@inertiajs/react';

import AuthLayout from '../../Layouts/AuthLayout';
import { KodeForm } from './KodeForm';

interface RegisterKodeProps {
    token: string | null;
    email: string | null;
    expires_at: string | null;
    resend_available_at: string | null;
}

/** Langkah 2 pendaftaran: masukkan kode OTP yang dikirim ke email. */
export default function RegisterKode({ token, email, expires_at, resend_available_at }: RegisterKodeProps) {
    return (
        <>
            <h1 className="text-2xl font-bold">Verifikasi kode OTP</h1>
            <KodeForm
                action="/register/kode"
                backHref="/register"
                email={email}
                token={token}
                expiresAt={expires_at}
                resendAvailableAt={resend_available_at}
            />
        </>
    );
}

(RegisterKode as ResolvedComponent).layout = AuthLayout;
