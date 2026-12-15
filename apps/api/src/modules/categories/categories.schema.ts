import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { slugify } from '../../common/utils/slug.utils.js';

@Schema({ collection: 'categories', timestamps: true })
export class Category {
  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 60,
  })
  name!: string;

  @Prop({ type: String, required: true, trim: true })
  slug!: string;

  @Prop({ type: String, trim: true, maxlength: 300, default: '' })
  description?: string;
}

export type CategoryDocument = HydratedDocument<Category>;
export const CategoriesSchema = SchemaFactory.createForClass(Category);
CategoriesSchema.index({ slug: 1 }, { unique: true });
CategoriesSchema.index({ name: 1 });

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  description?: string;
}

export function toCategoryDto(doc: CategoryDocument): CategoryDto {
  return {
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    description: doc.description,
  };
}

export function buildCategorySlug(name: string): string {
  return slugify(name);
}
