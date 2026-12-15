import { Controller, Get, Post } from '@nestjs/common';
import { SearchService } from './search.service.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ZQuery } from '../../common/decorators/z-params.decorator.js';
import { searchCoursesQuerySchema } from './search.schemas.js';
import type { SearchCoursesQueryDto } from './search.schemas.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { AuditService } from '../audit/audit.service.js';

@Public()
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get('courses')
  async search(@ZQuery(searchCoursesQuerySchema) query: SearchCoursesQueryDto) {
    return this.searchService.search(query);
  }
}

@Roles('admin')
@Controller('admin/search')
export class AdminSearchController {
  constructor(
    private readonly searchService: SearchService,
    private readonly audit: AuditService,
  ) {}

  @Post('reindex')
  async reindex(@CurrentUser() user: AuthenticatedUser) {
    const count = await this.searchService.reindexPublished();
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'search.reindex',
      targetType: 'search',
      meta: { reindexed: count },
    });
    return { reindexed: count };
  }
}
