import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  SitePage,
  SitePageDocument,
  toSitePageDto,
  type SitePageDto,
} from './page.schema.js';
import type { PageSlug, UpsertPageInput } from './pages.schemas.js';

const DEFAULT_SITE_PAGES: Record<PageSlug, { title: string; content: string }> = {
  privasi: {
    title: 'Kebijakan Privasi',
    content: `
      <h2>1. Informasi yang Kami Kumpulkan</h2>
      <p>Arjuna Insight mengumpulkan data identitas dasar akun (nama lengkap, alamat email, peran akun), riwayat pendaftaran kursus, progres belajar, catatan belajar pribadi, diskusi, serta hasil evaluasi kuis dan tugas untuk menyelenggarakan layanan pembelajaran daring secara andal.</p>
      <h2>2. Perlindungan Data &amp; Larangan Data Pasien Nyata</h2>
      <p>Pengguna dilarang mengunggah rekam medis pasien yang memuat identitas atau data kesehatan pribadi nyata pada forum diskusi, tugas, catatan belajar, maupun ruang kerja AI. Seluruh studi kasus pembelajaran wajib menggunakan data sintetis atau teranonimasi penuh sesuai prinsip pelindungan data pribadi.</p>
      <h2>3. Penggunaan &amp; Keamanan Informasi</h2>
      <p>Data Anda digunakan untuk mengelola akses pembelajaran, verifikasi OTP email, penerbitan sertifikat kelulusan terverifikasi, serta pemrosesan transaksi kursus yang sah. Kami menjaga keamanan token sesi dengan cookie HTTP-only serta tidak menjual data pengguna kepada pihak ketiga.</p>
      <h2>4. Hak Pengguna &amp; Kontak</h2>
      <p>Anda dapat memperbarui profil melalui menu akun atau menghubungi tim Arjuna Insight melalui halaman <a href="/hubungi-kami">Hubungi Kami</a> untuk permintaan akses maupun penghapusan data sesuai ketentuan peraturan perundang-undangan.</p>
    `.trim(),
  },
  ketentuan: {
    title: 'Syarat dan Ketentuan',
    content: `
      <h2>1. Ketentuan Umum Penggunaan</h2>
      <p>Dengan mendaftar dan menggunakan platform Arjuna Insight, Anda menyetujui untuk mematuhi seluruh ketentuan penggunaan akun peserta, etika pembelajaran, serta kebijakan keamanan platform.</p>
      <h2>2. Etika Forum Diskusi &amp; Integritas Akademik</h2>
      <p>Peserta wajib menjaga kesopanan dalam forum diskusi serta mengerjakan kuis dan tugas secara jujur. Dilarang menyebarluaskan materi berbayar, kunci jawaban, atau konten berhak cipta tanpa izin tertulis penyelenggara.</p>
      <h2>3. Kelulusan &amp; Sertifikat</h2>
      <p>Sertifikat kelulusan diterbitkan setelah peserta menyelesaikan seluruh materi wajib, memenuhi ambang nilai kuis, serta menyelesaikan tugas yang ditetapkan mentor. Keabsahan setiap sertifikat dapat diperiksa secara terbuka melalui halaman verifikasi kode sertifikat.</p>
      <h2>4. Transaksi &amp; Layanan Ekosistem</h2>
      <p>Pembelian akses kursus dan paket kredit atau langganan AI Tools diproses melalui kanal pembayaran resmi platform dengan riwayat invoice yang tercatat di akun masing-masing peserta.</p>
    `.trim(),
  },
  'tentang-kami': {
    title: 'Tentang Kami',
    content: `
      <h2>Tentang Arjuna Insight</h2>
      <p>Arjuna Insight adalah platform pembelajaran terstruktur untuk profesional dan pengelola fasilitas kesehatan yang ingin memahami kecerdasan buatan (AI) dari fondasi praktis hingga penerapan yang bertanggung jawab pada mutu layanan, tata kelola data klinis, dan kesiapan akreditasi.</p>
      <h2>Pendekatan Pembelajaran</h2>
      <p>Program dirancang bertahap per modul dan unit dengan kombinasi materi bacaan, video, dokumen referensi, diskusi terpandu, evaluasi kuis, dan penugasan kasus klinis teranonimasi.</p>
      <h2>Ekosistem Terintegrasi</h2>
      <p>Selain ruang belajar Online Campus, Arjuna Insight terhubung dengan ekosistem layanan profesional kesehatan termasuk AI Tools kesehatan dan sistem rekam medis elektronik (e-RM).</p>
    `.trim(),
  },
};

const ALL_SLUGS: PageSlug[] = ['privasi', 'ketentuan', 'tentang-kami'];

@Injectable()
export class PagesService {
  constructor(
    @InjectModel(SitePage.name) private readonly model: Model<SitePageDocument>,
  ) {}

  async getBySlug(slug: PageSlug): Promise<SitePageDto> {
    const doc = await this.model
      .findOne({ slug })
      .lean()
      .exec() as unknown as SitePageDocument | null;
    const fallback = DEFAULT_SITE_PAGES[slug];
    if (!doc) {
      return {
        id: `default-${slug}`,
        slug,
        title: fallback.title,
        content: fallback.content,
      };
    }
    const dto = toSitePageDto(doc);
    return {
      ...dto,
      title: dto.title.trim() || fallback.title,
      content: dto.content.trim() ? dto.content : fallback.content,
    };
  }

  async listAdmin(): Promise<SitePageDto[]> {
    const docs = await this.model
      .find()
      .sort({ slug: 1 })
      .lean()
      .exec() as unknown as SitePageDocument[];
    const bySlug = new Map(docs.map((d) => [d.slug, toSitePageDto(d)]));
    return ALL_SLUGS.map((slug) => {
      const existing = bySlug.get(slug);
      const fallback = DEFAULT_SITE_PAGES[slug];
      if (!existing) {
        return {
          id: `default-${slug}`,
          slug,
          title: fallback.title,
          content: fallback.content,
        };
      }
      return {
        ...existing,
        title: existing.title.trim() || fallback.title,
        content: existing.content.trim()
          ? existing.content
          : fallback.content,
      };
    });
  }

  async upsert(slug: PageSlug, input: UpsertPageInput): Promise<SitePageDto> {
    const doc = await this.model
      .findOneAndUpdate(
        { slug },
        { $set: { slug, title: input.title, content: input.content ?? '' } },
        { new: true, upsert: true, setDefaultsOnInsert: true },
      )
      .exec();
    if (!doc) throw new NotFoundException('Halaman tidak ditemukan');
    return toSitePageDto(doc);
  }
}
