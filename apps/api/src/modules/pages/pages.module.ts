import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SitePage, SitePageSchema } from './page.schema.js';
import { PagesService } from './pages.service.js';
import { AdminPagesController, PagesController } from './pages.controller.js';
import { AuditModule } from '../audit/audit.module.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SitePage.name, schema: SitePageSchema },
    ]),
    AuditModule,
  ],
  controllers: [PagesController, AdminPagesController],
  providers: [PagesService],
  exports: [PagesService],
})
export class PagesModule {}
