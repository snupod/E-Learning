import { useEffect, useState, type FormEvent } from 'react';
import { router, useForm } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { confirmDialog } from '../../components/ui/confirm-dialog';
import { Input, Label } from '../../components/ui/input';
import { formatRupiah, formatTanggal, mediaSrc } from '../../lib/utils';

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

/** Pengaturan 2FA yang belum dikonfirmasi (secret TOTP + URI otpauth). */
interface DuaFaktorMenunggu {
    secret: string;
    otpauthUrl: string;
}

/** Status 2FA dari handler profil (`status_dua_faktor`). */
interface StatusDuaFaktor {
    aktif: boolean;
    menunggu: DuaFaktorMenunggu | null;
}

interface BarisNilai {
    kind: string;
    course_id: number;
    course_title: string;
    title: string;
    submitted_at: string | null;
    status: string;
    score: number | null;
    max_score: number;
    passed: boolean | null;
    feedback: string | null;
}

interface UlasanSaya {
    id: number;
    course_id: number;
    rating: number;
    review: string | null;
    created_at: string;
    mentor_reply?: string | null;
    course_title?: string;
    course_slug?: string;
}

interface KursusRingkas {
    id: number;
    title: string;
    slug: string;
    status: string;
}

interface PembayaranSaya {
    id: number;
    course_title: string | null;
    order_id: string;
    gross_amount: number;
    status: string;
    payment_type: string | null;
    settled_at: string | null;
    created_at: string;
}

type Bagian = 'profil' | 'keamanan' | 'nilai' | 'ulasan' | 'pesanan';

async function jSon<T>(url: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, {
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        ...init,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
}

/** Kelas textarea polos lokal (ui/textarea.tsx milik agen katalog; jangan duplikasi file itu). */
const textareaClass =
    'min-w-0 w-full rounded-lg border border-[#d4dced] bg-white p-3.5 text-base transition outline-none placeholder:text-[#556475] hover:border-[#2f57ef] focus:border-[#2f57ef] focus:ring-2 focus:ring-[#2f57ef]/40 sm:text-[15px]';

const kartuClass =
    'rounded-2xl border border-[#e6e3f1] bg-white px-6 py-8 shadow-[0_10px_30px_-18px_rgba(25,35,53,0.25)]';

const tabelClass = 'w-full min-w-[620px] text-left text-sm';
const theadClass = 'border-b border-[#e6e3f1] font-mono text-[10px] tracking-[0.14em] text-[#556475] uppercase';
const tdClass = 'px-4 py-3';

function Lencana({ children, tone = 'info' }: { children: string; tone?: 'ok' | 'info' | 'warn' | 'bad' }) {
    const warna = {
        ok: 'bg-emerald-50 text-emerald-600',
        info: 'bg-[#eef2ff] text-[#2f57ef]',
        warn: 'bg-amber-50 text-amber-700',
        bad: 'bg-rose-50 text-rose-600',
    }[tone];
    return (
        <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${warna}`}>{children}</span>
    );
}

function Bintang({ n }: { n: number }) {
    return (
        <span className="tracking-[0.15em] text-amber-500" aria-label={`Rating ${n} dari 5`}>
            {'★'.repeat(n)}
            <span className="text-[#d4dced]">{'★'.repeat(5 - n)}</span>
        </span>
    );
}

/**
 * Port `AccountDialog`/`ProfileForms` lama: bagian Profil, Keamanan, dan untuk
 * siswa: Nilai Saya, Ulasan, Riwayat Pesanan. Data non-profil diambil dari API
 * JSON yang sudah ada (pola lama), bukan props Inertia.
 */
export default function ProfilSaya({
    profil,
    dua_faktor,
    kode_pemulihan,
}: {
    profil: Profil;
    dua_faktor: StatusDuaFaktor;
    kode_pemulihan: string[] | null;
}) {
    const siswa = profil.role === 'student';
    const [bagian, setBagian] = useState<Bagian>('profil');

    const menu: Array<{ key: Bagian; label: string }> = [
        { key: 'profil', label: 'Profil Saya' },
        { key: 'keamanan', label: 'Keamanan' },
        ...(siswa
            ? ([
                  { key: 'nilai', label: 'Nilai Saya' },
                  { key: 'ulasan', label: 'Ulasan' },
                  { key: 'pesanan', label: 'Riwayat Pesanan' },
              ] as Array<{ key: Bagian; label: string }>)
            : []),
    ];

    return (
        <div className="w-full px-4 py-10">
            <h1 className="text-3xl font-extrabold tracking-tight">Akun Saya</h1>

            <div className="mt-6 grid gap-6 lg:grid-cols-[220px_1fr]">
                <aside className="h-fit rounded-2xl border border-[#e6e3f1] bg-white p-3 shadow-sm">
                    <p className="px-2.5 pt-1 pb-2 font-mono text-[10px] font-bold tracking-[0.18em] text-[#556475] uppercase">
                        Akun
                    </p>
                    <nav
                        aria-label="Bagian akun"
                        className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible"
                    >
                        {menu.map((m) => (
                            <button
                                key={m.key}
                                type="button"
                                onClick={() => setBagian(m.key)}
                                aria-current={bagian === m.key ? 'page' : undefined}
                                className={
                                    bagian === m.key
                                        ? 'min-h-10 shrink-0 rounded-lg bg-[#2f57ef]/15 px-2.5 py-2 text-left text-sm font-semibold text-[#2443c8]'
                                        : 'min-h-10 shrink-0 rounded-lg px-2.5 py-2 text-left text-sm text-[#556475] transition hover:bg-[#ebeffa] hover:text-[#192335]'
                                }
                            >
                                {m.label}
                            </button>
                        ))}
                    </nav>
                </aside>

                <div className="min-w-0 space-y-6">
                    {bagian === 'profil' && <BagianProfil profil={profil} />}
                    {bagian === 'keamanan' && (
                        <BagianKeamanan profil={profil} duaFaktor={dua_faktor} kodePemulihan={kode_pemulihan} />
                    )}
                    {bagian === 'nilai' && <BagianNilai />}
                    {bagian === 'ulasan' && <BagianUlasan />}
                    {bagian === 'pesanan' && <BagianPesanan />}
                </div>
            </div>
        </div>
    );
}

function BagianProfil({ profil }: { profil: Profil }) {
    const profile = useForm({ name: profil.name, bio: profil.bio });
    const [uploading, setUploading] = useState(false);
    const [avatarError, setAvatarError] = useState('');

    const submit = (event: FormEvent) => {
        event.preventDefault();
        profile.patch('/profil', { preserveScroll: true });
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
        <section className={kartuClass}>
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
            <form onSubmit={submit}>
                <div className="grid gap-4 md:grid-cols-2">
                    <div>
                        <Label htmlFor="nama">Nama tampilan</Label>
                        <Input
                            id="nama"
                            name="name"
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
                        <Input id="email" name="email" value={profil.email} disabled />
                    </div>
                    <div className="md:col-span-2">
                        <Label htmlFor="bio">Bio</Label>
                        <textarea
                            id="bio"
                            name="bio"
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
    );
}

function BagianKeamanan({
    profil,
    duaFaktor,
    kodePemulihan,
}: {
    profil: Profil;
    duaFaktor: StatusDuaFaktor;
    kodePemulihan: string[] | null;
}) {
    const password = useForm({ current_password: '', new_password: '', new_password_confirmation: '' });
    const noCurrent = !profil.hasUserPassword;
    const bisaGanti =
        (noCurrent || password.data.current_password.length > 0) &&
        password.data.new_password.length >= 8 &&
        password.data.new_password === password.data.new_password_confirmation;

    const submit = (event: FormEvent) => {
        event.preventDefault();
        password.post('/profil/ganti-sandi', { preserveScroll: true, onSuccess: () => password.reset() });
    };

    return (
        <div className="space-y-6">
            <section className={kartuClass}>
                <h2 className="text-xl font-extrabold">Ganti Password</h2>
                <form onSubmit={submit} className="mt-4 grid max-w-xl gap-4">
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
            <BagianDuaFaktor
                duaFaktor={duaFaktor}
                kodePemulihan={kodePemulihan}
                hasUserPassword={profil.hasUserPassword}
            />
        </div>
    );
}

function BagianDuaFaktor({
    duaFaktor,
    kodePemulihan,
    hasUserPassword,
}: {
    duaFaktor: StatusDuaFaktor;
    kodePemulihan: string[] | null;
    hasUserPassword: boolean;
}) {
    const siapkan = useForm({});
    const aktifkan = useForm({ code: '' });
    const nonaktifkan = useForm({ password: '', code: '' });
    const kodeBaru = useForm({ code: '' });

    return (
        <section className={kartuClass}>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-xl font-extrabold">Autentikasi Dua Faktor</h2>
                    <p className="mt-1 text-sm text-[#556475]">
                        Kode dari aplikasi authenticator (TOTP) ditambah kode pemulihan sekali pakai.
                    </p>
                </div>
                <Lencana tone={duaFaktor.aktif ? 'ok' : 'info'}>{duaFaktor.aktif ? 'Aktif' : 'Tidak Aktif'}</Lencana>
            </div>

            {kodePemulihan && kodePemulihan.length > 0 && (
                <div className="mt-5 rounded-lg border border-amber-300 bg-amber-50 p-4">
                    <p className="text-sm font-semibold text-amber-800">Simpan kode pemulihan ini sekarang.</p>
                    <p className="mt-1 text-xs text-amber-700">
                        Ditampilkan sekali saja. Tiap kode bisa dipakai sekali bila aplikasi authenticator hilang.
                    </p>
                    <ul className="mt-3 grid gap-1 font-mono text-sm sm:grid-cols-2">
                        {kodePemulihan.map((kode) => (
                            <li key={kode}>{kode}</li>
                        ))}
                    </ul>
                </div>
            )}

            {!duaFaktor.aktif && !duaFaktor.menunggu && (
                <form
                    className="mt-5"
                    onSubmit={(event) => {
                        event.preventDefault();
                        siapkan.post('/profil/2fa/siapkan', { preserveScroll: true });
                    }}
                >
                    <Button type="submit" disabled={siapkan.processing}>
                        {siapkan.processing ? 'Menyiapkan…' : 'Aktifkan 2FA'}
                    </Button>
                </form>
            )}

            {!duaFaktor.aktif && duaFaktor.menunggu && (
                <div className="mt-5 space-y-4">
                    <div>
                        <p className="font-mono text-[10px] tracking-[0.14em] text-[#556475] uppercase">
                            Secret (masukkan manual)
                        </p>
                        <code className="mt-1 block rounded-lg bg-[#f5f7fa] p-3 font-mono text-sm break-all">
                            {duaFaktor.menunggu.secret}
                        </code>
                    </div>
                    <div>
                        <p className="font-mono text-[10px] tracking-[0.14em] text-[#556475] uppercase">URI otpauth</p>
                        <code className="mt-1 block rounded-lg bg-[#f5f7fa] p-3 font-mono text-xs break-all">
                            {duaFaktor.menunggu.otpauthUrl}
                        </code>
                    </div>
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            aktifkan.post('/profil/2fa/aktifkan', { preserveScroll: true });
                        }}
                    >
                        <Label htmlFor="dua-faktor-kode">Kode 6 digit dari aplikasi</Label>
                        <Input
                            id="dua-faktor-kode"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            placeholder="000000"
                            className="font-mono tracking-[0.4em]"
                            value={aktifkan.data.code}
                            onChange={(event) =>
                                aktifkan.setData('code', event.target.value.replace(/\D/g, '').slice(0, 6))
                            }
                        />
                        {aktifkan.errors.code && (
                            <p role="alert" className="mt-1 text-sm text-red-600">
                                {aktifkan.errors.code}
                            </p>
                        )}
                        <Button
                            type="submit"
                            className="mt-3"
                            disabled={aktifkan.processing || aktifkan.data.code.length !== 6}
                        >
                            {aktifkan.processing ? 'Memverifikasi…' : 'Verifikasi & Aktifkan'}
                        </Button>
                    </form>
                </div>
            )}

            {duaFaktor.aktif && (
                <div className="mt-6 grid gap-6 lg:grid-cols-2">
                    <form
                        className="space-y-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            nonaktifkan.post('/profil/2fa/nonaktifkan', {
                                preserveScroll: true,
                                onSuccess: () => nonaktifkan.reset(),
                            });
                        }}
                    >
                        <h3 className="font-semibold">Nonaktifkan 2FA</h3>
                        {hasUserPassword && (
                            <div>
                                <Label htmlFor="nonaktif-password">Password saat ini</Label>
                                <Input
                                    id="nonaktif-password"
                                    type="password"
                                    autoComplete="current-password"
                                    value={nonaktifkan.data.password}
                                    onChange={(event) => nonaktifkan.setData('password', event.target.value)}
                                />
                            </div>
                        )}
                        <div>
                            <Label htmlFor="nonaktif-kode">Kode 2FA / kode pemulihan</Label>
                            <Input
                                id="nonaktif-kode"
                                maxLength={20}
                                placeholder="123456 atau ABCDE-FGHIJ"
                                value={nonaktifkan.data.code}
                                onChange={(event) => nonaktifkan.setData('code', event.target.value)}
                            />
                        </div>
                        <Button
                            type="submit"
                            variant="outline"
                            disabled={nonaktifkan.processing || nonaktifkan.data.code.length === 0}
                        >
                            {nonaktifkan.processing ? 'Menonaktifkan…' : 'Nonaktifkan'}
                        </Button>
                    </form>

                    <form
                        className="space-y-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            kodeBaru.post('/profil/2fa/kode-pemulihan', {
                                preserveScroll: true,
                                onSuccess: () => kodeBaru.reset(),
                            });
                        }}
                    >
                        <h3 className="font-semibold">Kode Pemulihan Baru</h3>
                        <p className="text-sm text-[#556475]">Kode lama langsung tidak berlaku setelah dibuat ulang.</p>
                        <div>
                            <Label htmlFor="kode-baru-kode">Kode 2FA / kode pemulihan</Label>
                            <Input
                                id="kode-baru-kode"
                                maxLength={20}
                                placeholder="123456 atau ABCDE-FGHIJ"
                                value={kodeBaru.data.code}
                                onChange={(event) => kodeBaru.setData('code', event.target.value)}
                            />
                            {kodeBaru.errors.code && (
                                <p role="alert" className="mt-1 text-sm text-red-600">
                                    {kodeBaru.errors.code}
                                </p>
                            )}
                        </div>
                        <Button
                            type="submit"
                            variant="outline"
                            disabled={kodeBaru.processing || kodeBaru.data.code.length === 0}
                        >
                            {kodeBaru.processing ? 'Membuat…' : 'Buat Ulang Kode'}
                        </Button>
                    </form>
                </div>
            )}
        </section>
    );
}

function BagianNilai() {
    const [items, setItems] = useState<BarisNilai[] | null>(null);
    const [gagal, setGagal] = useState(false);

    useEffect(() => {
        let hidup = true;
        jSon<{ items: BarisNilai[] }>('/api/me/grades')
            .then((d) => hidup && setItems(d.items))
            .catch(() => hidup && setGagal(true));
        return () => {
            hidup = false;
        };
    }, []);

    if (gagal) {
        return (
            <section className={kartuClass}>
                <p className="text-sm text-[#556475]">Nilai gagal dimuat. Muat ulang halaman untuk mencoba lagi.</p>
            </section>
        );
    }
    if (items === null) {
        return (
            <section className={kartuClass}>
                <div className="h-24 animate-pulse rounded bg-[#ebeffa]" />
            </section>
        );
    }
    if (items.length === 0) {
        return (
            <section className={kartuClass}>
                <p className="text-sm text-[#556475]">
                    Belum ada nilai. Ikuti kuis dan kumpulkan tugas di halaman belajar.
                </p>
            </section>
        );
    }
    return (
        <section className={`${kartuClass} overflow-x-auto`}>
            <table className={tabelClass}>
                <thead>
                    <tr className={theadClass}>
                        <th className={tdClass}>Judul</th>
                        <th className={tdClass}>Status</th>
                        <th className={`${tdClass} text-right`}>Nilai</th>
                        <th className={tdClass}>Umpan Balik</th>
                        <th className={`${tdClass} text-right`}>Tanggal</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e3f1]">
                    {items.map((g, i) => {
                        const dinilai = g.status === 'graded' || g.status === 'auto';
                        const lulus = dinilai ? (g.passed === false ? 'bad' : 'ok') : 'warn';
                        const label = dinilai ? (g.passed === false ? 'Belum Lulus' : 'Lulus') : 'Menunggu Nilai';
                        return (
                            <tr key={`${g.kind}-${g.course_id}-${g.title}-${i}`}>
                                <td className={tdClass}>
                                    <span className="block truncate font-semibold">{g.title}</span>
                                    <span className="block truncate font-mono text-[10px] text-[#556475]">
                                        {g.kind === 'quiz' ? 'KUIS' : 'TUGAS'} · {g.course_title}
                                    </span>
                                </td>
                                <td className={tdClass}>
                                    <Lencana tone={lulus}>{label}</Lencana>
                                </td>
                                <td className={`${tdClass} text-right font-mono text-xs font-bold`}>
                                    {g.score ?? '—'}
                                    <span className="text-[#556475]">/{g.max_score}</span>
                                </td>
                                <td className={tdClass}>
                                    <span className="block max-w-48 truncate text-xs text-[#556475]">
                                        {g.feedback ?? '—'}
                                    </span>
                                </td>
                                <td className={`${tdClass} text-right font-mono text-[11px] text-[#556475]`}>
                                    {g.submitted_at ? formatTanggal(g.submitted_at) : '—'}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </section>
    );
}

function BagianUlasan() {
    const [ulasan, setUlasan] = useState<UlasanSaya[] | null>(null);
    const [belum, setBelum] = useState<KursusRingkas[] | null>(null);
    const [muatUlang, setMuatUlang] = useState(0);

    useEffect(() => {
        let hidup = true;
        Promise.all([
            jSon<UlasanSaya[]>('/api/reviews/mine'),
            jSon<{ items: Array<{ course: KursusRingkas }> }>('/api/enrollments/me?page=1&limit=50'),
        ])
            .then(([ulasan, enrollment]) => {
                if (!hidup) return;
                setUlasan(ulasan);
                const sudah = new Set(ulasan.map((u) => u.course_id));
                setBelum(
                    enrollment.items
                        .map((e) => e.course)
                        .filter((c) => !sudah.has(c.id) && (!c.status || c.status === 'published')),
                );
            })
            .catch(() => {
                if (!hidup) return;
                setUlasan([]);
                setBelum([]);
            });
        return () => {
            hidup = false;
        };
    }, [muatUlang]);

    if (ulasan === null || belum === null) {
        return (
            <section className={kartuClass}>
                <div className="h-24 animate-pulse rounded bg-[#ebeffa]" />
            </section>
        );
    }

    const hapus = async (id: number) => {
        const lanjut = await confirmDialog({
            title: 'Hapus ulasan ini?',
            message: 'Ulasan yang dihapus tidak bisa dikembalikan.',
            confirmText: 'Hapus',
            danger: true,
        });
        if (!lanjut) return;
        try {
            await jSon(`/api/reviews/${id}`, { method: 'DELETE' });
            setUlasan((prev) => (prev ?? []).filter((u) => u.id !== id));
            setMuatUlang((n) => n + 1);
        } catch {
            // Abaikan; pengguna bisa mencoba lagi.
        }
    };

    return (
        <div className="space-y-6">
            <section className={kartuClass}>
                <h2 className="mb-3 font-mono text-[11px] tracking-[0.2em] text-[#556475] uppercase">
                    Belum Diulas ({belum.length})
                </h2>
                {belum.length === 0 ? (
                    <p className="text-sm text-[#556475]">Semua kursus sudah diulas.</p>
                ) : (
                    <div className="space-y-2">
                        {belum.map((c) => (
                            <div
                                key={c.id}
                                className="flex flex-wrap items-center gap-3 rounded-lg border border-[#e6e3f1] px-4 py-3 text-sm"
                            >
                                <span className="min-w-0 flex-1 truncate font-semibold">{c.title}</span>
                                <a href={`/courses/${c.slug}`}>
                                    <Button size="sm" className="text-xs">
                                        Beri Ulasan
                                    </Button>
                                </a>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            <section className={kartuClass}>
                <h2 className="mb-3 font-mono text-[11px] tracking-[0.2em] text-[#556475] uppercase">Ulasan Saya</h2>
                {ulasan.length === 0 ? (
                    <p className="text-sm text-[#556475]">Belum ada ulasan yang ditulis.</p>
                ) : (
                    <ul className="space-y-3">
                        {ulasan.map((u) => (
                            <li key={u.id} className="rounded-lg border border-[#e6e3f1] px-4 py-3">
                                <div className="flex flex-wrap items-center gap-3">
                                    {u.course_slug ? (
                                        <a
                                            href={`/courses/${u.course_slug}`}
                                            className="min-w-0 flex-1 truncate text-sm font-bold hover:text-[#2f57ef]"
                                        >
                                            {u.course_title ?? `Kursus #${u.course_id}`}
                                        </a>
                                    ) : (
                                        <span className="min-w-0 flex-1 truncate text-sm font-bold">
                                            {u.course_title ?? `Kursus #${u.course_id}`}
                                        </span>
                                    )}
                                    <Bintang n={u.rating} />
                                    <span className="font-mono text-[10px] text-[#556475]">
                                        {formatTanggal(u.created_at)}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => void hapus(u.id)}
                                        className="font-mono text-[10px] text-rose-500 underline"
                                    >
                                        hapus
                                    </button>
                                </div>
                                {u.review && <p className="mt-2 text-sm leading-relaxed text-[#556475]">{u.review}</p>}
                                {u.mentor_reply && (
                                    <p className="mt-2 rounded-lg bg-[#ebeffa]/60 px-3 py-2 text-sm text-[#556475]">
                                        <span className="font-mono text-[10px] font-bold text-[#2f57ef] uppercase">
                                            Balasan Instructor:{' '}
                                        </span>
                                        {u.mentor_reply}
                                    </p>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}

const LABEL_BAYAR: Record<string, { label: string; tone: 'ok' | 'info' | 'warn' | 'bad' }> = {
    settlement: { label: 'Terbit', tone: 'ok' },
    pending: { label: 'Menunggu', tone: 'warn' },
    capture: { label: 'Tertangkap', tone: 'ok' },
    expire: { label: 'Kedaluwarsa', tone: 'bad' },
    cancel: { label: 'Dibatalkan', tone: 'bad' },
    deny: { label: 'Ditolak', tone: 'bad' },
    refund: { label: 'Dikembalikan', tone: 'info' },
};

function BagianPesanan() {
    const [items, setItems] = useState<PembayaranSaya[] | null>(null);

    useEffect(() => {
        let hidup = true;
        jSon<{ items: PembayaranSaya[] }>('/api/payments/me?page=1&limit=50')
            .then((d) => hidup && setItems(d.items))
            .catch(() => hidup && setItems([]));
        return () => {
            hidup = false;
        };
    }, []);

    if (items === null) {
        return (
            <section className={kartuClass}>
                <div className="h-24 animate-pulse rounded bg-[#ebeffa]" />
            </section>
        );
    }
    if (items.length === 0) {
        return (
            <section className={kartuClass}>
                <p className="text-sm text-[#556475]">Belum ada transaksi. Kursus gratis tidak muncul di sini.</p>
            </section>
        );
    }
    return (
        <section className={`${kartuClass} overflow-x-auto`}>
            <table className={tabelClass}>
                <thead>
                    <tr className={theadClass}>
                        <th className={tdClass}>Produk</th>
                        <th className={tdClass}>Tanggal</th>
                        <th className={`${tdClass} text-right`}>Jumlah</th>
                        <th className={tdClass}>Metode</th>
                        <th className={tdClass}>Status</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e3f1]">
                    {items.map((p) => {
                        const status = LABEL_BAYAR[p.status] ?? { label: p.status, tone: 'info' as const };
                        return (
                            <tr key={p.id}>
                                <td className={tdClass}>
                                    <span className="block truncate font-semibold">{p.course_title ?? 'Kursus'}</span>
                                    <span className="block truncate font-mono text-[10px] text-[#556475]">
                                        {p.order_id}
                                    </span>
                                </td>
                                <td className={tdClass}>
                                    <span className="font-mono text-xs">
                                        {formatTanggal(p.created_at ?? p.settled_at)}
                                    </span>
                                </td>
                                <td className={`${tdClass} text-right font-mono text-xs font-bold`}>
                                    {formatRupiah(p.gross_amount)}
                                </td>
                                <td className={tdClass}>
                                    <span className="font-mono text-[10px] uppercase">{p.payment_type ?? '—'}</span>
                                </td>
                                <td className={tdClass}>
                                    <Lencana tone={status.tone}>{status.label}</Lencana>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </section>
    );
}
