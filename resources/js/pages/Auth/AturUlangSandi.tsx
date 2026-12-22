import { useEffect, useState, type FormEvent } from 'react';
import { Link, useForm, type ResolvedComponent } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import AuthLayout from '../../Layouts/AuthLayout';
import { PasswordInput } from './PasswordInput';

interface AturUlangSandiProps {
    email: string | null;
    challenge_id: string | null;
}

/** Langkah 2 pemulihan: masukkan kode pemulihan & atur sandi baru. */
export default function AturUlangSandi({ email, challenge_id }: AturUlangSandiProps) {
    const { data, setData, post, processing, errors, reset } = useForm({
        email: email ?? '',
        challenge_id: challenge_id ?? '',
        code: '',
        new_password: '',
        new_password_confirmation: '',
    });
    const resend = useForm({ email: email ?? '' });
    // Jeda kirim ulang 30 detik seperti aplikasi lama (hitung mundur lokal).
    const [resendIn, setResendIn] = useState(30);

    useEffect(() => {
        if (resendIn <= 0) return;
        const timer = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
        return () => window.clearTimeout(timer);
    }, [resendIn]);

    // Setelah kirim ulang, server menerbitkan challenge baru lewat query;
    // samakan isian form dengan prop terbaru agar kode berikutnya cocok.
    useEffect(() => {
        if (challenge_id) setData('challenge_id', challenge_id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [challenge_id]);

    useEffect(() => {
        resend.setData('email', data.email);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data.email]);

    const submit = (event: FormEvent) => {
        event.preventDefault();
        post('/atur-ulang-sandi', { onFinish: () => reset('new_password', 'new_password_confirmation') });
    };

    return (
        <>
            <h1 className="text-2xl font-bold">Atur kata sandi baru</h1>
            <p className="mt-1 mb-6 text-sm text-[#556475]">
                Buat kata sandi baru
                {email ? (
                    <>
                        {' '}
                        untuk <strong className="break-all">{email}</strong>
                    </>
                ) : (
                    ''
                )}
                .
            </p>
            <form onSubmit={submit} className="space-y-4">
                {!email && (
                    <div>
                        <Label htmlFor="email">Email</Label>
                        <Input
                            id="email"
                            type="email"
                            autoComplete="email"
                            required
                            maxLength={160}
                            disabled={processing}
                            value={data.email}
                            onChange={(event) => setData('email', event.target.value)}
                            placeholder="nama@rumah-sakit.id"
                        />
                        {errors.email && (
                            <p role="alert" className="mt-1 text-sm text-red-600">
                                {errors.email}
                            </p>
                        )}
                    </div>
                )}
                {!challenge_id && (
                    <div>
                        <Label htmlFor="challenge_id">ID pemulihan (challenge ID)</Label>
                        <Input
                            id="challenge_id"
                            required
                            disabled={processing}
                            value={data.challenge_id}
                            onChange={(event) => setData('challenge_id', event.target.value)}
                            placeholder="ID dari langkah sebelumnya"
                        />
                        {errors.challenge_id && (
                            <p role="alert" className="mt-1 text-sm text-red-600">
                                {errors.challenge_id}
                            </p>
                        )}
                    </div>
                )}
                <div>
                    <Label htmlFor="code">Kode pemulihan (6 digit)</Label>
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
                        Kode berlaku 10 menit. Maksimal 5 percobaan.
                    </p>
                    {errors.code && (
                        <p role="alert" className="mt-1 text-sm text-red-600">
                            {errors.code}
                        </p>
                    )}
                </div>
                <div>
                    <Label htmlFor="new_password">Kata sandi baru</Label>
                    <PasswordInput
                        id="new_password"
                        autoComplete="new-password"
                        minLength={8}
                        maxLength={72}
                        required
                        disabled={processing}
                        value={data.new_password}
                        onChange={(event) => setData('new_password', event.target.value)}
                    />
                    <p className="mt-1 text-xs text-[#556475]">Minimal 8 karakter.</p>
                    {errors.new_password && (
                        <p role="alert" className="mt-1 text-sm text-red-600">
                            {errors.new_password}
                        </p>
                    )}
                </div>
                <div>
                    <Label htmlFor="new_password_confirmation">Konfirmasi kata sandi</Label>
                    <PasswordInput
                        id="new_password_confirmation"
                        autoComplete="new-password"
                        minLength={8}
                        maxLength={72}
                        required
                        disabled={processing}
                        value={data.new_password_confirmation}
                        onChange={(event) => setData('new_password_confirmation', event.target.value)}
                    />
                    <p className="mt-1 text-xs text-[#556475]">Minimal 8 karakter.</p>
                    {errors.new_password_confirmation && (
                        <p role="alert" className="mt-1 text-sm text-red-600">
                            {errors.new_password_confirmation}
                        </p>
                    )}
                    {data.new_password_confirmation.length > 0 &&
                        data.new_password !== data.new_password_confirmation && (
                            <p role="alert" className="mt-1 text-sm text-red-600">
                                Konfirmasi belum sama dengan kata sandi baru.
                            </p>
                        )}
                </div>
                <Button
                    type="submit"
                    disabled={
                        processing ||
                        data.code.length !== 6 ||
                        data.new_password.length < 8 ||
                        data.new_password !== data.new_password_confirmation
                    }
                    className="w-full"
                >
                    {processing ? 'Memproses…' : 'Simpan kata sandi'}
                </Button>
            </form>
            <div className="mt-4 space-y-3 text-center">
                <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={resend.processing || !data.email || resendIn > 0}
                    onClick={() =>
                        resend.post('/lupa-sandi', { preserveScroll: true, onSuccess: () => setResendIn(30) })
                    }
                >
                    {resendIn > 0 ? `Kirim ulang dalam ${resendIn} detik` : 'Kirim ulang kode'}
                </Button>
                <Link href="/lupa-sandi" className="block text-sm text-[#2f57ef] underline">
                    Kembali / ganti email
                </Link>
            </div>
            <Link href="/login" className="mt-5 block text-right text-sm underline">
                Kembali ke halaman masuk
            </Link>
        </>
    );
}

(AturUlangSandi as ResolvedComponent).layout = AuthLayout;
