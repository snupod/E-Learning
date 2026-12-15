import { Controller, Delete, Get, Post } from '@nestjs/common';
import { DiscussionsService } from './discussions.service.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import {
  ZBody,
  ZParam,
  ZQuery,
} from '../../common/decorators/z-params.decorator.js';
import {
  createReplySchema,
  createThreadSchema,
  threadPaginationSchema,
} from './discussions.schemas.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import type {
  CreateReplyInput,
  CreateThreadInput,
  ThreadPagination,
} from './discussions.schemas.js';
import type { ThreadPage } from './discussions.service.js';

@Controller('discussions')
export class DiscussionsController {
  constructor(private readonly discussionsService: DiscussionsService) {}

  /** Antrian Tanya Jawab mentor: pertanyaan siswa yang belum dijawab (semua kursus). */
  @Roles('mentor', 'admin')
  @Get('mentor/unanswered')
  async mentorUnanswered(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ReturnType<DiscussionsService['listUnansweredForMentor']>> {
    return this.discussionsService.listUnansweredForMentor(user);
  }

  /** Badge count pertanyaan belum dijawab — dipolling klien tiap ~30 detik. */
  @Roles('mentor', 'admin')
  @Get('mentor/unanswered-count')
  async mentorUnansweredCount(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ count: number }> {
    return {
      count: await this.discussionsService.countUnansweredForMentor(user),
    };
  }

  @Get('course/:courseId')
  async listThreads(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
    @ZQuery(threadPaginationSchema) query: ThreadPagination,
  ): Promise<ThreadPage> {
    return this.discussionsService.listThreads(
      user,
      courseId,
      query.page,
      query.limit,
    );
  }

  @Post('course/:courseId')
  async createThread(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
    @ZBody(createThreadSchema) body: CreateThreadInput,
  ) {
    const created = await this.discussionsService.createThread(
      user,
      courseId,
      body.body,
      body.lectureId,
    );
    return { item: created };
  }

  @Post('thread/:threadId/replies')
  async createReply(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('threadId', objectIdsSchema) threadId: string,
    @ZBody(createReplySchema) body: CreateReplyInput,
  ) {
    const updated = await this.discussionsService.createReply(
      user,
      threadId,
      body.body,
      body.parentReplyId,
    );
    return { item: updated };
  }

  @Delete('thread/:threadId')
  async removeThread(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('threadId', objectIdsSchema) threadId: string,
  ) {
    await this.discussionsService.removeThread(user, threadId);
    return { success: true };
  }

  @Delete('thread/:threadId/replies/:replyId')
  async removeReply(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('threadId', objectIdsSchema) threadId: string,
    @ZParam('replyId', objectIdsSchema) replyId: string,
  ) {
    const updated = await this.discussionsService.removeReply(
      user,
      threadId,
      replyId,
    );
    return { item: updated };
  }
}
