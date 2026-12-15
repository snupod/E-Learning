import { Controller, Get, Put } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import {
  ZBody,
  ZParam,
  ZQuery,
} from '../../common/decorators/z-params.decorator.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import { NotesService } from './notes.service.js';
import { noteQuerySchema, upsertNoteSchema } from './notes.schemas.js';
import type { NoteQuery, UpsertNoteInput } from './notes.schemas.js';

@Controller('notes')
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Get()
  async getMine(
    @CurrentUser() user: AuthenticatedUser,
    @ZQuery(noteQuerySchema) query: NoteQuery,
  ) {
    return this.notes.getMine(user.id, query.courseId, query.lectureId);
  }

  @Put()
  async upsert(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(upsertNoteSchema) body: UpsertNoteInput,
  ) {
    return this.notes.upsert(user.id, body);
  }

  @Get('course/:courseId')
  async listByCourse(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('courseId', objectIdsSchema) courseId: string,
  ) {
    return { items: await this.notes.listByCourse(user.id, courseId) };
  }
}
