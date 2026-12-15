import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RedisService } from '../../common/redis/redis.service.js';
import {
  Category,
  CategoryDocument,
  buildCategorySlug,
  toCategoryDto,
  type CategoryDto,
} from './categories.schema.js';

export interface CategoryInput {
  name: string;
  description?: string;
}

@Injectable()
export class CategoriesService {
  constructor(
    @InjectModel(Category.name) private readonly model: Model<CategoryDocument>,
    private readonly cache: RedisService,
  ) {}

  async list(): Promise<ReturnType<typeof toCategoryDto>[]> {
    return this.cache.cached(
      'categories',
      {},
      async () => {
        const docs = await this.model
          .find()
          .sort({ name: 1 })
          .select('name slug description')
          .lean()
          .exec();
        return docs.map((doc) => ({
          id: String(doc._id),
          name: doc.name,
          slug: doc.slug,
          description: doc.description,
        }));
      },
      120,
    );
  }

  async create(input: CategoryInput) {
    const slug = buildCategorySlug(input.name);
    if (!slug) throw new BadRequestException('Nama kategori tidak valid');
    const dup = await this.model
      .findOne({ slug })
      .select('_id')
      .lean()
      .exec();
    if (dup)
      throw new ConflictException('Kategori dengan nama serupa sudah ada');
    const created = await this.model.create({
      name: input.name.trim(),
      slug,
      description: input.description ?? '',
    });
    await this.cache.invalidateCatalog();
    return toCategoryDto(created);
  }

  async update(id: string, patch: { name?: string; description?: string }) {
    const doc = await this.model.findById(id).exec();
    if (!doc) throw new NotFoundException('Kategori tidak ditemukan');
    if (patch.name !== undefined && patch.name !== doc.name) {
      const slug = buildCategorySlug(patch.name);
      if (!slug) throw new BadRequestException('Nama kategori tidak valid');
      const dup = await this.model
        .findOne({ slug, _id: { $ne: doc._id } })
        .select('_id')
        .lean()
        .exec();
      if (dup)
        throw new ConflictException('Kategori dengan nama serupa sudah ada');
      doc.name = patch.name.trim();
      doc.slug = slug;
    }
    if (patch.description !== undefined) doc.description = patch.description;
    await doc.save();
    await this.cache.invalidateCatalog();
    return toCategoryDto(doc);
  }

  async remove(id: string) {
    const deleted = await this.model.findByIdAndDelete(id).exec();
    if (!deleted) throw new NotFoundException('Kategori tidak ditemukan');
    await this.cache.invalidateCatalog();
    return { success: true };
  }

  async getCategoryById(id: string): Promise<CategoryDto | null> {
    if (!/^[0-9a-fA-F]{24}$/.test(id)) return null;
    const doc = await this.model
      .findById(id)
      .lean()
      .exec() as unknown as CategoryDocument | null;
    return doc ? toCategoryDto(doc) : null;
  }
}
