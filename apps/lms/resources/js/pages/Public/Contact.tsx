import type { FormEvent } from 'react';
import { Link, useForm } from '@inertiajs/react';

import { Button } from '../../components/ui/button';
import { Input, Label } from '../../components/ui/input';

/** Kelas textarea polos lokal (ui/textarea.tsx milik agen katalog; jangan duplikasi file itu). */
const textareaClass =
    'min-w-0 w-full rounded-lg border border-[#d4dced] bg-white p-3.5 text-base transition outline-none placeholder:text-[#556475] hover:border-[#2f57ef] focus:border-[#2f57ef] focus:ring-2 focus:ring-[#2f57ef]/40 sm:text-[15px]';

const selectClass =
    'h-11 w-full min-w-0 cursor-pointer appearance-none rounded-lg border border-[#d4dced] bg-white px-3.5 text-base outline-none transition hover:border-[#2f57ef] focus:border-[#2f57ef] focus:ring-2 focus:ring-[#2f57ef]/40 sm:text-[15px]';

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

    const submit = (event: FormEvent) => {
        event.preventDefault();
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
                <section className="rounded-2xl border border-[#e6e3f1] bg-white px-6 py-6 shadow-[0_10px_30px_-18px_rgba(25,35,53,0.25)]">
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
                            Jangan memasukkan data sensitif atau data kesehatan pasien ke formulir ini. Untuk pertanyaan
                            terkait akun, sertakan email yang terdaftar agar kami dapat membantu lebih cepat.
                        </p>
                    </div>
                </section>

                <section className="rounded-2xl border border-[#e6e3f1] bg-white px-6 py-6 shadow-[0_10px_30px_-18px_rgba(25,35,53,0.25)]">
                    <h2 className="text-lg font-extrabold">Kirim pertanyaan</h2>
                    <form className="mt-4 space-y-4" onSubmit={submit}>
                        <div>
                            <Label htmlFor="full_name">Nama lengkap</Label>
                            <Input
                                id="full_name"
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
                            <select
                                id="topic"
                                className={selectClass}
                                value={data.topic}
                                onChange={(event) => setData('topic', event.target.value)}
                            >
                                <option value="Informasi program">Informasi program</option>
                                <option value="Pendaftaran peserta">Pendaftaran peserta</option>
                                <option value="Pelatihan organisasi">Pelatihan organisasi</option>
                                <option value="Bantuan akun">Bantuan akun</option>
                            </select>
                            {errors.topic && (
                                <p role="alert" className="mt-1 text-sm text-red-600">
                                    {errors.topic}
                                </p>
                            )}
                        </div>
                        <div>
                            <Label htmlFor="message">Pesan</Label>
                            <textarea
                                id="message"
                                required
                                maxLength={1500}
                                rows={5}
                                className={textareaClass}
                                placeholder="Ceritakan kebutuhan Anda tanpa menyertakan data pasien"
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
                                required
                                className="mt-1"
                                checked={data.consent}
                                onChange={(event) => setData('consent', event.target.checked)}
                            />
                            <span>
                                Saya setuju dihubungi terkait pertanyaan ini.{' '}
                                <Link href="/privasi" className="font-semibold text-[#2f57ef] underline">
                                    Informasi privasi
                                </Link>
                            </span>
                        </label>
                        <div className="flex flex-wrap items-center gap-3">
                            <Button type="submit" disabled={processing}>
                                {processing ? 'Mengirim…' : 'Kirim Pertanyaan →'}
                            </Button>
                            <span className="font-mono text-[10px] tracking-widest text-[#556475] uppercase">
                                Tim Arjuna Insight akan merespons melalui email
                            </span>
                        </div>
                    </form>
                </section>
            </div>
        </main>
    );
}
