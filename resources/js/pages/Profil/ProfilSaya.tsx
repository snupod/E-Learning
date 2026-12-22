import { useState, type FormEvent } from 'react';
import { router, useForm } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import { mediaSrc } from '../../lib/utils';

interface Profil {
    id: number;
    name: string;
    email: string;
    role: string;
    bio: string;
    avatarUrl: string;
    isActive: boolean;
    hasUserPassword: boolean;
    createdAt: string;
}

/** Kelas textarea polos lokal (ui/textarea.tsx milik agen katalog; jangan duplikasi file itu). */
const textareaClass =
    'min-w-0 w-full rounded-lg border border-[#d4dced] bg-white p-3.5 text-base transition outline-none placeholder:text-[#556475] hover:border-[#2f57ef] focus:border-[#2f57ef] focus:ring-2 focus:ring-[#2f57ef]/40 sm:text-[15px]';

/**
 * Port ProfilForms lama (apps/web): edit profil + ganti sandi.
 * Avatar mempertahankan alur lama — presign JSON media → PUT file → PATCH /profil.
 */
export default function ProfilSaya({ profil }: { profil: Profil }) {
    const profile = useForm({ name: profil.name, bio: profil.bio });
    const password = useForm({ current_password: '', new_password: '', new_password_confirmation: '' });
    const [uploading, setUploading] = useState(false);
    const [avatarError, setAvatarError] = useState('');
    const noCurrent = !profil.hasUserPassword;
    const bisaGanti =
        (noCurrent || password.data.current_password.length > 0) &&
        password.data.new_password.length >= 8 &&
        password.data.new_password === password.data.new_password_confirmation;

    const submitProfile = (event: FormEvent) => {
        event.preventDefault();
        profile.patch('/profil', { preserveScroll: true });
    };

    const submitPassword = (event: FormEvent) => {
        event.preventDefault();
        password.post('/profil/ganti-sandi', { preserveScroll: true, onSuccess: () => password.reset() });
    };

    const pickAvatar = async (file: File | undefined) => {
        if (!file) return;
        setUploading(true);
        setAvatarError('');
        try {
            const res = await fetch('/api/media/presign-upload', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                    kind: 'avatar',
                    filename: file.name,
                    content_type: file.type,
                    size: file.size,
                }),
            });
            if (!res.ok) throw new Error('Presign gagal');
            const presign = (await res.json()) as { key: string; url: string };
            const put = await fetch(presign.url, {
                method: 'PUT',
                headers: { 'Content-Type': file.type },
                body: file,
            });
            if (!put.ok) throw new Error('Unggah avatar gagal');
            router.patch('/profil', { avatar_url: presign.key }, { preserveScroll: true });
        } catch {
            setAvatarError('Gagal mengganti foto. Silakan coba lagi.');
        } finally {
            setUploading(false);
        }
    };

    const initials = (profile.data.name || profil.name || 'A').slice(0, 2).toUpperCase();

    return (
        <div className="mx-auto w-full max-w-4xl px-4 py-10">
            <h1 className="text-3xl font-extrabold tracking-tight">Profil Saya</h1>

            <section className="mt-6 rounded-2xl border border-[#e6e3f1] bg-white px-6 py-8 shadow-[0_10px_30px_-18px_rgba(25,35,53,0.25)]">
                <div className="mb-6 flex items-center gap-4">
                    {profil.avatarUrl ? (
                        <img
                            src={mediaSrc(profil.avatarUrl)}
                            alt={profil.name}
                            className="h-16 w-16 rounded-full border-2 border-[#d4dced] object-cover"
                        />
                    ) : (
                        <span className="grid h-16 w-16 place-items-center rounded-full bg-[#ebeffa] font-mono text-lg font-bold">
                            {initials}
                        </span>
                    )}
                    <label className="cursor-pointer font-mono text-[11px] font-bold tracking-[0.14em] text-[#2f57ef] uppercase underline">
                        {uploading ? 'Mengunggah…' : 'Ganti Foto'}
                        <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            disabled={uploading}
                            onChange={(event) => void pickAvatar(event.target.files?.[0])}
                        />
                    </label>
                    <span className="ml-auto font-mono text-[10px] text-[#556475]">JPG/PNG/WEBP · ≤ 2 MB</span>
                </div>
                {avatarError && (
                    <p role="alert" className="mb-4 text-sm text-red-600">
                        {avatarError}
                    </p>
                )}
                <form onSubmit={submitProfile}>
                    <div className="grid gap-4 md:grid-cols-2">
                        <div>
                            <Label htmlFor="nama">Nama tampilan</Label>
                            <Input
                                id="nama"
                                maxLength={80}
                                value={profile.data.name}
                                onChange={(event) => profile.setData('name', event.target.value)}
                            />
                            {profile.errors.name && (
                                <p role="alert" className="mt-1 text-sm text-red-600">
                                    {profile.errors.name}
                                </p>
                            )}
                        </div>
                        <div>
                            <Label htmlFor="email">Email (tidak bisa diubah)</Label>
                            <Input id="email" value={profil.email} disabled />
                        </div>
                        <div className="md:col-span-2">
                            <Label htmlFor="bio">Bio</Label>
                            <textarea
                                id="bio"
                                rows={4}
                                maxLength={400}
                                className={textareaClass}
                                value={profile.data.bio}
                                onChange={(event) => profile.setData('bio', event.target.value)}
                                placeholder="Spesialisasi, institusi, minat belajar…"
                            />
                            {profile.errors.bio && (
                                <p role="alert" className="mt-1 text-sm text-red-600">
                                    {profile.errors.bio}
                                </p>
                            )}
                        </div>
                    </div>
                    <div className="mt-4 flex items-center gap-3">
                        <Button type="submit" disabled={profile.processing || uploading}>
                            {profile.processing ? 'Menyimpan…' : 'Simpan Profil'}
                        </Button>
                    </div>
                </form>
            </section>

            <section className="mt-6 rounded-2xl border border-[#e6e3f1] bg-white px-6 py-8 shadow-[0_10px_30px_-18px_rgba(25,35,53,0.25)]">
                <h2 className="text-xl font-extrabold">Ganti Password</h2>
                <form onSubmit={submitPassword} className="mt-4 grid max-w-xl gap-4">
                    {!noCurrent && (
                        <div>
                            <Label htmlFor="cp-cur">Password saat ini</Label>
                            <Input
                                id="cp-cur"
                                type="password"
                                autoComplete="current-password"
                                value={password.data.current_password}
                                onChange={(event) => password.setData('current_password', event.target.value)}
                            />
                            {password.errors.current_password && (
                                <p role="alert" className="mt-1 text-sm text-red-600">
                                    {password.errors.current_password}
                                </p>
                            )}
                        </div>
                    )}
                    {noCurrent && (
                        <p className="text-sm text-[#556475]">
                            Akunmu terhubung ke Google. Atur password pertama kali untuk bisa masuk dengan email &amp;
                            password.
                        </p>
                    )}
                    <div>
                        <Label htmlFor="cp-new">Password baru (min. 8 karakter)</Label>
                        <Input
                            id="cp-new"
                            type="password"
                            autoComplete="new-password"
                            minLength={8}
                            maxLength={72}
                            value={password.data.new_password}
                            onChange={(event) => password.setData('new_password', event.target.value)}
                        />
                        {password.errors.new_password && (
                            <p role="alert" className="mt-1 text-sm text-red-600">
                                {password.errors.new_password}
                            </p>
                        )}
                    </div>
                    <div>
                        <Label htmlFor="cp-conf">Ulangi password baru</Label>
                        <Input
                            id="cp-conf"
                            type="password"
                            autoComplete="new-password"
                            minLength={8}
                            maxLength={72}
                            value={password.data.new_password_confirmation}
                            onChange={(event) => password.setData('new_password_confirmation', event.target.value)}
                        />
                        {password.errors.new_password_confirmation && (
                            <p role="alert" className="mt-1 text-sm text-red-600">
                                {password.errors.new_password_confirmation}
                            </p>
                        )}
                    </div>
                    {password.data.new_password &&
                        password.data.new_password_confirmation &&
                        password.data.new_password !== password.data.new_password_confirmation && (
                            <p role="alert" className="text-sm text-red-600">
                                Konfirmasi belum sama dengan password baru.
                            </p>
                        )}
                    <div className="flex flex-wrap items-center gap-3">
                        <Button type="submit" disabled={password.processing || !bisaGanti}>
                            {password.processing ? 'Menyimpan…' : 'Ganti Password'}
                        </Button>
                    </div>
                </form>
            </section>
        </div>
    );
}
