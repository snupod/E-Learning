import { Controller, Get, Header, Post, StreamableFile } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { z } from 'zod';
import { MediaService } from './media.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import {
  ZBody,
  ZParam,
  ZQuery,
} from '../../common/decorators/z-params.decorator.js';
import {
  mediaPlaybackQuerySchema,
  mediaUploadSchema,
  type MediaPlaybackQuery,
  type MediaUploadInput,
} from './media.schemas.js';

@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('presign-upload')
  async presignUpload(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(mediaUploadSchema) body: MediaUploadInput,
  ) {
    return this.mediaService.createPresignedUpload(user, body);
  }

  @Get('playback')
  async playback(
    @CurrentUser() user: AuthenticatedUser,
    @ZQuery(mediaPlaybackQuerySchema) query: MediaPlaybackQuery,
  ) {
    // Anti-IDOR: presigned hanya untuk yang berhak atas file tersebut.
    await this.mediaService.authorizePlayback(user, query.key);
    return this.mediaService.createPresignedPlayback(query.key);
  }

  @Post('complete-thumbnail')
  @Roles('mentor', 'admin')
  async completeThumbnail(
    @ZBody(
      z.object({
        key: z
          .string()
          .regex(/^thumbnail\/[a-f0-9-]{36}\.(?:png|jpg|jpeg|webp)$/),
      }),
    )
    body: {
      key: string;
    },
  ) {
    return { key: await this.mediaService.completeThumbnail(body.key) };
  }

  /** Gambar/file gambar publik: (src <img> tidak bisa membawa header Authorization), key UUID sehingga tak terduga. */
  @Public()
  @Get('raw/:prefix/:file')
  @Header('Cache-Control', 'public, max-age=604800')
  async raw(
    @ZParam('prefix', z.enum(['image', 'thumbnail', 'avatar']))
    prefix: 'image' | 'thumbnail' | 'avatar',
    @ZParam(
      'file',
      z
        .string()
        .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, 'Nama file gambar tidak valid'),
    )
    file: string,
  ): Promise<StreamableFile> {
    const { stream, contentType } = await this.mediaService.streamImage(
      `${prefix}/${file}`,
    );
    return new StreamableFile(stream, { type: contentType });
  }
}
