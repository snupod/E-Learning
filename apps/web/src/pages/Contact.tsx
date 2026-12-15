import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Header } from '../components/Header.js';
import { ChartCard } from '../components/ui/ChartCard.js';
import { Button, Input, Label, Select, Textarea } from '../components/ui/inputs.js';
import { HELPDESK_URL } from '../lib/constants.js';
import { errMsg } from '../lib/utils.js';
import { toast } from '../lib/toast.js';

export function Contact() {
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    setBusy(true);
    try {
      // Pertanyaan masuk langsung ke aplikasi HelpDesk sebagai tiket
      // (dikelola tim support di panel HelpDesk).
      const res = await fetch(`${HELPDESK_URL}/api/kontak`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama: String(data.get('full_name') ?? ''),
          email: String(data.get('email') ?? ''),
          organisasi: String(data.get('organization') ?? ''),
          kebutuhan: String(data.get('topic') ?? ''),
          pesan: String(data.get('message') ?? ''),
          setuju: data.get('consent') === 'on',
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Gagal mengirim. Silakan coba lagi.');
      }
      toast.success('Pertanyaan Anda telah diterima. Tim kami akan segera menghubungi Anda.');
      form.reset();
    } catch (err) {
      toast.error(errMsg(err) || 'Gagal mengirim. Silakan coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-7xl px-4 py-10 xl:px-6">
        <div className="mb-8">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
            Hubungi Kami
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">
            Mari diskusikan kebutuhan belajarmu.
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--fg-soft)]">
            Hubungi kami untuk pertanyaan tentang program, pendaftaran individu, atau kebutuhan
            pelatihan organisasi. Sampaikan kebutuhanmu dan tim Arjuna Insight akan membantu
            menjelaskan pilihan yang tersedia.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <ChartCard className="px-6 py-6">
            <h2 className="text-lg font-extrabold">Apa yang bisa ditanyakan?</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--fg-soft)]">
              <li>Materi, silabus, dan metode pembelajaran.</li>
              <li>Biaya, jadwal, dan persiapan pendaftaran.</li>
              <li>Opsi untuk tim atau organisasi.</li>
              <li>Informasi platform, akses kelas, dan dukungan peserta.</li>
            </ul>
            <div className="mt-5 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)]/60 p-4 text-sm text-[var(--fg-soft)]">
              <p className="font-semibold text-[var(--fg)]">Catatan</p>
              <p className="mt-1 leading-relaxed">
                Jangan memasukkan data sensitif atau data kesehatan pasien ke formulir ini. Untuk
                pertanyaan terkait akun, sertakan email yang terdaftar agar kami dapat membantu
                lebih cepat.
              </p>
            </div>
          </ChartCard>

          <ChartCard className="px-6 py-6">
            <h2 className="text-lg font-extrabold">Kirim pertanyaan</h2>
            <form className="mt-4 space-y-4" onSubmit={onSubmit}>
              <div>
                <Label htmlFor="full_name">Nama lengkap</Label>
                <Input
                  id="full_name"
                  name="full_name"
                  required
                  maxLength={160}
                  placeholder="Nama Anda"
                />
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
                />
              </div>
              <div>
                <Label htmlFor="organization">Organisasi (opsional)</Label>
                <Input
                  id="organization"
                  name="organization"
                  maxLength={160}
                  placeholder="Nama organisasi"
                />
              </div>
              <div>
                <Label htmlFor="topic">Kebutuhan</Label>
                <Select id="topic" name="topic" defaultValue="Informasi program">
                  <option value="Informasi program">Informasi program</option>
                  <option value="Pendaftaran peserta">Pendaftaran peserta</option>
                  <option value="Pelatihan organisasi">Pelatihan organisasi</option>
                  <option value="Bantuan akun">Bantuan akun</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="message">Pesan</Label>
                <Textarea
                  id="message"
                  name="message"
                  required
                  maxLength={1500}
                  rows={5}
                  placeholder="Ceritakan kebutuhan Anda tanpa menyertakan data pasien"
                />
              </div>
              <label className="flex items-start gap-2 text-sm text-[var(--fg-soft)]">
                <input type="checkbox" name="consent" required className="mt-1" />
                <span>
                  Saya setuju dihubungi terkait pertanyaan ini.{' '}
                  <Link to="/privasi" className="font-semibold text-[var(--accent)] underline">
                    Informasi privasi
                  </Link>
                </span>
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={busy}>
                  {busy ? 'Mengirim…' : 'Kirim Pertanyaan →'}
                </Button>
                <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--fg-soft)]">
                  Tim Arjuna Insight akan merespons melalui email
                </span>
              </div>
            </form>
          </ChartCard>
        </div>
      </main>
    </div>
  );
}
