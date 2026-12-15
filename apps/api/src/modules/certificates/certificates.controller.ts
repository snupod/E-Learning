import { Controller, Get, Post } from '@nestjs/common';
import { CertificatesService } from './certificates.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ZBody, ZQuery } from '../../common/decorators/z-params.decorator.js';
import {
  issueCertificateSchema,
  listMineQuerySchema,
  verifyQuerySchema,
} from './certificates.schemas.js';
import type {
  IssueCertificateInput,
  ListMineQuery,
  VerifyQuery,
} from './certificates.schemas.js';

@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Post('issue')
  async issue(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(issueCertificateSchema) body: IssueCertificateInput,
  ) {
    return this.certificatesService.issue(user.id, body.courseId);
  }

  @Get('me')
  async listMine(
    @CurrentUser() user: AuthenticatedUser,
    @ZQuery(listMineQuerySchema) query: ListMineQuery,
  ) {
    return this.certificatesService.listMine(user.id, query.page, query.limit);
  }

  @Public()
  @Get('verify')
  async verify(@ZQuery(verifyQuerySchema) query: VerifyQuery) {
    return this.certificatesService.verify(query.code);
  }

  @Roles('admin')
  @Get('admin/all')
  async listAll(@ZQuery(listMineQuerySchema) query: ListMineQuery) {
    return this.certificatesService.listAll(query.page, query.limit);
  }
}
