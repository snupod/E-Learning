import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { generateCertificateCode } from '../../shared/index.js';
import { Certificate, CertificateDocument } from './certificate.schema.js';
import {
  renderCertificatePdf,
  renderCertificatePdfFromTemplate,
} from './certificate-pdf.utils.js';
import { MediaService } from '../media/media.service.js';
import { EnrollmentsService } from '../enrollments/enrollments.service.js';
import { CoursesService } from '../courses/courses.service.js';
import { UsersService } from '../users/users.service.js';
import { MailerService } from '../../common/mail/mailer.service.js';

export interface CertificateDto {
  id: string;
  code: string;
  userId: string;
  courseId: string;
  issuedAt: Date;
  status?: 'processing' | 'ready';
  downloadUrl?: string;
  courseTitle?: string;
}

export interface VerifyResult {
  valid: boolean;
  holder?: { name: string; email: string };
  course?: { title: string; code: string };
  mentor?: string;
  issuedAt?: Date;
}

/** Baris sertifikat dari query lean maupun dokumen hydrated. */
type CertificateRow = Pick<
  Certificate,
  'code' | 'userId' | 'courseId' | 'pdfKey' | 'issuedAt'
> & { _id: Types.ObjectId; status?: 'processing' | 'ready' };

const SEED = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const MAX_ATTEMPTS = 5;

@Injectable()
export class CertificatesService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(CertificatesService.name);
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;
  private readonly jobs = new Set<Promise<void>>();

  constructor(
    @InjectModel(Certificate.name)
    private readonly model: Model<CertificateDocument>,
    private readonly mediaService: MediaService,
    private readonly enrollmentsService: EnrollmentsService,
    private readonly coursesService: CoursesService,
    private readonly usersService: UsersService,
    private readonly mailerService: MailerService,
  ) {}

  onApplicationBootstrap(): void {
    this.schedule(0);
  }
  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    await Promise.all(this.jobs);
  }

  /** Pindai render yang macet (proses mati saat merender) lalu jalankan ulang — antrean persisten. */
  private schedule(delay: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      void this.resumeStalled()
        .catch(() =>
          this.logger.warn('Pindai antrean sertifikat gagal; dicoba ulang'),
        )
        .finally(() => this.schedule(60_000));
    }, delay);
    this.timer.unref();
  }

  private async resumeStalled(): Promise<void> {
    const stale = await this.model
      .find({
        status: 'processing',
        $and: [
          {
            $or: [
              { attempts: { $lt: MAX_ATTEMPTS } },
              { attempts: { $exists: false } },
            ],
          },
          {
            $or: [
              { leaseUntil: { $exists: false } },
              { leaseUntil: null },
              { leaseUntil: { $lte: new Date() } },
            ],
          },
        ],
      })
      .select('code')
      .limit(10)
      .lean()
      .exec();
    for (const row of stale) this.enqueue(row.code);
  }

  private enqueue(code: string): void {
    const job = this.renderJob(code)
      .catch((error) =>
        this.logger.warn(`Render sertifikat ${code} gagal: ${String(error)}`),
      )
      .finally(() => this.jobs.delete(job));
    this.jobs.add(job);
  }

  /** Pekerja antrean: sewa (lease) → render → unggah → tandai 'ready'. */
  private async renderJob(code: string): Promise<void> {
    const lease = await this.model
      .findOneAndUpdate(
        {
          code,
          status: 'processing',
          $or: [
            { leaseUntil: { $exists: false } },
            { leaseUntil: null },
            { leaseUntil: { $lte: new Date() } },
          ],
        },
        { $set: { leaseUntil: new Date(Date.now() + 5 * 60_000) } },
        { returnDocument: 'after' },
      )
      .exec();
    if (!lease) return; // bukan pekerjaan aktif / sudah dirender instance lain
    try {
      const pdfBuffer = await this.renderPdf(lease);
      await this.mediaService.uploadBuffer(
        lease.pdfKey,
        pdfBuffer,
        'application/pdf',
      );
      await this.model
        .updateOne(
          { code, status: 'processing' },
          { $set: { status: 'ready' }, $unset: { leaseUntil: 1 } },
        )
        .exec();
    } catch (error) {
      const attempt = (lease.attempts ?? 0) + 1;
      await this.model
        .updateOne(
          { code, status: 'processing' },
          { $set: { leaseUntil: new Date() }, $inc: { attempts: 1 } },
        )
        .exec();
      if (attempt >= MAX_ATTEMPTS) {
        this.logger.error(
          `Render sertifikat ${code} gagal ${MAX_ATTEMPTS}×; periksa manual`,
        );
      } else {
        this.logger.warn(`Render sertifikat ${code} gagal; dicoba ulang`);
      }
    }
  }

  private async renderPdf(lease: CertificateDocument): Promise<Buffer> {
    let meta = lease.meta;
    if (!meta) {
      // Dokumen antrean lama tanpa snapshot — bangun ulang dari sumber.
      const [course, user] = await Promise.all([
        this.coursesService.findById(lease.courseId),
        this.usersService.findById(lease.userId),
      ]);
      meta = {
        recipientName: user?.name ?? 'Peserta',
        courseTitle: course?.title ?? 'Kursus',
        mentorName: 'Mentor',
        mentorRole: 'Ketua Program',
        platform: 'LMS Medroid',
      };
    }
    const pdfMeta = {
      recipientName: meta.recipientName,
      courseTitle: meta.courseTitle,
      mentorName: meta.mentorName,
      mentorRole: meta.mentorRole,
      issuedAt: lease.issuedAt,
      code: lease.code,
      platform: meta.platform,
    };
    const cfg = meta.template;
    if (cfg?.imageKey) {
      try {
        // Gambar template rusak/tidak dikenal — fallback ke desain bawaan.
        const templateImage = await this.mediaService.downloadBuffer(
          cfg.imageKey,
        );
        return await renderCertificatePdfFromTemplate(pdfMeta, templateImage, {
          namePos: cfg.namePos ?? { x: 50, y: 50 },
          codePos: cfg.codePos ?? { x: 50, y: 92 },
          nameFontSize: cfg.nameFontSize,
          codeFontSize: cfg.codeFontSize,
        });
      } catch {
        return renderCertificatePdf(pdfMeta);
      }
    }
    return renderCertificatePdf(pdfMeta);
  }

  async issue(userId: string, courseId: string): Promise<CertificateDto> {
    const enrollment = await this.enrollmentsService.loadEnrollment(
      userId,
      courseId,
    );
    const progress = await this.enrollmentsService.getProgress(
      userId,
      courseId,
    );
    if (
      !enrollment.completedAt ||
      progress.total === 0 ||
      progress.done < progress.total ||
      progress.percent < 100
    ) {
      throw new BadRequestException(
        'Selesaikan seluruh materi, kuis, dan tugas wajib sebelum mengambil sertifikat',
      );
    }
    const existing = await this.model
      .findOne({ userId, courseId })
      .lean()
      .exec();
    if (existing) {
      return this.toDto(existing as unknown as CertificateRow, {
        withDownloadUrl: true,
      });
    }
    const course = await this.coursesService.findById(courseId);
    if (!course) throw new NotFoundException('Course tidak ditemukan');
    const recipient = await this.usersService.findById(userId);
    const mentor = (await this.usersService.findById(course.mentorId)) ?? null;
    const code = await this.uniqueCode();
    const issuedAt = enrollment.completedAt ?? new Date();
    // Render PDF (termasuk unduh gambar template) masuk antrean — request tidak menunggu pekerjaan berat.
    const created = await this.model.create({
      code,
      userId,
      courseId,
      mentorId: course.mentorId,
      pdfKey: `certificates/${code.toLowerCase()}.pdf`,
      issuedAt,
      status: 'processing',
      attempts: 0,
      meta: {
        recipientName: recipient?.name ?? 'Peserta',
        courseTitle: course.title,
        mentorName: mentor?.name ?? 'Mentor',
        mentorRole: 'Ketua Program',
        platform: 'LMS Medroid',
        template: course.certificateTemplate?.imageKey
          ? {
              imageKey: course.certificateTemplate.imageKey,
              namePos: course.certificateTemplate.namePos,
              codePos: course.certificateTemplate.codePos,
              nameFontSize: course.certificateTemplate.nameFontSize,
              codeFontSize: course.certificateTemplate.codeFontSize,
            }
          : undefined,
      },
    });
    if (recipient) {
      void this.mailerService.send(
        recipient.email,
        `Sertifikat Anda sudah terbit untuk ${course.title}`,
        `<p>Halo ${recipient.name}, selamat! Sertifikat kelulusan Anda untuk <b>${course.title}</b> sudah bisa diunduh. Kode verifikasi: <b>${code}</b></p>`,
      );
    }
    this.enqueue(code);
    return this.toDto(created as unknown as CertificateRow, {
      withDownloadUrl: true,
    });
  }

  private async uniqueCode(): Promise<string> {
    for (let i = 0; i < 20; i++) {
      const code = generateCertificateCode();
      const seed = await this.model.exists({ code });
      if (!seed) return code;
    }
    const fallback = `LMS-${this.segment()}-${this.segment()}`;
    return fallback;
  }

  private segment(length = 4): string {
    const out = Array.from({ length }, () =>
      SEED.charAt(randomBytes(1).readUInt8(0) % SEED.length),
    ).join('');
    return out;
  }

  async listMine(
    userId: string,
    page = 1,
    limit = 20,
  ): Promise<{ items: CertificateDto[]; total: number }> {
    const cond = { userId };
    const [rows, total] = await Promise.all([
      this.model
        .find(cond)
        .select('code userId courseId pdfKey issuedAt status')
        .sort({ issuedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.model.countDocuments(cond).exec(),
    ]);
    // Batch judul kursus sekali — hindari N+1 findById per baris.
    const courses = await this.coursesService.findByIds(
      [...new Set(rows.map((r) => r.courseId))],
    );
    const titles = new Map(courses.map((c) => [c.id, c.title]));
    const items = await Promise.all(
      rows.map((r) =>
        this.toDto(r as unknown as CertificateRow, {
          withDownloadUrl: true,
          courseTitle: titles.get(r.courseId),
        }),
      ),
    );
    return { items, total };
  }

  async verify(code: string): Promise<VerifyResult> {
    const doc = await this.model
      .findOne({ code })
      .select('code userId courseId mentorId issuedAt')
      .lean()
      .exec();
    if (!doc) return { valid: false };
    const [holder, course] = await Promise.all([
      this.usersService.findById(doc.userId),
      this.coursesService.findById(doc.courseId),
    ]);
    return {
      valid: true,
      holder: holder
        ? { name: holder.name, email: maskEmail(holder.email) }
        : undefined,
      course: course ? { title: course.title, code: doc.code } : undefined,
      mentor: (await this.usersService.findById(doc.mentorId))?.name,
      issuedAt: doc.issuedAt,
    };
  }

  async listAll(
    page = 1,
    limit = 50,
  ): Promise<{
    items: Array<
      CertificateDto & { holderName?: string; holderEmail?: string }
    >;
    total: number;
    page: number;
    limit: number;
  }> {
    const safePage = Math.min(Math.max(page, 1), 500);
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const [rows, total] = await Promise.all([
      this.model
        .find({})
        .select('code userId courseId issuedAt status')
        .sort({ issuedAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean()
        .exec(),
      this.model.countDocuments({}).exec(),
    ]);
    // Batch kursus + pemilik sekali — hindari 2N lookup per halaman.
    const [courses, holders] = await Promise.all([
      this.coursesService.findByIds([...new Set(rows.map((r) => r.courseId))]),
      this.usersService.findByIds([...new Set(rows.map((r) => r.userId))]),
    ]);
    const titles = new Map(courses.map((c) => [c.id, c.title]));
    const people = new Map(holders.map((u) => [u.id, u]));
    const items = await Promise.all(
      rows.map((r) => {
        const holder = people.get(r.userId);
        return {
          ...this.toDtoSync(r as unknown as CertificateRow, {
            courseTitle: titles.get(r.courseId),
          }),
          holderName: holder?.name,
          holderEmail: holder?.email,
        };
      }),
    );
    return { items, total, page: safePage, limit: safeLimit };
  }

  private async toDto(
    doc: CertificateRow,
    opts: { withDownloadUrl?: boolean; courseTitle?: string },
  ): Promise<CertificateDto> {
    let downloadUrl: string | undefined;
    if (opts.withDownloadUrl && (doc.status ?? 'ready') === 'ready') {
      const presigned = await this.mediaService
        .createPresignedPlayback(doc.pdfKey)
        .catch(() => undefined);
      downloadUrl = presigned?.url;
    }
    const courseTitle =
      opts.courseTitle ??
      (await this.coursesService.findById(doc.courseId))?.title;
    return this.toDtoSync(doc, { ...opts, courseTitle, downloadUrl });
  }

  private toDtoSync(
    doc: CertificateRow,
    opts: { courseTitle?: string; downloadUrl?: string },
  ): CertificateDto {
    return {
      id: String(doc._id),
      code: doc.code,
      userId: doc.userId,
      courseId: doc.courseId,
      issuedAt: doc.issuedAt,
      status: doc.status ?? 'ready',
      downloadUrl: opts.downloadUrl,
      courseTitle: opts.courseTitle,
    };
  }
}

function maskEmail(value: string): string {
  const [name, domain] = value.split('@');
  return `${name.slice(0, 2)}***@${domain}`;
}
