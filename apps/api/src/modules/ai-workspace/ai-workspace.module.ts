import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  AiSession,
  AiSessionsSchema,
} from './ai-session.schema.js';
import { AiBillingModule } from '../ai-billing/ai-billing.module.js';
import { AiWorkspaceController } from './ai-workspace.controller.js';
import { AiGuestController } from './ai-guest.controller.js';
import { AiWorkspaceService } from './ai-workspace.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AiSession.name, schema: AiSessionsSchema },
    ]),
    AiBillingModule,
  ],
  controllers: [AiWorkspaceController, AiGuestController],
  providers: [AiWorkspaceService],
})
export class AiWorkspaceModule {}
