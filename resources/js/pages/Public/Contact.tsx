import { useState, type FormEvent } from 'react';
import { Link, useForm } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';
import { Panel } from '../../components/ui/panel';
import { Select } from '../../components/ui/select';
import { Textarea } from '../../components/ui/textarea';

/**
 * Port Contact lama: form kontak publik. Tujuan kini actions pengaturan
 * (`POST /hubungi-kami`), bukan fetch HelpDesk eksternal seperti SPA lama.
 */
export default function Contact() {
    const { data, setData, post, processing, errors, reset } = useForm({
        name: '',
        email: '',
        organization: '',
        topic: 'Informasi program',
        message: '',
        consent: false,
    });

    const [consentError, setConsentError] = useState('');

    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (!data.consent) {
            setConsentError('Harap centang persetujuan untuk dihubungi sebelum mengirim pertanyaan.');
            return;
        }
        setConsentError('');
        post('/hubungi-kami', { onSuccess: () => reset() });
    };

    return (
        <main className="mx-auto max-w-7xl px-4 py-10 xl:px-6">
            <div className="mb-8">
                <p className="font-mono text-[11px] font-bold tracking-[0.2em] text-[#2f57ef] uppercase">
                    Hubungi Kami
                </p>
                <h1 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">
                    Mari diskusikan kebutuhan belajarmu.
                </h1>
                <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#556475]">
                    Hubungi kami untuk pertanyaan tentang program, pendaftaran individu, atau kebutuhan pelatihan
                    organisasi. Sampaikan kebutuhanmu dan tim Arjuna Insight akan membantu menjelaskan pilihan yang
                    tersedia.
                </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
                <Panel className="px-6 py-6">
                    <h2 className="text-lg font-extrabold">Apa yang bisa ditanyakan?</h2>
                    <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[#556475]">
                        <li>Materi, silabus, dan metode pembelajaran.</li>
                        <li>Biaya, jadwal, dan persiapan pendaftaran.</li>
                        <li>Opsi untuk tim atau organisasi.</li>
                        <li>Informasi platform, akses kelas, dan dukungan peserta.</li>
                    </ul>
                    <div className="mt-5 rounded-xl border border-[#e6e3f1] bg-[#ebeffa]/60 p-4 text-sm text-[#556475]">
                        <p className="font-semibold text-[#192335]">Catatan</p>
                        <p className="mt-1 leading-relaxed">
                            Jangan memasukkan data sensitif seperti kata sandi atau informasi pembayaran ke formulir
                            ini. Untuk pertanyaan terkait akun, sertakan email yang terdaftar agar kami dapat membantu
                            lebih cepat.
                        </p>
                    </div>
                </Panel>

                <Panel className="px-6 py-6">
                    <h2 className="text-lg font-extrabold">Kirim pertanyaan</h2>
                    <form className="mt-4 space-y-4" onSubmit={submit}>
                        <div>
                            <Label htmlFor="full_name">Nama lengkap</Label>
                            <Input
                                id="full_name"
                                name="name"
                                required
                                maxLength={160}
                                placeholder="Nama Anda"
                                value={data.name}
                                onChange={(event) => setData('name', event.target.value)}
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
                                name="email"
                                type="email"
                                required
                                maxLength={254}
                                placeholder="nama@organisasi.id"
                                value={data.email}
                                onChange={(event) => setData('email', event.target.value)}
                            />
                            {errors.email && (
                                <p role="alert" className="mt-1 text-sm text-red-600">
                                    {errors.email}
                                </p>
                            )}
                        </div>
                        <div>
                            <Label htmlFor="organization">Organisasi (opsional)</Label>
                            <Input
                                id="organization"
                                name="organization"
                                maxLength={160}
                                placeholder="Nama organisasi"
                                value={data.organization}
                                onChange={(event) => setData('organization', event.target.value)}
                            />
                            {errors.organization && (
                                <p role="alert" className="mt-1 text-sm text-red-600">
                                    {errors.organization}
                                </p>
                            )}
                        </div>
                        <div>
                            <Label htmlFor="topic">Kebutuhan</Label>
                            <Select
                                id="topic"
                                name="topic"
                                value={data.topic}
                                onChange={(event) => setData('topic', event.target.value)}
                            >
                                <option value="Informasi program">Informasi program</option>
                                <option value="Pendaftaran peserta">Pendaftaran peserta</option>
                                <option value="Pelatihan organisasi">Pelatihan organisasi</option>
                                <option value="Bantuan akun">Bantuan akun</option>
                            </Select>
                            {errors.topic && (
                                <p role="alert" className="mt-1 text-sm text-red-600">
                                    {errors.topic}
                                </p>
                            )}
                        </div>
                        <div>
                            <Label htmlFor="message">Pesan</Label>
                            <Textarea
                                id="message"
                                name="message"
                                required
                                maxLength={1500}
                                rows={5}
                                placeholder="Ceritakan kebutuhan belajar atau pelatihan Anda tanpa menyertakan data sensitif"
                                value={data.message}
                                onChange={(event) => setData('message', event.target.value)}
                            />
                            {errors.message && (
                                <p role="alert" className="mt-1 text-sm text-red-600">
                                    {errors.message}
                                </p>
                            )}
                        </div>
                        <label className="flex items-start gap-2 text-sm text-[#556475]">
                            <input
                                type="checkbox"
                                name="consent"
                                required
                                className="mt-1"
                                checked={data.consent}
                                onInvalid={(event) => {
                                    event.preventDefault();
                                    setConsentError(
                                        'Harap centang persetujuan untuk dihubungi sebelum mengirim pertanyaan.',
                                    );
                                }}
                                onChange={(event) => {
                                    setData('consent', event.target.checked);
                                    if (event.target.checked) setConsentError('');
                                }}
                            />
                            <span>
                                Saya setuju dihubungi terkait pertanyaan ini.{' '}
                                <Link href="/privasi" className="font-semibold text-[#2f57ef] underline">
                                    Informasi privasi
                                </Link>
                            </span>
                        </label>
                        {(consentError || errors.consent) && (
                            <p role="alert" className="text-sm text-red-600">
                                {consentError || errors.consent}
                            </p>
                        )}
                        <div className="flex flex-wrap items-center gap-3">
                            <Button type="submit" disabled={processing}>
                                {processing ? 'Mengirim…' : 'Kirim Pertanyaan →'}
                            </Button>
                            <span className="font-mono text-[10px] tracking-widest text-[#556475] uppercase">
                                Tim Arjuna Insight akan merespons melalui email
                            </span>
                        </div>
                    </form>
                </Panel>
            </div>
        </main>
    );
}
