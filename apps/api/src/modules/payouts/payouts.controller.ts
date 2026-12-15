import { Controller, Get, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import {
  ZBody,
  ZQuery,
  ZParam,
} from '../../common/decorators/z-params.decorator.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import { PayoutsService } from './payouts.service.js';
import {
  adminCreatePayoutSchema,
  payoutListQuerySchema,
  payoutRejectSchema,
} from './payouts.schemas.js';
import type {
  AdminCreatePayoutInput,
  PayoutListQuery,
  PayoutRejectInput,
} from './payouts.schemas.js';

@Roles('admin')
@Controller('admin/payouts')
export class AdminPayoutsController {
  constructor(private readonly payoutsService: PayoutsService) {}

  @Post()
  async create(
    @ZBody(adminCreatePayoutSchema) body: AdminCreatePayoutInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.payoutsService.createFor(body.mentorId, body, user.id);
  }

  @Get()
  async list(@ZQuery(payoutListQuerySchema) query: PayoutListQuery) {
    return this.payoutsService.listAdmin(query.status, query.page, query.limit);
  }

  @Get('export')
  async export(
    @ZQuery(payoutListQuerySchema) query: PayoutListQuery,
    @Res() res: Response,
  ) {
    const csv = await this.payoutsService.exportCsv(query.status);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="payouts.csv"');
    res.send('\ufeff' + csv);
  }

  @Post(':id/pay')
  async pay(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    return this.payoutsService.pay(id, user.id);
  }

  @Post(':id/reject')
  async reject(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(payoutRejectSchema) body: PayoutRejectInput,
  ) {
    return this.payoutsService.reject(id, user.id, body.note);
  }
}
