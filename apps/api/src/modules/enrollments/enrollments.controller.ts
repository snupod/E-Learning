import { Controller, Get, Post } from '@nestjs/common';
import {
  EnrollmentsService,
  toEnrollmentDetail,
} from './enrollments.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import {
  ZBody,
  ZParam,
  ZQuery,
} from '../../common/decorators/z-params.decorator.js';
import {
  adminGrantEnrollmentSchema,
  enrollSchema,
  markCompleteSchema,
  savePositionSchema,
} from './enrollments.schemas.js';
import type {
  AdminGrantEnrollmentInput,
  EnrollInput,
  MarkCompleteInput,
  SavePositionInput,
} from './enrollments.schemas.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

const progressCompleteSchemaWithCourse = markCompleteSchema;

@Controller('enrollments')
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Post()
  async enroll(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(enrollSchema) body: EnrollInput,
  ) {
    const created = await this.enrollmentsService.enroll(
      user.id,
      body.courseId,
    );
    return toEnrollmentDetail(created);
  }

  @Get('me')
  async myEnrollments(
    @CurrentUser() user: AuthenticatedUser,
    @ZQuery(paginationSchema) query: { page?: number; limit?: number },
  ) {
    return this.enrollmentsService.listMine(user.id, query.page, query.limit);
  }

  /** Semua peserta lintas kursus milik mentor (halaman global "Peserta" panel mentor). */
  @Roles('mentor', 'admin')
  @Get('mentor/participants')
  async mentorParticipants(@CurrentUser() user: AuthenticatedUser) {
    return this.enrollmentsService.mentorParticipants(user.id);
  }

  @Get(':courseId')
  async myEnrollment(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
  ) {
    const enrollment = await this.enrollmentsService.loadEnrollment(
      user.id,
      courseId,
    );
    return toEnrollmentDetail(enrollment);
  }

  @Post(':courseId/progress')
  async markProgress(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
    @ZBody(progressCompleteSchemaWithCourse) body: MarkCompleteInput,
  ) {
    return this.enrollmentsService.markLectureComplete(
      user.id,
      courseId,
      body.lectureId,
    );
  }

  @Post(':courseId/lectures/:lectureId/position')
  async savePosition(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
    @ZParam('lectureId', objectIdsSchema) lectureId: string,
    @ZBody(savePositionSchema) body: SavePositionInput,
  ) {
    return this.enrollmentsService.savePosition(
      user.id,
      courseId,
      lectureId,
      body.positionSec,
      { durationSec: body.durationSec, finished: body.finished },
    );
  }

  @Get(':courseId/progress')
  async getProgress(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
  ) {
    return this.enrollmentsService.getProgress(user.id, courseId);
  }
}

@Roles('admin')
@Controller('admin/enrollments')
export class AdminEnrollmentsController {
  constructor(
    private readonly enrollmentsService: EnrollmentsService,
    private readonly audit: AuditService,
  ) {}

  @Post('grant')
  async grant(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(adminGrantEnrollmentSchema) body: AdminGrantEnrollmentInput,
  ) {
    const created = await this.enrollmentsService.adminGrant(
      body.userId,
      body.courseId,
    );
    await this.audit.log({
      actorId: user.id,
      actorRole: user.role,
      action: 'enrollment.grant',
      targetType: 'enrollment',
      targetId: body.courseId,
      meta: { userId: body.userId, courseId: body.courseId },
    });
    return toEnrollmentDetail(created);
  }
}
