import type { ResolvedComponent } from '@inertiajs/react';

import AuthLayout from '../../Layouts/AuthLayout';
import { KodeForm } from './KodeForm';

interface VerifikasiProps {
    token: string | null;
    email: string | null;
    expires_at: string | null;
    resend_available_at: string | null;
}

/**
 * Verifikasi email challenge generik (`GET /verifikasi?token=…`):
 * kontrak sama dengan langkah kode register — kode 6 digit + token challenge.
 */
export default function Verifikasi({ token, email, expires_at, resend_available_at }: VerifikasiProps) {
    return (
        <>
            <h1 className="text-2xl font-bold">Verifikasi kode OTP</h1>
            <KodeForm
                action="/verifikasi"
                backHref="/login"
                email={email}
                token={token}
                expiresAt={expires_at}
                resendAvailableAt={resend_available_at}
            />
        </>
    );
}

(Verifikasi as ResolvedComponent).layout = AuthLayout;
