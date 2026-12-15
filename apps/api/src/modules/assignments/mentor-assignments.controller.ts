import { Controller, Delete, Get, Patch, Post } from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ZBody, ZParam } from '../../common/decorators/z-params.decorator.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import {
  assignmentCreateSchema,
  assignmentUpdateSchema,
  submissionGradeSchema,
} from './assignments.schemas.js';
import type {
  AssignmentCreateInput,
  AssignmentUpdateInput,
  SubmissionGradeInput,
} from './assignments.schemas.js';
import { AssignmentsService } from './assignments.service.js';
import type { AssignmentDto, SubmissionRowDto } from './assignments.service.js';

@Roles('mentor', 'admin')
@Controller('mentor/courses')
export class MentorAssignmentCreateController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Get(':courseId/assignments')
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
  ): Promise<{ items: AssignmentDto[] }> {
    return {
      items: await this.assignmentsService.listForMentor(user, courseId),
    };
  }

  @Post(':courseId/assignments')
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
    @ZBody(assignmentCreateSchema) body: AssignmentCreateInput,
  ): Promise<{ assignment: AssignmentDto }> {
    return {
      assignment: await this.assignmentsService.create(user, courseId, body),
    };
  }
}

@Roles('mentor', 'admin')
@Controller('mentor/assignments')
export class MentorAssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(assignmentUpdateSchema) body: AssignmentUpdateInput,
  ): Promise<{ assignment: AssignmentDto }> {
    return { assignment: await this.assignmentsService.update(user, id, body) };
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ): Promise<{ success: true }> {
    return this.assignmentsService.remove(user, id);
  }

  @Get(':id/submissions')
  async submissions(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ): Promise<{ items: SubmissionRowDto[] }> {
    return { items: await this.assignmentsService.listSubmissions(user, id) };
  }

  @Post(':id/submissions/:submissionId/grade')
  async grade(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) _id: string,
    @ZParam('submissionId', objectIdsSchema) submissionId: string,
    @ZBody(submissionGradeSchema) body: SubmissionGradeInput,
  ): Promise<{ submission: SubmissionRowDto }> {
    return {
      submission: await this.assignmentsService.gradeSubmission(
        user,
        submissionId,
        body,
      ),
    };
  }
}
