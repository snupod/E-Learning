import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import type { StringValue } from 'ms';
import {
  RefreshSession,
  RefreshSessionsSchema,
} from '../users/refresh-sessions.schema.js';
import { SsoToken, SsoTokensSchema } from './sso-token.schema.js';
import { AuthOtp, AuthOtpsSchema } from './otp.schema.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import {
  EmailChallenge,
  EmailChallengesSchema,
} from './email-challenge.schema.js';
import { MailerModule } from '../../common/mail/mailer.module.js';
import { GoogleIdentityService } from './google-identity.service.js';
import { ThrottlerModule } from '@nestjs/throttler';
import { RedisThrottleStorage } from '../../common/redis/redis-throttle.storage.js';

@Module({
  imports: [
    UsersModule,
    ThrottlerModule.forRootAsync({
      inject: [RedisThrottleStorage],
      useFactory: (storage: RedisThrottleStorage) => ({
        storage,
        throttlers: [{ ttl: 60_000, limit: 30 }],
      }),
    }),
    MailerModule,
    MongooseModule.forFeature([
      { name: RefreshSession.name, schema: RefreshSessionsSchema },
      { name: SsoToken.name, schema: SsoTokensSchema },
      { name: AuthOtp.name, schema: AuthOtpsSchema },
      { name: EmailChallenge.name, schema: EmailChallengesSchema },
    ]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret:
          config.get<string>('auth.jwtAccessSecret') ||
          process.env.JWT_ACCESS_SECRET,
        signOptions: {
          expiresIn: (config.get<string>('auth.accessTtl') ??
            '15m') as StringValue,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, GoogleIdentityService],
  exports: [JwtModule],
})
export class AuthModule {}
