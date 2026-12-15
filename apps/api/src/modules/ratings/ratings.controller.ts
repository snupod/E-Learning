import { Controller, Delete, Get, Post } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import {
  ZBody,
  ZParam,
  ZQuery,
} from '../../common/decorators/z-params.decorator.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import { RatingsService } from './ratings.service.js';
import {
  replyReviewSchema,
  reviewPaginationSchema,
  upsertReviewSchema,
} from './ratings.schemas.js';
import type {
  ReplyReviewInput,
  ReviewPagination,
  UpsertReviewInput,
} from './ratings.schemas.js';

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly ratingsService: RatingsService) {}

  @Post()
  async upsert(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(upsertReviewSchema) body: UpsertReviewInput,
  ) {
    return this.ratingsService.upsert(user.id, body);
  }

  @Public()
  @Get('course/:courseId')
  async list(
    @ZParam('courseId', objectIdsSchema) courseId: string,
    @ZQuery(reviewPaginationSchema) query: ReviewPagination,
  ) {
    return this.ratingsService.listByCourse(courseId, query.page, query.limit);
  }

  @Get('mine')
  async mine(@CurrentUser() user: AuthenticatedUser) {
    return this.ratingsService.listByUser(user.id);
  }

  /** Semua ulasan kursus milik mentor (halaman global "Ulasan" di panel mentor). */
  @Roles('mentor', 'admin')
  @Get('mentor')
  async listForMentor(
    @CurrentUser() user: AuthenticatedUser,
    @ZQuery(reviewPaginationSchema) query: ReviewPagination,
  ) {
    return this.ratingsService.listForMentor(user.id, query.page, query.limit);
  }

  @Delete(':id')
  async removeOwn(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    return this.ratingsService.removeOwn(user.id, id);
  }

  @Roles('mentor', 'admin')
  @Post(':id/reply')
  async reply(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(replyReviewSchema) body: ReplyReviewInput,
  ) {
    return this.ratingsService.reply(user, id, body);
  }
}
