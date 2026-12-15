import { z } from 'zod';

export const mediaUploadSchema = z.object({
  kind: z.enum([
    'video',
    'thumbnail',
    'avatar',
    'material',
    'image',
    'attachment',
  ]),
  filename: z.string().trim().min(1).max(180),
  contentType: z.string().trim().min(2).max(80),
  size: z
    .number()
    .int()
    .min(1)
    .max(600 * 1024 * 1024),
});

export const mediaPlaybackQuerySchema = z.object({
  key: z
    .string()
    .trim()
    .regex(
      /^(video|thumbnail|avatar|certificates|material|attachment)\/[A-Za-z0-9][A-Za-z0-9._-]*$/,
      'Key tidak valid',
    ),
});

export type MediaUploadInput = z.infer<typeof mediaUploadSchema>;
export type MediaPlaybackQuery = z.infer<typeof mediaPlaybackQuerySchema>;

export interface MediaKindPolicy {
  mimes: string[];
  maxBytes: number;
}

export const MEDIA_POLICIES: Record<
  z.infer<typeof mediaUploadSchema>['kind'],
  MediaKindPolicy
> = {
  video: {
    mimes: ['video/mp4', 'video/webm', 'video/quicktime'],
    maxBytes: 600 * 1024 * 1024,
  },
  thumbnail: {
    mimes: ['image/jpeg', 'image/png', 'image/webp'],
    maxBytes: 5 * 1024 * 1024,
  },
  avatar: {
    mimes: ['image/jpeg', 'image/png', 'image/webp'],
    maxBytes: 2 * 1024 * 1024,
  },
  material: {
    mimes: ['application/pdf', 'application/zip'],
    maxBytes: 30 * 1024 * 1024,
  },
  image: {
    mimes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    maxBytes: 5 * 1024 * 1024,
  },
  attachment: {
    mimes: [
      'application/pdf',
      'application/zip',
      'image/jpeg',
      'image/png',
      'image/webp',
    ],
    maxBytes: 20 * 1024 * 1024,
  },
};
