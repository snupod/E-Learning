import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { resourceFromAttributes } from '@opentelemetry/resources';

/**
 * OpenTelemetry untuk API NestJS.
 *
 * - Aktif hanya bila OTEL_EXPORTER_OTLP_ENDPOINT diset (Grafana Cloud/di-mana pun).
 * - NodeSDK membaca standar env OTel: OTEL_EXPORTER_OTLP_ENDPOINT dan
 *   OTEL_EXPORTER_OTLP_HEADERS (mis. auth Grafana Cloud: base64 user:token).
 * - Tanpa env = tanpa efek (tidak membebani aplikasi).
 * - Pindah dari Grafana Cloud ke self-hosted = cukup ganti env, kode tetap.
 */

let sdk: NodeSDK | undefined;

/**
 * Muat apps/api/.env lebih awal — ConfigModule baru memuat env SETELAH startOtel.
 * Hanya mengisi variabel yang BELUM ada di process.env — env dari shell/CI selalu menang.
 */
function muatEnvFile(): void {
  const kandidat = [
    join(process.cwd(), '.env'),
    join(import.meta.dirname ?? '.', '../../.env'), // dist/telemetry → apps/api
    join(import.meta.dirname ?? '.', '../.env'), // src/telemetry → apps/api
  ];
  const envFile = kandidat.find((k) => existsSync(k));
  if (!envFile) return;
  try {
    const baris = readFileSync(envFile, 'utf8').split('\n');
    for (const barisEnv of baris) {
      const bersih = barisEnv.trim();
      if (!bersih || bersih.startsWith('#')) continue;
      const eq = bersih.indexOf('=');
      if (eq <= 0) continue;
      const kunci = bersih.slice(0, eq).trim();
      let nilai = bersih.slice(eq + 1).trim();
      if (
        (nilai.startsWith('"') && nilai.endsWith('"')) ||
        (nilai.startsWith("'") && nilai.endsWith("'"))
      ) {
        nilai = nilai.slice(1, -1);
      }
      if (!(kunci in process.env)) process.env[kunci] = nilai;
    }
  } catch {
    /* file tak terbaca — abaikan */
  }
}

export function startOtel(): void {
  if (sdk) return; // Penjaga anti-duplikasi: SDK hanya boleh nyala sekali.
  muatEnvFile();
  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  if (!endpoint) return; // Observability dimatikan — no-op.

  const serviceName = process.env.OTEL_SERVICE_NAME ?? 'lms-api';
  if (!process.env.OTEL_TRACES_SAMPLER) {
    process.env.OTEL_TRACES_SAMPLER = 'parentbased_traceidratio';
    process.env.OTEL_TRACES_SAMPLER_ARG ??=
      process.env.NODE_ENV === 'production' ? '0.15' : '1';
  }

  sdk = new NodeSDK({
    resource: resourceFromAttributes({
      'service.name': serviceName,
      'service.version': process.env.npm_package_version ?? '0.0.1',
      'deployment.environment': process.env.NODE_ENV ?? 'development',
    }),
    traceExporter: new OTLPTraceExporter({ url: `${endpoint}/v1/traces` }),
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({ url: `${endpoint}/v1/metrics` }),
        exportIntervalMillis: 15_000,
      }),
    ],
    instrumentations: [
      getNodeAutoInstrumentations({
        // Instrumentasi yang relevan untuk LMS; sisanya ikut default.
        '@opentelemetry/instrumentation-fs': { enabled: false }, // bising & tidak perlu
      }),
    ],
  });

  sdk.start();
  console.log(`[otel] aktif → ${endpoint} (service: ${serviceName})`);
}

/** Matikan dengan rapi saat proses berhenti (flush span tersisa). */
export async function stopOtel(): Promise<void> {
  await sdk?.shutdown().catch(() => {});
}
