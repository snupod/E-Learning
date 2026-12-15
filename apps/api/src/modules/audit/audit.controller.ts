import { Controller, Get } from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ZQuery } from '../../common/decorators/z-params.decorator.js';
import { AuditService } from './audit.service.js';
import { auditListQuerySchema } from './audit.schemas.js';
import type { AuditListQuery } from './audit.schemas.js';

@Roles('admin')
@Controller('admin/audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  async list(@ZQuery(auditListQuerySchema) query: AuditListQuery) {
    return this.audit.list(query);
  }
}
