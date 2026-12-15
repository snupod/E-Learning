import {
  Controller,
  Delete,
  Get,
  Patch,
  Post,
} from '@nestjs/common';
import { AiWorkspaceService } from './ai-workspace.service.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ZBody, ZParam } from '../../common/decorators/z-params.decorator.js';
import { objectIdsSchema } from '../auth/auth.schemas.js';
import {
  appendMessageSchema,
  createSessionSchema,
  updateSessionSchema,
  type AppendMessageInput,
  type CreateSessionInput,
  type UpdateSessionInput,
} from './ai-workspace.schemas.js';

/** Sesi & percakapan AI workspace (terotentikasi, milik per-user). */
@Controller('ai/sessions')
export class AiWorkspaceController {
  constructor(private readonly workspace: AiWorkspaceService) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser) {
    return this.workspace.list(user.id);
  }

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @ZBody(createSessionSchema) body: CreateSessionInput,
  ) {
    return this.workspace.create(user.id, body);
  }

  @Get(':id')
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    return this.workspace.get(user.id, id);
  }

  @Patch(':id')
  async rename(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(updateSessionSchema) body: UpdateSessionInput,
  ) {
    return this.workspace.rename(user.id, id, body.title);
  }

  @Delete(':id')
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
  ) {
    return this.workspace.remove(user.id, id);
  }

  @Delete()
  async clearAll(@CurrentUser() user: AuthenticatedUser) {
    return this.workspace.clearAll(user.id);
  }

  @Post(':id/messages')
  async appendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @ZParam('id', objectIdsSchema) id: string,
    @ZBody(appendMessageSchema) body: AppendMessageInput,
  ) {
    return this.workspace.appendMessage(user.id, id, body);
  }
}
