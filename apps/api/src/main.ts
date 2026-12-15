import { NestFactory } from '@nestjs/core';
import { startOtel } from './telemetry/otel.js';

async function bootstrap() {
  startOtel(); // Pertama: pasang instrumentasi sebelum aplikasi hidup (no-op tanpa env).
  const { AppModule } = await import('./app.module.js');
  const app = await NestFactory.create(AppModule, {
    logger:
      process.env.NODE_ENV === 'production'
        ? ['warn', 'error']
        : ['log', 'warn', 'error'],
  });

  const port = Number(process.env.API_PORT ?? 3000);
  const origins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.enableCors({ origin: origins, credentials: true });
  // Aktifkan trust proxy HANYA saat benar-benar di belakang proxy (produksi:
  // Caddy, set TRUST_PROXY=true di compose). Bila API terbuka langsung tanpa
  // proxy, trust proxy justru membuat X-Forwarded-For bisa dipalsukan lagi
  // (Express memercayai peer koneksi). Tanpa env ini, req.ip = IP socket —
  // aman dari spoof; tanpa proxy juga, throttle memakai IP asli.
  const trustProxy = process.env.TRUST_PROXY;
  if (trustProxy) {
    // INestApplication tidak mengekspos `set` — pakai instance Express di bawahnya.
    const expressApp = app.getHttpAdapter().getInstance() as {
      set: (key: string, value: unknown) => void;
    };
    expressApp.set(
      'trust proxy',
      trustProxy === 'true' ? 1 : Number(trustProxy) || trustProxy,
    );
  }
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();

  await app.listen(port);
  console.log(`[api] listening on http://localhost:${port}/api`);
}

await bootstrap();
