import {
  Module,
  type NestModule,
  type MiddlewareConsumer,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { privacyHeaders } from './common/privacy-headers.js';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { configuration } from './config/configuration.js';
import { ENV_FILE_PATHS } from './config/env.utils.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { HealthModule } from './modules/health/health.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { CategoriesModule } from './modules/categories/categories.module.js';
import { CoursesModule } from './modules/courses/courses.module.js';
import { MediaModule } from './modules/media/media.module.js';
import { EnrollmentsModule } from './modules/enrollments/enrollments.module.js';
import { LearningModule } from './modules/learning/learning.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { CertificatesModule } from './modules/certificates/certificates.module.js';
import { SearchModule } from './modules/search/search.module.js';
import { DiscussionsModule } from './modules/discussions/discussions.module.js';
import { AssignmentsModule } from './modules/assignments/assignments.module.js';
import { RatingsModule } from './modules/ratings/ratings.module.js';
import { CouponsModule } from './modules/coupons/coupons.module.js';
import { PayoutsModule } from './modules/payouts/payouts.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { NotesModule } from './modules/notes/notes.module.js';
import { AnnouncementsModule } from './modules/announcements/announcements.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { PagesModule } from './modules/pages/pages.module.js';
import { ContactModule } from './modules/contact/contact.module.js';
import { ArticlesModule } from './modules/articles/articles.module.js';
import { AiWorkspaceModule } from './modules/ai-workspace/ai-workspace.module.js';
import { AiBillingModule } from './modules/ai-billing/ai-billing.module.js';
import { RedisModule } from './common/redis/redis.module.js';
import { httpMetrics } from './telemetry/http-metrics.js';
import { stopOtel } from './telemetry/otel.js';

@Module({
  imports: [
    EventEmitterModule.forRoot({ wildcard: false, ignoreErrors: true }),
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: ENV_FILE_PATHS,
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>('mongo.uri'),
        autoCreate: false,
        maxPoolSize: 15,
        minPoolSize: 0,
        serverSelectionTimeoutMS: 5000,
      }),
    }),
    HealthModule,
    RedisModule,
    AuthModule,
    UsersModule,
    CategoriesModule,
    CoursesModule,
    MediaModule,
    EnrollmentsModule,
    LearningModule,
    PaymentsModule,
    CertificatesModule,
    SearchModule,
    DiscussionsModule,
    AssignmentsModule,
    RatingsModule,
    CouponsModule,
    PayoutsModule,
    NotificationsModule,
    NotesModule,
    AnnouncementsModule,
    AuditModule,
    PagesModule,
    ContactModule,
    ArticlesModule,
    AiWorkspaceModule,
    AiBillingModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule implements NestModule, OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await stopOtel();
  }
  configure(consumer: MiddlewareConsumer) {
    // Run before authentication so errors and unauthenticated responses are private too.
    consumer.apply(privacyHeaders, httpMetrics).forRoutes('{*path}');
  }
}
