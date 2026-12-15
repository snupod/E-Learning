import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ThrottlerStorageService,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import { RedisService } from './redis.service.js';
export const THROTTLE_SCRIPT = `
local blocked = redis.call('PTTL', KEYS[2])
if blocked > 0 then return {0, 0, 1, blocked} end
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local remaining = redis.call('PTTL', KEYS[1])
if hits > tonumber(ARGV[2]) then
  redis.call('SET', KEYS[2], '1', 'PX', ARGV[3])
  redis.call('DEL', KEYS[1])
  return {hits, remaining, 1, tonumber(ARGV[3])}
end
return {hits, remaining, 0, 0}
`;
@Injectable()
export class RedisThrottleStorage implements ThrottlerStorage {
  private readonly fallback = new ThrottlerStorageService();
  constructor(
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}
  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    name: string,
  ) {
    try {
      if (!this.redis.client.isReady) throw new Error('Redis unavailable');
      const slot = `${this.redis.prefix}${key}:${name}`;
      const values = (await this.redis.client.eval(THROTTLE_SCRIPT, {
        keys: [`lms:throttle:{${slot}}:hits`, `lms:throttle:{${slot}}:blocked`],
        arguments: [String(ttl), String(limit), String(blockDuration || ttl)],
      })) as number[];
      return {
        totalHits: values[0],
        timeToExpire: Math.ceil(Math.max(0, values[1]) / 1000),
        isBlocked: values[2] === 1,
        timeToBlockExpire: Math.ceil(Math.max(0, values[3]) / 1000),
      };
    } catch {
      if (this.config.get<string>('env') === 'production')
        throw new ServiceUnavailableException(
          'Layanan keamanan sementara tidak tersedia. Coba lagi.',
        );
      return this.fallback.increment(key, ttl, limit, blockDuration, name);
    }
  }
  onModuleDestroy(): void {
    this.fallback.onApplicationShutdown();
  }
}
