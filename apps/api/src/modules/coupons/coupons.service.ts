import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Coupon, CouponDocument } from './coupon.schema.js';
import { Course, CourseDocument } from '../courses/course.schema.js';
import { User, UserDocument } from '../users/users.schema.js';
import type {
  CreateCouponInput,
  UpdateCouponInput,
} from './coupons.schemas.js';

export interface CouponDto {
  id: string;
  code: string;
  mentorId: string;
  mentorName?: string;
  courseIds: string[];
  courseTitles?: string[];
  discountType: 'percent' | 'fixed';
  discountValue: number;
  maxUses: number;
  usedCount: number;
  validUntil?: Date;
  isActive: boolean;
  createdAt?: Date;
}

export interface CouponValidation {
  discountAmount: number;
  finalPrice: number;
}

@Injectable()
export class CouponsService {
  constructor(
    @InjectModel(Coupon.name) private readonly model: Model<CouponDocument>,
    @InjectModel(Course.name)
    private readonly coursesModel: Model<CourseDocument>,
    @InjectModel(User.name) private readonly usersModel: Model<UserDocument>,
  ) {}

  private async toCouponDto(doc: CouponDocument): Promise<CouponDto> {
    const courseIds = (doc.courseIds ?? []).map(String);
    const validCourseIds = courseIds.filter((id) => Types.ObjectId.isValid(id));
    const [mentor, courses] = await Promise.all([
      doc.mentorId && Types.ObjectId.isValid(doc.mentorId)
        ? this.usersModel
            .findById(doc.mentorId)
            .select('name')
            .lean()
            .exec()
        : Promise.resolve(null),
      validCourseIds.length
        ? this.coursesModel
            .find({ _id: { $in: validCourseIds } })
            .select('title')
            .lean()
            .exec()
        : Promise.resolve([]),
    ]);
    const titleById = new Map(
      courses.map((c) => [String(c._id), c.title] as const),
    );
    return {
      id: String(doc._id),
      code: doc.code,
      mentorId: doc.mentorId,
      mentorName: mentor?.name,
      courseIds,
      courseTitles: courseIds.map((id) => titleById.get(id) ?? id),
      discountType: doc.discountType,
      discountValue: doc.discountValue,
      maxUses: doc.maxUses,
      usedCount: doc.usedCount,
      validUntil: doc.validUntil,
      isActive: doc.isActive,
      createdAt: doc.createdAt,
    };
  }

  /** Pastikan semua kursus cakupan benar-benar milik mentor pemilik kupon. */
  private async assertCoursesOwned(mentorId: string, courseIds: string[]) {
    if (courseIds.length === 0) return; // kosong = cakupan semua kursus milik mentor
    const unique = [...new Set(courseIds)];
    const owned = await this.coursesModel
      .countDocuments({
        _id: { $in: unique },
        mentorId,
        status: { $ne: 'archived' },
      })
      .exec();
    if (owned !== unique.length)
      throw new BadRequestException(
        'Ada kursus yang bukan milik Anda — kupon hanya boleh untuk kursus sendiri',
      );
  }

  async create(
    dto: CreateCouponInput,
    opts: { mentorId?: string } = {},
  ): Promise<CouponDto> {
    const mentorId = opts.mentorId ?? dto.mentorId;
    if (!mentorId)
      throw new BadRequestException('Kupon wajib memiliki mentor pemilik');
    await this.assertCoursesOwned(mentorId, dto.courseIds ?? []);
    const code = dto.code.toUpperCase();
    const exists = await this.model
      .findOne({ code })
      .select('_id')
      .lean()
      .exec();
    if (exists) throw new ConflictException('Kode kupon sudah dipakai');
    const row = await this.model.create({
      code,
      mentorId,
      courseIds: dto.courseIds ?? [],
      discountType: dto.discountType,
      discountValue: dto.discountValue,
      maxUses: dto.maxUses,
      validUntil: dto.validUntil,
      isActive: dto.isActive,
    });
    return this.toCouponDto(row);
  }

  async list(
    pageRaw = 1,
    limitRaw = 50,
    mentorId?: string,
  ): Promise<{ items: CouponDto[]; total: number }> {
    const page = Math.min(Math.max(pageRaw, 1), 100);
    const limit = Math.min(Math.max(limitRaw, 1), 100);
    const cond: Record<string, unknown> = mentorId ? { mentorId } : {};
    const [rows, total] = await Promise.all([
      this.model
        .find(cond)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec() as unknown as CouponDocument[],
      this.model.countDocuments(cond).exec(),
    ]);
    return {
      items: await Promise.all(rows.map((r) => this.toCouponDto(r))),
      total,
    };
  }

  async update(
    id: string,
    dto: UpdateCouponInput,
    opts: { mentorId?: string } = {},
  ): Promise<CouponDto> {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Kupon tidak ditemukan');
    const row = await this.model.findById(id).exec();
    if (!row) throw new NotFoundException('Kupon tidak ditemukan');
    if (opts.mentorId && row.mentorId !== opts.mentorId)
      throw new ForbiddenException('Kupon ini bukan milik Anda');
    if (dto.courseIds) {
      await this.assertCoursesOwned(row.mentorId, dto.courseIds);
      row.courseIds = dto.courseIds;
    }
    if (dto.discountValue !== undefined) row.discountValue = dto.discountValue;
    if (dto.maxUses !== undefined) row.maxUses = dto.maxUses;
    if (dto.validUntil !== undefined)
      row.validUntil = dto.validUntil ?? undefined;
    if (dto.isActive !== undefined) row.isActive = dto.isActive;
    await row.save();
    return this.toCouponDto(row);
  }

  /** Hapus permanen kupon (kupon mentor dicabut aksesnya via opts.mentorId). */
  async remove(id: string, opts: { mentorId?: string } = {}): Promise<void> {
    if (!Types.ObjectId.isValid(id))
      throw new NotFoundException('Kupon tidak ditemukan');
    const row = await this.model
      .findById(id)
      .select('_id mentorId')
      .lean()
      .exec() as unknown as CouponDocument | null;
    if (!row) throw new NotFoundException('Kupon tidak ditemukan');
    if (opts.mentorId && row.mentorId !== opts.mentorId)
      throw new ForbiddenException('Kupon ini bukan milik Anda');
    await this.model.deleteOne({ _id: row._id }).exec();
  }

  /**
   * Validasi kupon untuk satu pembelian kursus.
   * Kupon hanya berlaku jika kursus termasuk cakupan `courseIds`.
   */
  async validateForUse(
    code: string,
    price: number,
    courseId?: string,
  ): Promise<CouponValidation> {
    const row = await this.model
      .findOne({ code: code.trim().toUpperCase() })
      .lean()
      .exec() as unknown as CouponDocument | null;
    if (!row || !row.isActive)
      throw new BadRequestException('Kupon tidak valid atau sudah nonaktif');
    if (row.validUntil && row.validUntil.getTime() < Date.now())
      throw new BadRequestException('Kupon sudah kedaluwarsa');
    if (row.maxUses > 0 && row.usedCount >= row.maxUses)
      throw new BadRequestException('Kuota pemakaian kupon sudah habis');
    if (courseId) {
      const ids = (row.courseIds ?? []).map(String);
      let ok = false;
      if (ids.length > 0) {
        ok = ids.includes(String(courseId));
      } else if (Types.ObjectId.isValid(String(courseId))) {
        // Cakupan kosong = semua kursus milik mentor pemilik kupon
        ok =
          (await this.coursesModel
            .countDocuments({ _id: String(courseId), mentorId: row.mentorId })
            .exec()) > 0;
      }
      if (!ok)
        throw new BadRequestException(
          'Kupon ini tidak berlaku untuk kursus yang dipilih',
        );
    }
    const raw =
      row.discountType === 'percent'
        ? Math.round((price * row.discountValue) / 100)
        : row.discountValue;
    const discountAmount = Math.max(0, Math.min(raw, price));
    return { discountAmount, finalPrice: price - discountAmount };
  }

  /** Dipanggil saat pembayaran settlement — naikkan pemakaian. */
  async markUsed(code: string): Promise<void> {
    await this.model
      .updateOne(
        { code: code.trim().toUpperCase() },
        { $inc: { usedCount: 1 } },
      )
      .exec();
  }
}
