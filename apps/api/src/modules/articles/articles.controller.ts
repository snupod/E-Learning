import { Controller, Delete, Get, Post, Patch } from '@nestjs/common';
import { ArticlesService } from './articles.service.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import {
  ZBody,
  ZParam,
  ZQuery,
} from '../../common/decorators/z-params.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { AuditService } from '../audit/audit.service.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import {
  articleSlugParamSchema,
  createArticleSchema,
  updateArticleSchema,
  type CreateArticleInput,
  type UpdateArticleInput,
} from './articles.schemas.js';
import { z } from 'zod';

const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

@Public()
@Controller('articles')
export class ArticlesController {
  constructor(private readonly articlesService: ArticlesService) {}

  @Get()
  async list(@ZQuery(pageQuerySchema) query: { page: number; limit: number }) {
    return this.articlesService.listPublic(query.page, query.limit);
  }

  @Get(':slug')
  async getBySlug(@ZParam('slug', articleSlugParamSchema) slug: string) {
    return this.articlesService.getPublicBySlug(slug);
  }
}

@Roles('admin')
@Controller('admin/articles')
export class AdminArticlesController {
  constructor(
    private readonly articlesService: ArticlesService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async list(
    @ZQuery(
      z.object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(50),
      }),
    )
    query: {
      page: number;
      limit: number;
    },
  ) {
    return this.articlesService.listAdmin(query.page, query.limit);
  }

  @Get('by-slug/:slug')
  async getBySlug(@ZParam('slug', articleSlugParamSchema) slug: string) {
    return this.articlesService.getBySlugAny(slug);
  }

  @Get(':id')
  async getById(@ZParam('id', objectIdsSchema) id: string) {
    return this.articlesService.getAdminById(id);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(createArticleSchema) body: CreateArticleInput,
  ) {
    const created = await this.articlesService.create(body);
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'article.create',
      targetType: 'article',
      targetId: created.id,
      meta: { slug: created.slug, status: created.status },
    });
    return created;
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(updateArticleSchema) body: UpdateArticleInput,
  ) {
    const updated = await this.articlesService.update(id, body);
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'article.update',
      targetType: 'article',
      targetId: id,
      meta: body as Record<string, unknown>,
    });
    return updated;
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    const res = await this.articlesService.remove(id);
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'article.delete',
      targetType: 'article',
      targetId: id,
    });
    return res;
  }
}
