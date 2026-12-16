import type { FormEvent } from 'react';
import { Link, useForm, type ResolvedComponent } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import AuthLayout from '../../Layouts/AuthLayout';

interface LupaSandiProps {
    email: string | null;
}

/** Langkah 1 pemulihan: minta kode pemulihan dikirim ke email. */
export default function LupaSandi({ email }: LupaSandiProps) {
    const { data, setData, post, processing, errors } = useForm({ email: email ?? '' });

    const submit = (event: FormEvent) => {
        event.preventDefault();
        post('/lupa-sandi');
    };

    return (
        <>
            <h1 className="mb-6 text-2xl font-bold">Lupa kata sandi</h1>
            <form onSubmit={submit} className="space-y-4">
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
                <Button type="submit" disabled={processing} className="w-full">
                    {processing ? 'Memproses…' : 'Kirim kode pemulihan'}
                </Button>
            </form>
            <Link href="/login" className="mt-5 block text-right text-sm underline">
                Kembali ke halaman masuk
            </Link>
        </>
    );
}

(LupaSandi as ResolvedComponent).layout = AuthLayout;
