import { Controller, Get, Post } from '@nestjs/common';
import { LearningService } from './learning.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ZParam, ZBody } from '../../common/decorators/z-params.decorator.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import { quizAttemptSchema } from '../enrollments/enrollments.schemas.js';
import type { QuizAttemptInput } from '../enrollments/enrollments.schemas.js';

@Controller('learning')
export class LearningController {
  constructor(private readonly learningService: LearningService) {}

  @Get(':courseId')
  async course(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
  ) {
    return this.learningService.getCourse(user, courseId);
  }

  @Get(':courseId/lectures/:lectureId')
  async lecture(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
    @ZParam('lectureId', objectIdsSchema) lectureId: string,
  ) {
    return this.learningService.getLecture(user, courseId, lectureId);
  }

  @Post(':courseId/lectures/:lectureId/quiz-attempt')
  async attempt(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
    @ZParam('lectureId', objectIdsSchema) lectureId: string,
    @ZBody(quizAttemptSchema) body: QuizAttemptInput,
  ) {
    return this.learningService.attemptQuiz(
      user,
      courseId,
      lectureId,
      body.answers,
    );
  }
}
