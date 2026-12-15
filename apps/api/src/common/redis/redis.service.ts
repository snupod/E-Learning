import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { createClient } from 'redis';
import { createHash } from 'node:crypto';
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  readonly client;
  readonly prefix: string;
  private readonly logger = new Logger(RedisService.name);
  private warned = false;
  constructor(config: ConfigService) {
    this.prefix =
      config.get<string>('redis.prefix') ??
      `lms:${config.get<string>('mongo.db') ?? 'lms'}:`;
    this.client = createClient({
      url: config.get<string>('redis.url') ?? 'redis://127.0.0.1:6379',
      disableOfflineQueue: true,
      commandsQueueMaxLength: 100,
      commandOptions: { timeout: 1000 },
      socket: {
        connectTimeout: 1000,
        reconnectStrategy: (retries) => Math.min(500 * (retries + 1), 10000),
      },
    });
    this.client.on('error', () => {
      if (!this.warned)
        this.logger.warn('Redis tidak tersedia; cache dilewati');
      this.warned = true;
    });
    this.client.on('ready', () => {
      this.warned = false;
    });
  }
  onModuleInit(): void {
    void this.client.connect().catch(() => undefined);
  }
  onModuleDestroy(): void {
    if (this.client.isOpen) this.client.destroy();
  }
  async cached<T>(
    namespace: string,
    input: unknown,
    work: () => Promise<T>,
    ttl = 60,
  ): Promise<T> {
    if (!this.client.isReady) return work();
    let key: string | undefined;
    try {
      const version =
        (await this.client.get(`${this.prefix}catalog:version`)) ?? '0';
      key = `${this.prefix}cache:${namespace}:${version}:${createHash('sha256').update(JSON.stringify(input)).digest('hex')}`;
      const hit = await this.client.get(key);
      if (hit) return JSON.parse(hit) as T;
    } catch {
      /* Cache failure must never fail the catalog. */
    }
    const result = await work();
    if (key && this.client.isReady)
      await this.client
        .set(key, JSON.stringify(result), { EX: ttl })
        .catch(() => undefined);
    return result;
  }
  @OnEvent('course.published')
  @OnEvent('course.unpublished')
  @OnEvent('course.enrolled')
  @OnEvent('course.review-updated')
  async invalidateCatalog(): Promise<void> {
    if (this.client.isReady)
      await this.client
        .incr(`${this.prefix}catalog:version`)
        .catch(() => undefined);
  }
}
