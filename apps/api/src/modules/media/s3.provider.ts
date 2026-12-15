import { ConfigService } from '@nestjs/config';
import { S3Client } from '@aws-sdk/client-s3';
import type { Provider } from '@nestjs/common';

export const S3_CLIENT = Symbol('S3_CLIENT');

/**
 * Klien S3 untuk MEMBUAT URL presigned yang ditujukan ke browser.
 * Endpoint-nya bisa beda dari klien internal (yang dipakai server utk
 * operasi ke MinIO): URL presigned terikat host, jadi browser butuh
 * endpoint publik HTTPS (mis. https://media.asvuro.com), bukan
 * http://minio:9000 yang hanya valid di dalam cluster.
 */
export const S3_PUBLIC_CLIENT = Symbol('S3_PUBLIC_CLIENT');

function buildS3Client(config: ConfigService, endpoint: string): S3Client {
  return new S3Client({
    maxAttempts: 2,
    requestHandler: { connectionTimeout: 1000, requestTimeout: 5000 },
    region: config.get<string>('s3.region') ?? 'us-east-1',
    endpoint,
    // configuration.ts sudah menghasilkan boolean — jangan dibandingkan
    // lagi dengan string (true === 'true' selalu false).
    forcePathStyle: config.get<boolean>('s3.forcePathStyle') ?? true,
    credentials: {
      accessKeyId: config.get<string>('s3.accessKey') ?? 'lmsadmin',
      secretAccessKey: config.get<string>('s3.secretKey') ?? '',
    },
  });
}

export const s3ClientProvider: Provider = {
  provide: S3_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService) =>
    buildS3Client(
      config,
      config.get<string>('s3.endpoint') ?? 'http://127.0.0.1:9000',
    ),
};

export const s3PublicClientProvider: Provider = {
  provide: S3_PUBLIC_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService) =>
    buildS3Client(
      config,
      config.get<string>('s3.publicEndpoint') ||
        config.get<string>('s3.endpoint') ||
        'http://127.0.0.1:9000',
    ),
};
