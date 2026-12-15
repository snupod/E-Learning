import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

export interface ServiceCheck {
  ok: boolean;
  ms: number;
  detail?: string;
}

export interface HealthReport {
  status: 'ok' | 'degraded';
  version: string;
  uptimeSec: number;
  checks: Record<'mongo' | 'elasticsearch' | 'minio' | 'mailpit', ServiceCheck>;
}

const HTTP_TIMEOUT_MS = 1500;

@Injectable()
export class HealthService {
  constructor(
    @InjectConnection() private readonly mongoConnection: Connection,
    private readonly config: ConfigService,
  ) {}

  async check(): Promise<HealthReport> {
    const [mongo, elasticsearch, minio, mailpit] = await Promise.all([
      this.checkMongo(),
      this.checkHttp(
        `${this.config.get<string>('elasticsearch.node')}/_cluster/health`,
      ),
      this.checkHttp(
        `${this.config.get<string>('s3.endpoint')}/minio/health/live`,
      ),
      this.checkHttp(
        `${this.config.get<string>('mail.mailpitUrl')}/api/v1/info`,
      ),
    ]);
    return {
      status: mongo.ok ? 'ok' : 'degraded',
      version: process.env.npm_package_version ?? '0.1.0',
      uptimeSec: Math.floor(process.uptime()),
      checks: { mongo, elasticsearch, minio, mailpit },
    };
  }

  private async checkMongo(): Promise<ServiceCheck> {
    const start = Date.now();
    try {
      const db = this.mongoConnection.db;
      if (!db) {
        return {
          ok: false,
          ms: Date.now() - start,
          detail: `readyState=${this.mongoConnection.readyState}`,
        };
      }
      const res = await db
        .admin()
        .command({ ping: 1 }, { timeoutMS: HTTP_TIMEOUT_MS });
      return {
        ok: (res as { ok: number }).ok === 1,
        ms: Date.now() - start,
        detail: `db=${this.mongoConnection.name}`,
      };
    } catch (e) {
      return {
        ok: false,
        ms: Date.now() - start,
        detail: (e as Error).message,
      };
    }
  }

  private async checkHttp(url: string): Promise<ServiceCheck> {
    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HTTP_TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: controller.signal });
      return {
        ok: res.ok,
        ms: Date.now() - start,
        detail: `HTTP ${res.status}`,
      };
    } catch (e) {
      return {
        ok: false,
        ms: Date.now() - start,
        detail: (e as Error).message,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
