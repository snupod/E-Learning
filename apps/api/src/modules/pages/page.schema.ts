import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ collection: 'site_pages', timestamps: true })
export class SitePage {
  @Prop({ type: String, required: true, trim: true })
  slug!: string;

  @Prop({
    type: String,
    required: true,
    trim: true,
    maxlength: 160,
    default: '',
  })
  title!: string;

  @Prop({ type: String, required: true, default: '' })
  content!: string;
}

export type SitePageDocument = HydratedDocument<
  SitePage,
  { createdAt: Date; updatedAt: Date }
>;
export const SitePageSchema = SchemaFactory.createForClass(SitePage);
SitePageSchema.index({ slug: 1 }, { unique: true });

export interface SitePageDto {
  id: string;
  slug: string;
  title: string;
  content: string;
  updatedAt?: string;
}

export function toSitePageDto(doc: SitePageDocument): SitePageDto {
  // Lean maupun hydrated sama-sama bisa dibaca properti langsung — tanpa toObject().
  const obj = doc as unknown as { updatedAt?: Date | string };
  return {
    id: String(doc._id),
    slug: doc.slug,
    title: doc.title ?? '',
    content: doc.content ?? '',
    updatedAt: obj.updatedAt
      ? new Date(obj.updatedAt).toISOString()
      : undefined,
  };
}
