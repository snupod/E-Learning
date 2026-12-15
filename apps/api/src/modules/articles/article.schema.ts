import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import type { ReadDocument } from '../../common/utils/read-document.js';

@Schema({ collection: 'articles', timestamps: true })
export class Article {
  @Prop({ type: String, required: true, trim: true, maxlength: 160 })
  title!: string;

  @Prop({ type: String, required: true, trim: true })
  slug!: string;

  @Prop({ type: String, trim: true, maxlength: 300, default: '' })
  excerpt!: string;

  @Prop({ type: String, required: true, default: '' })
  content!: string;

  @Prop({ type: String, trim: true, default: '' })
  coverUrl?: string;

  @Prop({
    type: String,
    enum: ['draft', 'published'],
    default: 'draft',
    index: true,
  })
  status!: 'draft' | 'published';

  @Prop({ type: Date })
  publishedAt?: Date;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  authorId?: Types.ObjectId;
}

export type ArticleDocument = HydratedDocument<
  Article,
  { createdAt: Date; updatedAt: Date }
>;
export const ArticleSchema = SchemaFactory.createForClass(Article);
ArticleSchema.index({ slug: 1 }, { unique: true });
ArticleSchema.index({ status: 1, publishedAt: -1, createdAt: -1 });

export interface ArticleDto {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverUrl?: string;
  status: 'draft' | 'published';
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export function toArticleDto(doc: ReadDocument<ArticleDocument>): ArticleDto {
  // Lean maupun hydrated sama-sama bisa dibaca properti langsung — tanpa toObject().
  const obj = doc as unknown as Record<string, any>;
  return {
    id: String(doc._id),
    title: doc.title,
    slug: doc.slug,
    excerpt: doc.excerpt ?? '',
    content: doc.content ?? '',
    coverUrl: doc.coverUrl || undefined,
    status: doc.status,
    publishedAt: obj.publishedAt
      ? new Date(obj.publishedAt).toISOString()
      : undefined,
    createdAt: obj.createdAt
      ? new Date(obj.createdAt).toISOString()
      : undefined,
    updatedAt: obj.updatedAt
      ? new Date(obj.updatedAt).toISOString()
      : undefined,
  };
}
