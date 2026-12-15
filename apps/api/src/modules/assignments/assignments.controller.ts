import { Controller, Get, Post } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ZBody, ZParam } from '../../common/decorators/z-params.decorator.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import { submissionCreateSchema } from './assignments.schemas.js';
import type { SubmissionCreateInput } from './assignments.schemas.js';
import { AssignmentsService } from './assignments.service.js';
import type {
  GradeRowDto,
  StudentAssignmentDto,
  MySubmissionDto,
} from './assignments.service.js';

@Controller('assignments')
export class AssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Get('course/:courseId')
  async listForStudent(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
  ): Promise<{ items: StudentAssignmentDto[] }> {
    return {
      items: await this.assignmentsService.listForStudent(user, courseId),
    };
  }

  @Post(':id/submit')
  async submit(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(submissionCreateSchema) body: SubmissionCreateInput,
  ): Promise<{ submission: MySubmissionDto }> {
    return { submission: await this.assignmentsService.submit(user, id, body) };
  }
}

@Controller('me')
export class MeGradesController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Get('grades')
  async grades(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ items: GradeRowDto[] }> {
    return this.assignmentsService.myGrades(user.id);
  }
}
