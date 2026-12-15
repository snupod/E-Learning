import { existsSync } from 'node:fs';
import { Client } from '@elastic/elasticsearch';
for (const path of ['apps/api/.env', '.env']) if (existsSync(path)) process.loadEnvFile(path);
const client = new Client({
  node: process.env.ES_NODE ?? 'http://127.0.0.1:9200',
  requestTimeout: 30000,
});
const suffix = Date.now();
let targets = [];
try {
  const { snapshots } = await client.snapshot.get({ repository: 'lms-minio', snapshot: '_all' });
  const snapshot = snapshots
    .filter((s) => s.state === 'SUCCESS')
    .sort((a, b) => (b.start_time_in_millis ?? 0) - (a.start_time_in_millis ?? 0))[0];
  if (!snapshot?.snapshot || !snapshot.indices?.length)
    throw new Error('Snapshot sukses belum tersedia');
  targets = snapshot.indices.map((name) => `restore-drill-${suffix}-${name}`);
  await client.snapshot.restore({
    repository: 'lms-minio',
    snapshot: snapshot.snapshot,
    wait_for_completion: true,
    include_aliases: false,
    include_global_state: false,
    rename_pattern: '(.+)',
    rename_replacement: `restore-drill-${suffix}-$1`,
  });
  await client.cluster.health({ index: targets, wait_for_status: 'green', timeout: '30s' });
  const count = await client.count({ index: targets });
  console.log(
    `Restore ES lulus: ${targets.length} indeks, ${count.count} dokumen; alias aktif tidak diubah.`,
  );
} finally {
  for (const index of targets) await client.indices.delete({ index }, { ignore: [404] });
  await client.close();
}
