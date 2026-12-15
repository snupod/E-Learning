import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { hash as bcryptHash } from 'bcryptjs';
import { escapeRegExp } from '../../common/utils/escape-regexp.utils.js';
import type { ReadDocument } from '../../common/utils/read-document.js';
import type { UserRole } from '../../shared/index.js';
import {
  RefreshSession,
  RefreshSessionDocument,
} from './refresh-sessions.schema.js';
import { toSafeUser, User, UserDocument, SafeUser } from './users.schema.js';

export interface ListUsersFilter {
  role?: UserRole;
  q?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedUsers {
  items: SafeUser[];
  total: number;
  page: number;
  limit: number;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(RefreshSession.name)
    private readonly sessionModel: Model<RefreshSessionDocument>,
  ) {}

  async existsByEmail(email: string): Promise<boolean> {
    const count = await this.userModel
      .countDocuments({ email: email.toLowerCase() })
      .limit(1);
    return count > 0;
  }

  async findByEmailWithHash(email: string): Promise<UserDocument | null> {
    return this.userModel
      .findOne({ email: email.toLowerCase() })
      .select('+passwordHash +googleSubject')
      .exec();
  }

  async findByGoogleSubject(
    subject: string,
  ): Promise<ReadDocument<UserDocument> | null> {
    return this.userModel.findOne({ googleSubject: subject }).lean().exec() as unknown as
      | ReadDocument<UserDocument>
      | null;
  }

  async linkGoogle(
    userId: string,
    subject: string,
  ): Promise<UserDocument | null> {
    return this.userModel
      .findOneAndUpdate(
        {
          _id: userId,
          $or: [
            { googleSubject: { $exists: false } },
            { googleSubject: subject },
          ],
        },
        { $set: { googleSubject: subject, emailVerifiedAt: new Date() } },
        { new: true },
      )
      .exec();
  }

  async findByIdWithHash(id: string): Promise<UserDocument | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.userModel.findById(id).select('+passwordHash').exec();
  }

  /** Baca profil tanpa mutasi — lean (RAM jauh lebih hemat); hasil tanpa virtual `id`. */
  async findById(
    id: string,
  ): Promise<ReadDocument<UserDocument> | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    return this.userModel.findById(id).lean().exec() as unknown as
      | ReadDocument<UserDocument>
      | null;
  }

  /** Ambil banyak user sekaligus; id tak valid/ tak ada diabaikan. */
  async findByIds(
    ids: string[],
  ): Promise<Array<{ id: string; name: string; email: string; role: string }>> {
    const valid = ids.filter((id) => Types.ObjectId.isValid(id));
    if (valid.length === 0) return [];
    const rows = await this.userModel
      .find({ _id: { $in: valid } })
      .select('name email role')
      .lean()
      .exec();
    return rows.map((u) => ({
      id: String(u._id),
      name: u.name,
      email: u.email,
      role: u.role,
    }));
  }

  async createUser(input: {
    name: string;
    email: string;
    passwordHash: string;
    role: UserRole;
    emailVerifiedAt?: Date;
    googleSubject?: string;
    passwordSet?: boolean;
  }): Promise<UserDocument> {
    const created = await this.userModel.create({
      ...input,
      email: input.email.toLowerCase(),
    });
    return created;
  }

  /** Hanya admin: buat akun (mis. mentor) dengan password yang ditentukan admin. */
  async adminCreateUser(input: {
    name: string;
    email: string;
    password: string;
    role: 'student' | 'mentor';
  }): Promise<SafeUser> {
    const email = input.email.toLowerCase();
    if (await this.existsByEmail(email)) {
      throw new ConflictException('Email sudah terdaftar');
    }
    const passwordHash = await bcryptHash(input.password, 10);
    const created = await this.userModel.create({
      name: input.name,
      email,
      passwordHash,
      role: input.role,
      passwordSet: true,
    });
    return toSafeUser(created);
  }

  async updateProfile(
    userId: string,
    patch: { name?: string; bio?: string; avatarUrl?: string },
  ): Promise<SafeUser | null> {
    const updated = await this.userModel
      .findByIdAndUpdate(
        new Types.ObjectId(userId),
        { $set: patch },
        { new: true, runValidators: true },
      )
      .exec();
    return updated ? toSafeUser(updated) : null;
  }

  async updateByAdmin(
    userId: string,
    patch: { role?: UserRole; isActive?: boolean },
  ): Promise<SafeUser | null> {
    const updated = await this.userModel
      .findByIdAndUpdate(
        new Types.ObjectId(userId),
        { $set: patch },
        { new: true, runValidators: true },
      )
      .exec();
    return updated ? toSafeUser(updated) : null;
  }

  async list(filter: ListUsersFilter): Promise<PaginatedUsers> {
    const page = Math.max(1, filter.page ?? 1);
    const limit = Math.min(100, Math.max(1, filter.limit ?? 20));
    const cond: { role?: UserRole; $or?: Array<Record<string, unknown>> } = {};
    if (filter.role) cond.role = filter.role;
    if (filter.q) {
      const rx = new RegExp(escapeRegExp(filter.q.trim()), 'i');
      cond.$or = [{ name: { $regex: rx } }, { email: { $regex: rx } }];
    }
    const [items, total] = await Promise.all([
      this.userModel
        .find(cond as never)
        .select('name email role bio avatarUrl isActive passwordSet createdAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.userModel.countDocuments(cond as never).exec(),
    ]);
    return { items: items.map(toSafeUser), total, page, limit };
  }

  async exportCsv(filter: ListUsersFilter): Promise<string> {
    const cond: { role?: UserRole; $or?: Array<Record<string, unknown>> } = {};
    if (filter.role) cond.role = filter.role;
    if (filter.q) {
      const rx = new RegExp(escapeRegExp(filter.q.trim()), 'i');
      cond.$or = [{ name: { $regex: rx } }, { email: { $regex: rx } }];
    }
    const rows = await this.userModel
      .find(cond as never)
      .sort({ createdAt: -1 })
      .limit(5000)
      .select('name email role isActive createdAt')
      .lean()
      .exec();
    const header = ['id', 'name', 'email', 'role', 'isActive', 'createdAt'];
    const lines = [header.join(',')];
    for (const r of rows) {
      const values = [
        String(r._id),
        r.name ?? '',
        r.email ?? '',
        r.role ?? '',
        String(r.isActive ?? true),
        r.createdAt ? new Date(r.createdAt).toISOString() : '',
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`);
      lines.push(values.join(','));
    }
    return lines.join('\n');
  }

  async countSessions(userId: string): Promise<number> {
    return this.sessionModel.countDocuments({ userId }).exec();
  }
}
