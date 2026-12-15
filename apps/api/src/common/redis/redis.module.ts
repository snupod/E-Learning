import { Global, Module } from '@nestjs/common';
import { RedisService } from './redis.service.js';
import { RedisThrottleStorage } from './redis-throttle.storage.js';
@Global()
@Module({
  providers: [RedisService, RedisThrottleStorage],
  exports: [RedisService, RedisThrottleStorage],
})
export class RedisModule {}
