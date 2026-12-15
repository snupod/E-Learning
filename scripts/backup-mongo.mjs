import { spawn } from 'node:child_process';
import { existsSync, createWriteStream, createReadStream } from 'node:fs';
import { mkdir, stat, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { MongoClient } from 'mongodb';
import {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  PutObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
for (const path of ['apps/api/.env', '.env']) if (existsSync(path)) process.loadEnvFile(path);
const bucket = process.env.BACKUP_BUCKET ?? 'lms-backups';
const sourceDb = process.env.MONGO_DB ?? 'lms';
if (!/^[a-zA-Z0-9_-]+$/.test(sourceDb)) throw new Error('Nama database tidak valid');
const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT ?? 'http://127.0.0.1:9000',
  region: process.env.S3_REGION ?? 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY ?? '',
    secretAccessKey: process.env.S3_SECRET_KEY ?? '',
  },
});
const directory = resolve('.tmp/backups');

function docker(args) {
  const child = spawn(
    'docker',
    ['exec', '-i', process.env.MONGO_CONTAINER ?? 'lms-mongo', ...args],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] },
  );
  const done = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.stderr.on('data', () => {}); // Database tools may include connection details in diagnostics.
    child.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`MongoDB tool exited ${code}`)),
    );
  });
  // Attach immediately; the pipeline can fail before the exit is awaited.
  void done.catch(() => {});
  return { child, done };
}

async function backup() {
  await mkdir(directory, { recursive: true });
  const file = resolve(directory, `mongo-${Date.now()}.archive.gz`);
  const key = `mongo/${new Date().toISOString().replace(/[:.]/g, '-')}.archive.gz`;
  try {
    try {
      await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch (error) {
      if (error.$metadata?.httpStatusCode !== 404) throw error;
      await s3.send(new CreateBucketCommand({ Bucket: bucket }));
    }
    // Full replica-set dump plus oplog keeps related collections recoverable together.
    const dump = docker([
      'mongodump',
      '--uri=mongodb://127.0.0.1:27017/?directConnection=true',
      '--archive',
      '--gzip',
      '--oplog',
    ]);
    dump.child.stdin.end();
    await pipeline(dump.child.stdout, createWriteStream(file, { flags: 'wx' }));
    await dump.done;
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: createReadStream(file),
        ContentLength: (await stat(file)).size,
        ContentType: 'application/gzip',
      }),
    );
    console.log(`Backup MongoDB tersimpan: ${bucket}/${key}`);
    if (process.argv.includes('--restore-drill')) {
      const restoredDb = `${sourceDb}_restore_drill_${Date.now()}`;
      const download = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      const restore = docker([
        'mongorestore',
        '--uri=mongodb://127.0.0.1:27017/?directConnection=true',
        '--archive',
        '--gzip',
        `--nsInclude=${sourceDb}.*`,
        `--nsFrom=${sourceDb}.*`,
        `--nsTo=${restoredDb}.*`,
      ]);
      restore.child.stdout.resume();
      await pipeline(download.Body, restore.child.stdin);
      await restore.done;
      const mongo = new MongoClient(
        process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/lms?replicaSet=rs1',
        { maxPoolSize: 2 },
      );
      try {
        await mongo.connect();
        const collections = await mongo
          .db(sourceDb)
          .listCollections({}, { nameOnly: true })
          .toArray();
        for (const { name } of collections) {
          const [original, restored] = await Promise.all([
            mongo.db(sourceDb).collection(name).countDocuments(),
            mongo.db(restoredDb).collection(name).countDocuments(),
          ]);
          if (original !== restored)
            throw new Error(
              `Restore ${name}: ${restored}/${original}; hentikan penulisan saat drill untuk pembandingan konsisten`,
            );
        }
        await mongo.db(restoredDb).dropDatabase();
        console.log(
          `Restore drill lulus (${collections.length} koleksi); database drill dibersihkan.`,
        );
      } finally {
        await mongo.close();
      }
    }
  } finally {
    await unlink(file).catch(() => undefined);
  }
}

try {
  do {
    let success = false;
    try {
      await backup();
      success = true;
    } catch (error) {
      if (!process.argv.includes('--daemon')) throw error;
      console.error(
        'Backup MongoDB gagal; dicoba ulang satu jam lagi. Periksa Docker, MongoDB, dan MinIO.',
      );
    }
    if (!process.argv.includes('--daemon')) break;
    // Dedicated worker: one backup at a time, no catch-up storm after downtime.
    await new Promise((resolve) => setTimeout(resolve, success ? 86_400_000 : 3_600_000));
  } while (true);
} finally {
  s3.destroy();
}
