import {
  BadRequestException,
  HttpException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { Readable } from 'node:stream';
import {
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { S3_CLIENT, S3_PUBLIC_CLIENT } from './s3.provider.js';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { MEDIA_POLICIES } from './media.schemas.js';
import type { MediaUploadInput } from './media.schemas.js';
import {
  Assignment,
  AssignmentSubmission,
  type AssignmentDocument,
  type AssignmentSubmissionDocument,
} from '../assignments/assignment.schema.js';
import {
  Certificate,
  type CertificateDocument,
} from '../certificates/certificate.schema.js';
import { Course, type CourseDocument } from '../courses/course.schema.js';
import { Lecture, type LectureDocument } from '../courses/curriculum.schema.js';
import {
  Enrollment,
  type EnrollmentDocument,
} from '../enrollments/enrollments.schema.js';

export interface PresignedUpload {
  key: string;
  url: string;
  expiresIn: number;
  kind: string;
}

export interface PresignedDownload {
  key: string;
  url: string;
  expiresIn: number;
}

@Injectable()
export class MediaService {
  private readonly thumbnails = new Map<string, Promise<string>>();
  private thumbnailWork: Promise<unknown> = Promise.resolve();
  async completeThumbnail(key: string): Promise<string> {
    const running = this.thumbnails.get(key);
    if (running) return running;
    if (this.thumbnails.size >= 10)
      throw new HttpException(
        'Antrean thumbnail penuh. Coba lagi sebentar.',
        429,
      );
    const task = this.thumbnailWork
      .then(() => this.makeThumbnailVariants(key))
      .finally(() => this.thumbnails.delete(key));
    this.thumbnailWork = task.catch(() => undefined);
    this.thumbnails.set(key, task);
    return task;
  }
  private async makeThumbnailVariants(key: string): Promise<string> {
    const base = key.replace(/\.[^.]+$/, '');
    const target = `${base}_640.webp`;
    const exists = await this.s3
      .send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: `${base}_960.webp` }),
      )
      .then(() => true)
      .catch((error: unknown) => {
        if (
          (error as { $metadata?: { httpStatusCode?: number } }).$metadata
            ?.httpStatusCode === 404
        )
          return false;
        throw error;
      });
    if (exists) return target;
    const source = await this.s3.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (
      !source.Body ||
      !source.ContentLength ||
      source.ContentLength > 5 * 1024 * 1024
    )
      throw new BadRequestException('Thumbnail maksimal 5 MB');
    const input = await source.Body.transformToByteArray();
    if (input.byteLength > 5 * 1024 * 1024)
      throw new BadRequestException('Thumbnail maksimal 5 MB');
    // Sequential transforms bound peak native memory; metadata is stripped by sharp.
    for (const width of [320, 640, 960]) {
      const output = await sharp(input, { limitInputPixels: 20_000_000 })
        .rotate()
        .resize({ width, height: Math.round((width * 9) / 16), fit: 'cover' })
        .webp({ quality: 78 })
        .toBuffer();
      await this.uploadBuffer(`${base}_${width}.webp`, output, 'image/webp');
    }
    return target;
  }
  constructor(
    @Inject(S3_CLIENT) private readonly s3: S3Client,
    /** Klien ber-endpoint publik — khusus URL presigned yang dibuka browser. */
    @Inject(S3_PUBLIC_CLIENT) private readonly s3Public: S3Client,
    private readonly config: ConfigService,
    @InjectModel(Certificate.name)
    private readonly certificateModel: Model<CertificateDocument>,
    @InjectModel(Course.name)
    private readonly courseModel: Model<CourseDocument>,
    @InjectModel(Lecture.name)
    private readonly lectureModel: Model<LectureDocument>,
    @InjectModel(Enrollment.name)
    private readonly enrollmentModel: Model<EnrollmentDocument>,
    @InjectModel(AssignmentSubmission.name)
    private readonly submissionModel: Model<AssignmentSubmissionDocument>,
    @InjectModel(Assignment.name)
    private readonly assignmentModel: Model<AssignmentDocument>,
  ) {}

  /**
   * Otorisasi playback per-key (anti-IDOR): presigned URL hanya diberikan
   * bila peminta berhak atas file tersebut.
   */
  async authorizePlayback(user: AuthenticatedUser, key: string): Promise<void> {
    if (user.role === 'admin') return;
    const prefix = key.split('/')[0];

    // Gambar publik oleh desain (avatar/thumbnail/image) — key UUID acak.
    if (prefix === 'avatar' || prefix === 'thumbnail' || prefix === 'image') {
      return;
    }

    if (prefix === 'certificates') {
      const code = key
        .slice('certificates/'.length)
        .replace(/\.pdf$/i, '')
        .toUpperCase();
      const cert = await this.certificateModel.findOne({ code }).lean();
      if (!cert) throw new ForbiddenException('Sertifikat tidak ditemukan');
      if (cert.userId === user.id) return;
      const course = await this.courseModel.findById(cert.courseId).lean();
      if (course?.mentorId === user.id) return;
      throw new ForbiddenException(
        'Anda tidak berhak mengunduh sertifikat ini',
      );
    }

    if (prefix === 'material' || prefix === 'video') {
      const lecture = await this.lectureModel
        .findOne({ $or: [{ videoKey: key }, { materialKey: key }] })
        .lean();
      if (!lecture) {
        // Video promosi kursus: publik bila kursus sudah published,
        // mentor pemilik boleh melihat pratinjau sebelum publikasi.
        const promo = await this.courseModel
          .findOne({ promoVideoKey: key })
          .lean();
        if (promo) {
          if (promo.mentorId === user.id) return;
          if (promo.status === 'published') return;
          throw new ForbiddenException('Kursus ini belum dipublikasikan');
        }
        throw new ForbiddenException('Materi tidak dikenal');
      }
      const course = await this.courseModel.findById(lecture.courseId).lean();
      if (!course) throw new ForbiddenException('Kursus tidak ditemukan');
      if (course.mentorId === user.id) return;
      const enrolled = await this.enrollmentModel.exists({
        userId: user.id,
        courseId: String(lecture.courseId),
      });
      if (!enrolled) {
        throw new ForbiddenException('Anda tidak terdaftar di kursus ini');
      }
      return;
    }

    if (prefix === 'attachment') {
      // Lampiran tugas: hanya pemilik submission atau mentor pemilik course.
      const submission = await this.submissionModel
        .findOne({ fileKey: key })
        .lean();
      if (submission) {
        if (submission.studentId === user.id) return;
        const course = await this.courseModel
          .findById(submission.courseId)
          .lean();
        if (course?.mentorId === user.id) return;
        throw new ForbiddenException('Bukan lampiran Anda');
      }
      const assignment = await this.assignmentModel
        .findOne({ fileKey: key })
        .lean();
      if (assignment) {
        if (assignment.mentorId === user.id) return;
        const enrolled = await this.enrollmentModel.exists({
          userId: user.id,
          courseId: String(assignment.courseId),
        });
        if (enrolled) return;
      }
      throw new ForbiddenException('Lampiran tidak dikenal');
    }

    throw new ForbiddenException('Key tidak valid');
  }

  private get bucket(): string {
    return this.config.get<string>('s3.bucket') ?? 'lms-media';
  }

  async createPresignedUpload(
    user: AuthenticatedUser,
    input: MediaUploadInput,
  ): Promise<PresignedUpload> {
    const kind = input.kind;
    // Siswa hanya boleh mengunggah avatar sendiri dan lampiran tugas.
    if (kind !== 'avatar' && kind !== 'attachment' && user.role === 'student') {
      throw new ForbiddenException(
        'Hanya mentor atau admin yang boleh unggah media course',
      );
    }
    const policy = MEDIA_POLICIES[kind];
    if (!policy.mimes.includes(input.contentType)) {
      throw new BadRequestException(
        `Tipe file ${input.contentType} tidak diizinkan untuk ${kind}`,
      );
    }
    if (input.size > policy.maxBytes) {
      throw new BadRequestException(
        `Ukuran maksimal ${kind} adalah ${Math.round(policy.maxBytes / (1024 * 1024))} MB`,
      );
    }
    const ext = this.extensionOf(input.filename, policy.mimes);
    if (!ext) {
      throw new BadRequestException('Ekstensi file tidak dikenali');
    }
    const key = `${kind}/${randomUUID()}.${ext}`;
    const cmd = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: input.contentType,
      // Ukuran ikut ditandatangani — MinIO menolak PUT dengan Content-Length
      // berbeda (403 SignatureDoesNotMatch), sehingga deklarasi `size` dipaksa.
      ContentLength: input.size,
    });
    const expiresIn = Number(
      this.config.get<number>('s3.uploadUrlTtlSec') ?? 900,
    );
    const url = await getSignedUrl(this.s3Public, cmd, { expiresIn });
    return { key, url, expiresIn, kind };
  }

  /**
   * Presigned playback. `disposition` menentukan perilaku browser:
   * 'inline' (default) memaksa pratinjau — unduh tetap teknis mungkin dari URL
   * presigned, sehingga larangan unduh dikontrol UI + flag `materialDownloadable`.
   */
  async createPresignedPlayback(
    key: string,
    disposition: 'inline' | 'attachment' = 'inline',
  ): Promise<PresignedDownload> {
    const cmd = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentDisposition: disposition,
    });
    const expiresIn = Number(
      this.config.get<number>('s3.playbackUrlTtlSec') ?? 3600,
    );
    const url = await getSignedUrl(this.s3Public, cmd, { expiresIn });
    return { key, url, expiresIn };
  }

  async uploadBuffer(
    key: string,
    buffer: Buffer,
    contentType: string,
  ): Promise<{ key: string; size: number }> {
    const cmd = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
      Body: buffer,
    });
    await this.s3.send(cmd);
    return { key, size: buffer.length };
  }

  private extensionOf(filename: string, allowedMimes: string[]): string | null {
    const rawExt = (filename.split('.').pop() ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const mimeToExt: Record<string, string> = {
      'video/mp4': 'mp4',
      'video/webm': 'webm',
      'video/quicktime': 'mov',
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'application/pdf': 'pdf',
      'application/zip': 'zip',
    };
    const candidates = allowedMimes.map((m) => mimeToExt[m]);
    return candidates.includes(ext) ? ext : null;
  }

  /** Stream gambar langsung dari object storage (URL stabil, tidak kedaluwarsa). */
  async streamImage(
    key: string,
  ): Promise<{ stream: Readable; contentType: string }> {
    const ext = (key.split('.').pop() ?? '').toLowerCase();
    const mimeMap: Record<string, string> = {
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      webp: 'image/webp',
      gif: 'image/gif',
    };
    const contentType = mimeMap[ext];
    if (!contentType)
      throw new BadRequestException('Ekstensi gambar tidak dikenali');
    try {
      const res = await this.s3.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return { stream: res.Body as Readable, contentType };
    } catch (e) {
      // Objek tidak ada / akses ditolak -> 404 agar <img> gagal rapi.
      if (
        typeof e === 'object' &&
        e !== null &&
        (e as { name?: string }).name === 'NoSuchKey'
      ) {
        throw new NotFoundException('Gambar tidak ditemukan');
      }
      throw e;
    }
  }

  /** Unduh objek dari object storage sebagai Buffer (mis. gambar template sertifikat). */
  async downloadBuffer(key: string): Promise<Buffer> {
    const res = await this.s3.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    const chunks: Buffer[] = [];
    const body = res.Body as Readable;
    for await (const chunk of body) {
      chunks.push(
        Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string),
      );
    }
    return Buffer.concat(chunks);
  }
}
