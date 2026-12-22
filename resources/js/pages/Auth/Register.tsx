import type { FormEvent } from 'react';
import { Link, useForm, usePage, type ResolvedComponent } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import AuthLayout from '../../Layouts/AuthLayout';
import { PasswordInput } from './PasswordInput';

/**
 * Port `RegisterPage` lama (apps/web Auth.tsx): langkah 1 pendaftaran.
 * POST mengirim kode OTP (challenge) lalu redirect ke `/register/kode`.
 */
export default function Register() {
    const { url } = usePage();
    // Port kebiasaan lama: tautan masuk membawa query halaman (`next`, `force`).
    const query = url.includes('?') ? url.slice(url.indexOf('?')) : '';
    const { data, setData, post, processing, errors, reset } = useForm({
        name: '',
        email: '',
        password: '',
    });

    const submit = (event: FormEvent) => {
        event.preventDefault();
        post('/register', { onFinish: () => reset('password') });
    };

    return (
        <>
            <h1 className="mb-6 text-2xl font-bold">Daftar akun baru</h1>
            <a
                href="/google"
                className="mb-4 flex h-11 items-center justify-center rounded-lg border-2 border-[#d4dced] text-sm font-semibold transition hover:border-[#2f57ef] hover:text-[#2f57ef]"
            >
                Daftar dengan Google
            </a>
            <div className="mb-4 flex items-center gap-3 text-xs text-[#556475]">
                <span className="h-px flex-1 bg-[#e6e3f1]" />
                atau gunakan email
                <span className="h-px flex-1 bg-[#e6e3f1]" />
            </div>
            <form onSubmit={submit} className="space-y-4">
                <div>
                    <Label htmlFor="name">Nama lengkap</Label>
                    <Input
                        id="name"
                        autoComplete="name"
                        required
                        minLength={2}
                        maxLength={80}
                        disabled={processing}
                        value={data.name}
                        onChange={(event) => setData('name', event.target.value)}
                        placeholder="dr. Ananda Putri"
                    />
                    {errors.name && (
                        <p role="alert" className="mt-1 text-sm text-red-600">
                            {errors.name}
                        </p>
                    )}
                </div>
                <div>
                    <Label htmlFor="email">Email</Label>
                    <Input
                        id="email"
                        type="email"
                        autoComplete="email"
                        required
                        disabled={processing}
                        maxLength={160}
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
                <div>
                    <Label htmlFor="password">Password (min. 8 karakter)</Label>
                    <PasswordInput
                        id="password"
                        autoComplete="new-password"
                        required
                        disabled={processing}
                        minLength={8}
                        maxLength={72}
                        value={data.password}
                        onChange={(event) => setData('password', event.target.value)}
                    />
                    {errors.password && (
                        <p role="alert" className="mt-1 text-sm text-red-600">
                            {errors.password}
                        </p>
                    )}
                </div>
                <p className="text-xs leading-relaxed text-[#556475]">
                    Dengan mendaftar, Anda menyetujui{' '}
                    <Link href="/ketentuan" className="font-semibold text-[#2f57ef] underline">
                        Syarat &amp; Ketentuan
                    </Link>{' '}
                    serta{' '}
                    <Link href="/privasi" className="font-semibold text-[#2f57ef] underline">
                        Kebijakan Privasi
                    </Link>{' '}
                    Arjuna Insight.
                </p>
                <Button type="submit" disabled={processing} className="w-full">
                    {processing ? 'Memproses...' : 'Daftar'}
                </Button>
            </form>
            <p className="mt-4 text-center text-sm text-[#556475]">
                Sudah terdaftar?{' '}
                <Link className="text-[#2f57ef] underline" href={`/login${query}`}>
                    Masuk
                </Link>
            </p>
            <details className="mt-3 text-center text-sm text-[#556475]">
                <summary className="cursor-pointer font-medium select-none hover:text-[#192335]">
                    Ingin mengajar?
                </summary>
                <p className="mt-1.5 text-xs">Hubungi admin untuk dibuatkan akun mentor.</p>
            </details>
        </>
    );
}

(Register as ResolvedComponent).layout = AuthLayout;
