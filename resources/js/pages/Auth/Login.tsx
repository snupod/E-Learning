import type { FormEvent } from 'react';
import { Link, useForm, type ResolvedComponent } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import AuthLayout from '../../Layouts/AuthLayout';
import { PasswordInput } from './PasswordInput';

/** Port `LoginPage` lama (apps/web Auth.tsx) menjadi halaman Inertia mandiri `/login`. */
export default function Login() {
    const { data, setData, post, processing, errors, reset } = useForm({
        email: '',
        password: '',
        remember: false,
    });

    const submit = (event: FormEvent) => {
        event.preventDefault();
        post('/login', { onFinish: () => reset('password') });
    };

    return (
        <>
            <h1 className="text-2xl font-bold">Masuk ke lembar belajar</h1>
            <p className="mt-1 mb-6 text-sm text-[#556475]">Akses kursus, progres, dan sertifikat Anda.</p>
            <a
                href="/google"
                className="mb-4 flex h-11 items-center justify-center rounded-lg border-2 border-[#d4dced] text-sm font-semibold transition hover:border-[#2f57ef] hover:text-[#2f57ef]"
            >
                Masuk dengan Google
            </a>
            <form onSubmit={submit} className="space-y-4">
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
                    <Label htmlFor="password">Password</Label>
                    <PasswordInput
                        id="password"
                        autoComplete="current-password"
                        required
                        disabled={processing}
                        maxLength={72}
                        value={data.password}
                        onChange={(event) => setData('password', event.target.value)}
                    />
                    {errors.password && (
                        <p role="alert" className="mt-1 text-sm text-red-600">
                            {errors.password}
                        </p>
                    )}
                    <div className="mt-2 flex items-center justify-between">
                        <label className="flex items-center gap-2 text-sm text-[#556475]">
                            <input
                                type="checkbox"
                                checked={data.remember}
                                onChange={(event) => setData('remember', event.target.checked)}
                            />
                            Ingat saya
                        </label>
                        <Link href="/lupa-sandi" className="text-right text-sm underline">
                            Lupa kata sandi?
                        </Link>
                    </div>
                </div>
                <Button type="submit" disabled={processing} className="w-full">
                    {processing ? 'Memproses...' : 'Masuk'}
                </Button>
            </form>
            <p className="mt-4 text-center text-sm text-[#556475]">
                Belum punya akun?{' '}
                <Link className="text-[#2f57ef] underline" href="/register">
                    Daftar di sini
                </Link>
            </p>
        </>
    );
}

(Login as ResolvedComponent).layout = AuthLayout;
