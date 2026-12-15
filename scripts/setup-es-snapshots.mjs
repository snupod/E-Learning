import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { Client } from '@elastic/elasticsearch';
import { S3Client, CreateBucketCommand, HeadBucketCommand } from '@aws-sdk/client-s3';
for (const path of ['apps/api/.env', '.env']) if (existsSync(path)) process.loadEnvFile(path);
const bucket = process.env.BACKUP_BUCKET ?? 'lms-backups';
if (!process.env.S3_ACCESS_KEY || !process.env.S3_SECRET_KEY)
  throw new Error('S3_ACCESS_KEY dan S3_SECRET_KEY wajib diisi');
const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT ?? 'http://127.0.0.1:9000',
  region: process.env.S3_REGION ?? 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY,
    secretAccessKey: process.env.S3_SECRET_KEY,
  },
});
const client = new Client({
  node: process.env.ES_NODE ?? 'http://127.0.0.1:9200',
  requestTimeout: 30000,
});
try {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch (error) {
    if (error.$metadata?.httpStatusCode !== 404) throw error;
    await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  }
  for (const [setting, value] of [
    ['access_key', process.env.S3_ACCESS_KEY],
    ['secret_key', process.env.S3_SECRET_KEY],
  ]) {
    const result = spawnSync(
      'docker',
      [
        'exec',
        '-i',
        process.env.ES_CONTAINER ?? 'lms-elasticsearch',
        '/usr/share/elasticsearch/bin/elasticsearch-keystore',
        'add',
        '-x',
        '-f',
        `s3.client.default.${setting}`,
      ],
      { input: value, encoding: 'utf8', windowsHide: true },
    );
    if (result.status !== 0)
      throw new Error(`Keystore ${setting} gagal; pastikan Docker/ES tersedia`);
  }
  await client.nodes.reloadSecureSettings({});
  await client.snapshot.createRepository({
    name: 'lms-minio',
    type: 's3',
    settings: {
      bucket,
      endpoint: process.env.ES_S3_ENDPOINT ?? 'http://minio:9000',
      path_style_access: true,
      base_path: 'elasticsearch',
      region: process.env.S3_REGION ?? 'us-east-1',
    },
  });
  await client.snapshot.verifyRepository({ name: 'lms-minio' });
  await client.slm.putLifecycle({
    policy_id: 'lms-daily',
    name: '<lms-{now/d}>',
    schedule: '0 30 18 * * ?',
    repository: 'lms-minio',
    config: {
      indices: [`${process.env.ES_INDEX_COURSES ?? 'lms-courses'}-v-*`],
      include_global_state: false,
    },
    retention: { expire_after: '14d', min_count: 3, max_count: 30 },
  });
  if (process.argv.includes('--snapshot-now')) {
    const result = await client.snapshot.create({
      repository: 'lms-minio',
      snapshot: `lms-manual-${Date.now()}`,
      indices: [`${process.env.ES_INDEX_COURSES ?? 'lms-courses'}-v-*`],
      include_global_state: false,
      wait_for_completion: true,
    });
    if (result.snapshot?.state !== 'SUCCESS') throw new Error('Snapshot belum sukses');
    console.log('Snapshot manual SUCCESS');
  }
  console.log(
    `Repository terverifikasi: ${bucket}/elasticsearch; snapshot harian 01:30 WIB, retensi 14 hari.`,
  );
} finally {
  await client.close();
  s3.destroy();
}
