import {
  Controller,
  Delete,
  Get,
  Patch,
  Post,
} from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator.js';
import {
  ZBody,
  ZQuery,
  ZParam,
} from '../../common/decorators/z-params.decorator.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import { CouponsService } from './coupons.service.js';
import {
  createCouponSchema,
  listCouponQuerySchema,
  updateCouponSchema,
} from './coupons.schemas.js';
import type {
  CreateCouponInput,
  ListCouponQuery,
  UpdateCouponInput,
} from './coupons.schemas.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { AuditService } from '../audit/audit.service.js';

@Roles('admin')
@Controller('admin/coupons')
export class AdminCouponsController {
  constructor(
    private readonly couponsService: CouponsService,
    private readonly audit: AuditService,
  ) {}

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(createCouponSchema) body: CreateCouponInput,
  ) {
    const created = await this.couponsService.create(body);
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'coupon.create',
      targetType: 'coupon',
      targetId: (created as any)?.id ?? (created as any)?._id?.toString?.(),
      meta: { code: (body as any).code },
    });
    return created;
  }

  @Get()
  async list(@ZQuery(listCouponQuerySchema) query: ListCouponQuery) {
    return this.couponsService.list(query.page, query.limit);
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(updateCouponSchema) body: UpdateCouponInput,
  ) {
    const updated = await this.couponsService.update(id, body);
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'coupon.update',
      targetType: 'coupon',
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
    await this.couponsService.remove(id);
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'coupon.delete',
      targetType: 'coupon',
      targetId: id,
    });
    return { success: true };
  }
}

/** Kupon milik mentor: hanya untuk kursus miliknya sendiri. */
@Roles('mentor', 'admin')
@Controller('mentor/coupons')
export class MentorCouponsController {
  constructor(
    private readonly couponsService: CouponsService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @ZQuery(listCouponQuerySchema) query: ListCouponQuery,
  ) {
    return this.couponsService.list(query.page, query.limit, user.id);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(createCouponSchema) body: CreateCouponInput,
  ) {
    // Mentor selalu pemilik kupon — mentorId dari body diabaikan.
    // courseIds kosong = berlaku untuk semua kursus milik mentor.
    const created = await this.couponsService.create(body, {
      mentorId: user.id,
    });
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'coupon.create',
      targetType: 'coupon',
      targetId: (created as any)?.id ?? (created as any)?._id?.toString?.(),
      meta: { code: (body as any).code },
    });
    return created;
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(updateCouponSchema) body: UpdateCouponInput,
  ) {
    const updated = await this.couponsService.update(id, body, {
      mentorId: user.id,
    });
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'coupon.update',
      targetType: 'coupon',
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
    // Mentor hanya boleh menghapus kupon miliknya sendiri.
    await this.couponsService.remove(id, { mentorId: user.id });
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'coupon.delete',
      targetType: 'coupon',
      targetId: id,
    });
    return { success: true };
  }
}
