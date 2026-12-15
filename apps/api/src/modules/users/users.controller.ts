import {
  Controller,
  Get,
  NotFoundException,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { toSafeUser } from './users.schema.js';
import { UsersService } from './users.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import {
  ZBody,
  ZParam,
  ZQuery,
} from '../../common/decorators/z-params.decorator.js';
import {
  adminCreateUserSchema,
  adminUpdateUserSchema,
  listUsersQuerySchema,
  objectIdsSchema,
  updateMeSchema,
  type AdminCreateUserInput,
  type AdminUpdateUserInput,
  type ListUsersQuery,
  type UpdateMeInput,
} from '../auth/auth.schemas.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { AuditService } from '../audit/audit.service.js';

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly audit: AuditService,
  ) {}

  @Get('me')
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    const record = await this.usersService.findById(user.id);
    if (!record) throw new NotFoundException('User tidak ditemukan');
    return toSafeUser(record);
  }

  @Patch('me')
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(updateMeSchema) body: UpdateMeInput,
  ) {
    const updated = await this.usersService.updateProfile(user.id, body);
    if (!updated) throw new NotFoundException('User tidak ditemukan');
    return updated;
  }

  @Roles('admin')
  @Get()
  async list(@ZQuery(listUsersQuerySchema) query: ListUsersQuery) {
    return this.usersService.list(query);
  }

  /** Admin membuat akun (mis. mentor) — registrasi publik tidak bisa memilih peran mentor. */
  @Roles('admin')
  @Post()
  async createByAdmin(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(adminCreateUserSchema) body: AdminCreateUserInput,
  ) {
    const created = await this.usersService.adminCreateUser(body);
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'user.create',
      targetType: 'user',
      targetId: created.id,
      meta: { role: created.role, email: created.email },
    });
    return created;
  }

  @Roles('admin')
  @Get('export')
  async export(
    @ZQuery(listUsersQuerySchema) query: ListUsersQuery,
    @Res() res: Response,
  ) {
    const csv = await this.usersService.exportCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="users.csv"');
    res.send('\ufeff' + csv);
  }

  @Roles('admin')
  @Patch(':id')
  async updateByAdmin(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(adminUpdateUserSchema) body: AdminUpdateUserInput,
  ) {
    const updated = await this.usersService.updateByAdmin(id, body);
    if (!updated) throw new NotFoundException('User tidak ditemukan');
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'user.update',
      targetType: 'user',
      targetId: id,
      meta: body as Record<string, unknown>,
    });
    return updated;
  }
}
