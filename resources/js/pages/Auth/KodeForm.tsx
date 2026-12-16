import { useEffect, useState, type FormEvent } from 'react';
import { Link, useForm } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';

/** Props bersama halaman kode OTP (RegisterKode & Verifikasi). */
export interface KodeFormProps {
    /** Endpoint POST verifikasi (`/register/kode` atau `/verifikasi`). */
    action: string;
    /** Tautan kembali/ganti email. */
    backHref: string;
    email: string | null;
    /** Token challenge dari query; null bila kunjungan langsung (diisi manual). */
    token: string | null;
    expiresAt: string | null;
    resendAvailableAt: string | null;
}

function parseTanggal(value: string | null): number {
    if (!value) return NaN;
    return Date.parse(value.includes('T') ? value : value.replace(' ', 'T'));
}

/**
 * Form kode OTP 6 digit bersama langkah kedua register & verifikasi challenge.
 * Kirim ulang memakai endpoint challenge yang sama (`POST /verifikasi/kirim-ulang`).
 */
export function KodeForm({ action, backHref, email, token, expiresAt, resendAvailableAt }: KodeFormProps) {
    const { data, setData, post, processing, errors } = useForm({
        challenge_id: token ?? '',
        code: '',
    });
    const resend = useForm({ challenge_id: token ?? '' });
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!expiresAt && !resendAvailableAt) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [expiresAt, resendAvailableAt]);

    const resendIn = resendAvailableAt ? Math.max(0, Math.ceil((parseTanggal(resendAvailableAt) - now) / 1000)) : 0;
    const expired = expiresAt ? parseTanggal(expiresAt) <= now : false;

    const submit = (event: FormEvent) => {
        event.preventDefault();
        post(action);
    };

    return (
        <>
            {email && (
                <p className="mt-1 mb-6 text-sm text-[#556475]">
                    Masukkan kode 6 digit yang dikirim ke <strong className="break-all">{email}</strong>. Periksa folder
                    spam jika belum masuk.
                </p>
            )}
            <form onSubmit={submit} className="space-y-4">
                {!token && (
                    <div>
                        <Label htmlFor="challenge_id">Token verifikasi (challenge ID)</Label>
                        <Input
                            id="challenge_id"
                            required
                            value={data.challenge_id}
                            onChange={(event) => setData('challenge_id', event.target.value)}
                            placeholder="Token dari email/tautan"
                        />
                        {errors.challenge_id && (
                            <p role="alert" className="mt-1 text-sm text-red-600">
                                {errors.challenge_id}
                            </p>
                        )}
                    </div>
                )}
                <div>
                    <Label htmlFor="code">Kode OTP (6 digit)</Label>
                    <Input
                        id="code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6}"
                        minLength={6}
                        maxLength={6}
                        required
                        autoFocus
                        disabled={processing}
                        value={data.code}
                        onChange={(event) => setData('code', event.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="text-center font-mono text-2xl font-bold tracking-[0.5em]"
                        aria-describedby="code-help"
                    />
                    <p id="code-help" role="status" className="mt-2 text-xs text-[#556475]">
                        {expired
                            ? 'Kode sudah kedaluwarsa. Kirim ulang untuk mendapat kode baru.'
                            : 'Kode berlaku 10 menit. Maksimal 5 percobaan.'}
                    </p>
                    {errors.code && (
                        <p role="alert" className="mt-1 text-sm text-red-600">
                            {errors.code}
                        </p>
                    )}
                </div>
                <Button type="submit" disabled={processing || expired || data.code.length !== 6} className="w-full">
                    {processing ? 'Memproses...' : 'Verifikasi & masuk'}
                </Button>
            </form>
            <div className="mt-4 space-y-3 text-center">
                <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={resend.processing || resendIn > 0 || !data.challenge_id}
                    onClick={() => resend.post('/verifikasi/kirim-ulang', { preserveScroll: true })}
                >
                    {resendIn > 0 ? `Kirim ulang dalam ${resendIn} detik` : 'Kirim ulang kode'}
                </Button>
                <Link href={backHref} className="block text-sm text-[#2f57ef] underline">
                    Kembali / ganti email
                </Link>
            </div>
        </>
    );
}
