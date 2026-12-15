import { Controller, Get } from '@nestjs/common';
import { PagesService } from './pages.service.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ZBody, ZParam } from '../../common/decorators/z-params.decorator.js';
import {
  pageSlugSchema,
  upsertPageSchema,
  type UpsertPageInput,
} from './pages.schemas.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { AuditService } from '../audit/audit.service.js';
import { Patch } from '@nestjs/common';

@Public()
@Controller('pages')
export class PagesController {
  constructor(private readonly pagesService: PagesService) {}

  @Get(':slug')
  async getBySlug(
    @ZParam('slug', pageSlugSchema)
    slug: 'privasi' | 'ketentuan' | 'tentang-kami',
  ) {
    return this.pagesService.getBySlug(slug);
  }
}

@Roles('admin')
@Controller('admin/pages')
export class AdminPagesController {
  constructor(
    private readonly pagesService: PagesService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async list() {
    return this.pagesService.listAdmin();
  }

  @Patch(':slug')
  async upsert(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('slug', pageSlugSchema)
    slug: 'privasi' | 'ketentuan' | 'tentang-kami',
    @ZBody(upsertPageSchema) body: UpsertPageInput,
  ) {
    const saved = await this.pagesService.upsert(slug, body);
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'page.upsert',
      targetType: 'page',
      targetId: slug,
      meta: { slug, title: body.title },
    });
    return saved;
  }
}
