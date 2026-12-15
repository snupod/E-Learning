import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { slugify } from '../../common/utils/slug.utils.js';
import {
  Article,
  ArticleDocument,
  toArticleDto,
  type ArticleDto,
} from './article.schema.js';
import type {
  CreateArticleInput,
  UpdateArticleInput,
} from './articles.schemas.js';

@Injectable()
export class ArticlesService {
  constructor(
    @InjectModel(Article.name) private readonly model: Model<ArticleDocument>,
  ) {}

  private async uniqueSlug(base: string, excludeId?: string): Promise<string> {
    const root = slugify(base) || 'artikel';
    let slug = root;
    let n = 2;
    while (true) {
      const filter: any = { slug };
      if (excludeId && Types.ObjectId.isValid(excludeId))
        filter._id = { $ne: new Types.ObjectId(excludeId) };
      const exists = await this.model.exists(filter).exec();
      if (!exists) return slug;
      slug = `${root}-${n++}`;
    }
  }

  async listPublic(
    page = 1,
    limit = 20,
  ): Promise<{
    items: ArticleDto[];
    total: number;
    page: number;
    limit: number;
  }> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    const filter = { status: 'published' as const };
    const [docs, total] = await Promise.all([
      this.model
        .find(filter)
        .sort({ publishedAt: -1, createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .select('-content')
        .lean()
        .exec() as unknown as ArticleDocument[],
      this.model.countDocuments(filter).exec(),
    ]);
    return {
      items: docs.map((d) => ({ ...toArticleDto(d), content: '' })),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async getPublicBySlug(slug: string): Promise<ArticleDto> {
    const doc = await this.model
      .findOne({ slug, status: 'published' })
      .lean()
      .exec() as unknown as ArticleDocument | null;
    if (!doc) throw new NotFoundException('Artikel tidak ditemukan');
    return toArticleDto(doc);
  }

  async getBySlugAny(slug: string): Promise<ArticleDto> {
    const doc = await this.model
      .findOne({ slug })
      .lean()
      .exec() as unknown as ArticleDocument | null;
    if (!doc) throw new NotFoundException('Artikel tidak ditemukan');
    return toArticleDto(doc);
  }

  async listAdmin(
    page = 1,
    limit = 50,
  ): Promise<{
    items: ArticleDto[];
    total: number;
    page: number;
    limit: number;
  }> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const [docs, total] = await Promise.all([
      this.model
        .find()
        .sort({ updatedAt: -1, createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean()
        .exec() as unknown as ArticleDocument[],
      this.model.countDocuments().exec(),
    ]);
    return {
      items: docs.map(toArticleDto),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  async getAdminById(id: string): Promise<ArticleDto> {
    if (!/^[0-9a-fA-F]{24}$/.test(id))
      throw new NotFoundException('Artikel tidak ditemukan');
    const doc = await this.model
      .findById(id)
      .lean()
      .exec() as unknown as ArticleDocument | null;
    if (!doc) throw new NotFoundException('Artikel tidak ditemukan');
    return toArticleDto(doc);
  }

  async create(input: CreateArticleInput): Promise<ArticleDto> {
    const slug = await this.uniqueSlug(input.title);
    if (!slug) throw new BadRequestException('Slug tidak valid');
    const publishedAt = input.status === 'published' ? new Date() : undefined;
    const created = await this.model.create({
      title: input.title.trim(),
      slug,
      excerpt: input.excerpt ?? '',
      content: input.content ?? '',
      coverUrl: input.coverUrl || undefined,
      status: input.status ?? 'draft',
      ...(publishedAt ? { publishedAt } : {}),
    });
    return toArticleDto(created);
  }

  async update(id: string, patch: UpdateArticleInput): Promise<ArticleDto> {
    if (!/^[0-9a-fA-F]{24}$/.test(id))
      throw new NotFoundException('Artikel tidak ditemukan');
    const doc = await this.model.findById(id).exec();
    if (!doc) throw new NotFoundException('Artikel tidak ditemukan');

    if (patch.title !== undefined) {
      doc.title = patch.title.trim();
      doc.slug = await this.uniqueSlug(patch.title, id);
    }
    if (patch.excerpt !== undefined) doc.excerpt = patch.excerpt;
    if (patch.content !== undefined) doc.content = patch.content;
    if (patch.coverUrl !== undefined)
      doc.coverUrl = patch.coverUrl || undefined;
    if (patch.status !== undefined) {
      const wasPublished = doc.status === 'published';
      doc.status = patch.status;
      if (patch.status === 'published' && !wasPublished)
        doc.publishedAt = new Date();
      if (patch.status === 'draft') doc.publishedAt = undefined;
    }
    await doc.save();
    return toArticleDto(doc);
  }

  async remove(id: string): Promise<{ success: true }> {
    if (!/^[0-9a-fA-F]{24}$/.test(id))
      throw new NotFoundException('Artikel tidak ditemukan');
    const deleted = await this.model.findByIdAndDelete(id).exec();
    if (!deleted) throw new NotFoundException('Artikel tidak ditemukan');
    return { success: true };
  }
}
