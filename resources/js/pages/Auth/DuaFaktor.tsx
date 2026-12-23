import type { FormEvent } from 'react';
import { Link, useForm, type ResolvedComponent } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import AuthLayout from '../../Layouts/AuthLayout';

/**
 * Langkah kedua masuk (`/login/2fa`): setelah email & sandi sah, pengguna
 * memasukkan kode TOTP dari aplikasi authenticator atau satu kode pemulihan.
 */
export default function DuaFaktor() {
    const { data, setData, post, processing, errors } = useForm({ code: '' });

    const submit = (event: FormEvent) => {
        event.preventDefault();
        post('/login/2fa');
    };

    return (
        <>
            <h1 className="text-2xl font-bold">Verifikasi dua faktor</h1>
            <p className="mt-1 mb-6 text-sm text-[#556475]">
                Masukkan kode 6 digit dari aplikasi authenticator, atau salah satu kode pemulihan Anda.
            </p>
            <form onSubmit={submit} className="space-y-4">
                <div>
                    <Label htmlFor="code">Kode 2FA / kode pemulihan</Label>
                    <Input
                        id="code"
                        type="text"
                        autoComplete="one-time-code"
                        required
                        autoFocus
                        disabled={processing}
                        maxLength={20}
                        value={data.code}
                        onChange={(event) => setData('code', event.target.value)}
                        placeholder="123456 atau ABCDE-FGHIJ"
                        className="text-center font-mono text-lg tracking-[0.25em]"
                    />
                    {errors.code && (
                        <p role="alert" className="mt-1 text-sm text-red-600">
                            {errors.code}
                        </p>
                    )}
                </div>
                <Button type="submit" disabled={processing} className="w-full">
                    {processing ? 'Memproses...' : 'Verifikasi & Masuk'}
                </Button>
            </form>
            <p className="mt-4 text-center text-sm text-[#556475]">
                Bukan akun Anda?{' '}
                <Link className="text-[#2f57ef] underline" href="/login">
                    Kembali ke login
                </Link>
            </p>
        </>
    );
}

(DuaFaktor as ResolvedComponent).layout = AuthLayout;
