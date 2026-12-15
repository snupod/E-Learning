export const configuration = () => ({
  env: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.API_PORT ?? 3000),
  corsOrigins: (process.env.CORS_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  mongo: {
    uri:
      process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/lms?replicaSet=rs1',
    db: process.env.MONGO_DB ?? 'lms',
  },
  elasticsearch: {
    node: process.env.ES_NODE ?? 'http://127.0.0.1:9200',
    coursesIndex: process.env.ES_INDEX_COURSES ?? 'lms-courses',
    syncIntervalMs: Number(process.env.ES_SYNC_INTERVAL_MS ?? 3_600_000),
    // Topologi cluster: naik skala cukup ganti env — kode tidak tersentuh.
    // Multi-node: nyalakan node ES ke-2 lalu set ES_REPLICAS=1 (kuning → hijau).
    shards: Number(process.env.ES_SHARDS ?? 1),
    replicas: Number(process.env.ES_REPLICAS ?? 0),
    refreshInterval: process.env.ES_REFRESH_INTERVAL ?? '1s',
  },
  redis: {
    url: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
    prefix: process.env.REDIS_PREFIX,
  },
  s3: {
    endpoint: process.env.S3_ENDPOINT ?? 'http://127.0.0.1:9000',
    /** Endpoint publik khusus URL presigned untuk browser (HTTPS). Kosong -> pakai endpoint internal. */
    publicEndpoint: process.env.S3_PUBLIC_ENDPOINT ?? '',
    region: process.env.S3_REGION ?? 'us-east-1',
    bucket: process.env.S3_BUCKET ?? 'lms-media',
    accessKey: process.env.S3_ACCESS_KEY ?? 'lmsadmin',
    secretKey: process.env.S3_SECRET_KEY ?? '',
    forcePathStyle: (process.env.S3_FORCE_PATH_STYLE ?? 'true') === 'true',
    uploadUrlTtlSec: Number(process.env.UPLOAD_URL_TTL_SEC ?? 900),
    playbackUrlTtlSec: Number(process.env.PLAYBACK_URL_TTL_SEC ?? 3600),
  },
  auth: {
    jwtAccessSecret: process.env.JWT_ACCESS_SECRET ?? '',
    jwtRefreshSecret: process.env.JWT_REFRESH_SECRET ?? '',
    accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
  },
  mail: {
    host: process.env.SMTP_HOST ?? '127.0.0.1',
    port: Number(process.env.SMTP_PORT ?? 1025),
    secure: (process.env.SMTP_SECURE ?? 'false') === 'true',
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
    from: process.env.MAIL_FROM ?? 'Arjuna Insight <no-reply@arjunainsight.id>',
    mailpitUrl: process.env.MAILPIT_URL ?? 'http://127.0.0.1:8025',
    /** Inbox tujuan notifikasi form kontak (kosong = hanya simpan ke database). */
    supportTo: process.env.CONTACT_EMAIL_TO ?? '',
  },
  appUrl: process.env.APP_URL ?? 'http://localhost:5173',
  ai: {
    /** URL aplikasi AI Tools (domain terpisah) — tujuan redirect SSO & callback pembayaran. */
    appUrl: process.env.AI_APP_URL ?? 'http://localhost:5174',
    proMonthlyPrice: Number(process.env.AI_PRO_MONTHLY_PRICE ?? 49000),
    proYearlyPrice: Number(process.env.AI_PRO_YEARLY_PRICE ?? 490000),
    freeDailyMessages: Number(process.env.AI_FREE_DAILY_MESSAGES ?? 20),
    maxMessagesPerSession: Number(
      process.env.AI_MAX_MESSAGES_PER_SESSION ?? 400,
    ),
    tokenPacks: parseAiTokenPacks(process.env.AI_TOKEN_PACKS_JSON),
  },
  payments: {
    mockEnabled:
      process.env.NODE_ENV !== 'production' &&
      process.env.PAYMENTS_MOCK === 'true',
    serverKey: process.env.MIDTRANS_SERVER_KEY ?? '',
    clientKey: process.env.MIDTRANS_CLIENT_KEY ?? '',
    isSandbox: (process.env.MIDTRANS_IS_SANDBOX ?? 'true') === 'true',
    platformFeePercent: Number(process.env.PLATFORM_FEE_PERCENT ?? 10),
    /** URL web utama — tujuan redirect Snap setelah pembayaran selesai. */
    appUrl:
      process.env.PAYMENTS_APP_URL ??
      process.env.APP_URL ??
      'http://localhost:5173',
    /** Masa berlaku transaksi sebelum dianggap expire (harus sama dengan aturan Midtrans). */
    expiryHours: Number(process.env.PAYMENTS_EXPIRY_HOURS ?? 24),
  },
});

interface AiTokenPack {
  id: string;
  tokens: number;
  price: number;
  label: string;
}

const DEFAULT_AI_TOKEN_PACKS: AiTokenPack[] = [
  { id: 'tokens_50k', tokens: 50_000, price: 25_000, label: 'Paket 50K Token' },
  {
    id: 'tokens_200k',
    tokens: 200_000,
    price: 79_000,
    label: 'Paket 200K Token',
  },
];

function parseAiTokenPacks(raw?: string): AiTokenPack[] {
  if (!raw) return DEFAULT_AI_TOKEN_PACKS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0)
      return DEFAULT_AI_TOKEN_PACKS;
    const packs = parsed
      .map((p): AiTokenPack | null => {
        const item = p as Record<string, unknown>;
        if (typeof item?.id !== 'string' || typeof item?.tokens !== 'number')
          return null;
        if (typeof item?.price !== 'number' || typeof item?.label !== 'string')
          return null;
        if (item.tokens <= 0 || item.price <= 0) return null;
        return {
          id: item.id,
          tokens: item.tokens,
          price: item.price,
          label: item.label,
        };
      })
      .filter((p): p is AiTokenPack => p !== null);
    return packs.length > 0 ? packs : DEFAULT_AI_TOKEN_PACKS;
  } catch {
    return DEFAULT_AI_TOKEN_PACKS;
  }
}
