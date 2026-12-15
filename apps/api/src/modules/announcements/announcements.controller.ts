import { Controller, Get, Post } from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ZBody, ZParam } from '../../common/decorators/z-params.decorator.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import { AnnouncementsService } from './announcements.service.js';
import { createAnnouncementSchema } from './announcements.schemas.js';
import type { CreateAnnouncementInput } from './announcements.schemas.js';

@Controller()
export class AnnouncementsController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Roles('mentor', 'admin')
  @Post('mentor/courses/:courseId/announcements')
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
    @ZBody(createAnnouncementSchema) body: CreateAnnouncementInput,
  ) {
    return this.announcements.create(user, courseId, body);
  }

  @Roles('mentor', 'admin')
  @Get('mentor/courses/:courseId/announcements')
  async listForMentor(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
  ) {
    return { items: await this.announcements.listForCourse(user, courseId) };
  }

  @Get('courses/:courseId/announcements')
  async listForStudent(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
  ) {
    return { items: await this.announcements.listForCourse(user, courseId) };
  }
}
