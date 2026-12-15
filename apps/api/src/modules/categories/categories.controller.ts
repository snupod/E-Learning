import { Controller, Delete, Get, Patch, Post } from '@nestjs/common';
import { CategoriesService } from './categories.service.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ZBody, ZParam } from '../../common/decorators/z-params.decorator.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import { z } from 'zod';
import type { CategoryInput } from './categories.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { AuditService } from '../audit/audit.service.js';

export const categoryCreateSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).default(''),
});

export const categoryUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().max(300).optional(),
  })
  .refine((v) => v.name !== undefined || v.description !== undefined, {
    message: 'Minimal satu field diisi',
  });

@Public()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  async list() {
    return this.categoriesService.list();
  }
}

@Roles('admin')
@Controller('admin/categories')
export class AdminCategoriesController {
  constructor(
    private readonly categoriesService: CategoriesService,
    private readonly audit: AuditService,
  ) {}

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(categoryCreateSchema) body: CategoryInput,
  ) {
    const created = await this.categoriesService.create(body);
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'category.create',
      targetType: 'category',
      targetId: (created as any)?.id ?? (created as any)?._id?.toString?.(),
      meta: { name: body.name },
    });
    return created;
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(categoryUpdateSchema) body: Partial<CategoryInput>,
  ) {
    const updated = await this.categoriesService.update(id, body);
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'category.update',
      targetType: 'category',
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
    const res = await this.categoriesService.remove(id);
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'category.delete',
      targetType: 'category',
      targetId: id,
    });
    return res;
  }
}
