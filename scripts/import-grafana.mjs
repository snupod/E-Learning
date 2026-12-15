#!/usr/bin/env node
/**
 * Impor dashboard + aturan alert + contact point ke Grafana (Cloud maupun self-hosted).
 *
 * Pakai:
 *   GRAFANA_URL=https://<slug>.grafana.net \
 *   GRAFANA_TOKEN=<service account token, role Admin> \
 *   [ALERT_EMAIL=ops@contoh.id[,kedua@contoh.id]] \
 *   [ALERT_TELEGRAM_CHAT_ID=<chat id> TELEGRAM_BOT_TOKEN=<bot token>] \
 *   [--dry-run] [--apply-policies]
 *   node scripts/import-grafana.mjs
 *
 * --apply-policies: ubah notification policy default agar alert rute ke contact
 * point yang dibuat di sini (PUT pohon policy — bila akun punya policy sendiri,
 * jalankan manual dari UI).
 */
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const applyPolicies = args.has('--apply-policies');

const base = (process.env.GRAFANA_URL ?? '').replace(/\/+$/, '');
const token = process.env.GRAFANA_TOKEN ?? '';
if (!base || !token) {
  console.error(
    'GRAFANA_URL dan GRAFANA_TOKEN wajib diisi (token tidak dicetak).',
  );
  process.exit(1);
}

const api = async (path, init = {}) => {
  const res = await fetch(`${base}/api${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  if (!res.ok) {
    throw new Error(`${init.method ?? 'GET'} ${path} → ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  }
  return body;
};

/** Ganti placeholder ${DS_*} di dashboard dengan UID datasource aktual. */
function bindDatasources(node, byUid) {
  if (Array.isArray(node)) return node.map((n) => bindDatasources(n, byUid));
  if (!node || typeof node !== 'object') return node;
  if (typeof node.datasource === 'string') {
    return { ...node, datasource: bindRef(node.datasource, byUid) };
  }
  if (node.datasource && typeof node.datasource === 'object') {
    node = {
      ...node,
      datasource: bindRef(node.datasource.uid ?? '', byUid),
    };
  }
  if (node.type === 'datasource' && node.query) {
    // Variabel template datasource: filter by type via regex di query
    node = { ...node, query: bindRef(node.query, byUid) };
  }
  for (const [key, value] of Object.entries(node)) {
    if (typeof value === 'object') node[key] = bindDatasources(value, byUid);
  }
  return node;
}

function bindRef(ref, byUid) {
  if (ref === '${DS_PROMETHEUS}') return { type: 'prometheus', uid: byUid.prometheus };
  if (ref === '${DS_LOKI}') return { type: 'loki', uid: byUid.loki };
  if (ref.includes('${DS_PROMETHEUS}')) return ref.replaceAll('${DS_PROMETHEUS}', byUid.prometheus);
  if (ref.includes('${DS_LOKI}')) return ref.replaceAll('${DS_LOKI}', byUid.loki);
  return ref;
}

const main = async () => {
  // 1. Pilih datasource
  const sources = await api('/datasources');
  const byUid = {
    prometheus: sources.find((s) => s.type === 'prometheus')?.uid,
    loki: sources.find((s) => s.type === 'loki')?.uid,
  };
  console.log('Datasource terpilih:', byUid);

  // 2. Folder "lms" untuk dashboard & alert
  let folder;
  try {
    folder = await api('/folders/lms');
  } catch {
    folder = await api('/folders', {
      method: 'POST',
      body: JSON.stringify({ title: 'lms' }),
    });
  }
  console.log('Folder:', folder.title, folder.uid);

  // 3. Dashboard
  for (const file of ['lms-api.dashboard.json', 'lms-web.dashboard.json']) {
    const dashboard = bindDatasources(
      JSON.parse(await readFile(join(here, '..', 'infra', 'observability', file), 'utf8')),
      byUid,
    );
    delete dashboard.id;
    if (dryRun) {
      console.log(`[dry-run] dashboard ${dashboard.title} dipersiapkan`);
      continue;
    }
    const res = await api('/dashboards/db', {
      method: 'POST',
      body: JSON.stringify({
        dashboard,
        overwrite: true,
        folderUid: folder.uid,
      }),
    });
    console.log(`Dashboard ${dashboard.title} → ${res.url ?? res.uid}`);
  }

  // 4. Contact point (email / telegram opsional)
  let contactUid;
  const email = process.env.ALERT_EMAIL;
  const tgChat = process.env.ALERT_TELEGRAM_CHAT_ID;
  const tgBot = process.env.TELEGRAM_BOT_TOKEN;
  if (email || (tgChat && tgBot)) {
    const existing = await api('/v1/provisioning/contact-points');
    const found = existing.find((c) => c.name === 'lms-alerts');
    const settings = email
      ? { addresses: email.split(',').map((s) => s.trim()) }
      : { botToken: tgBot, chat_id: tgChat };
    const body = {
      name: 'lms-alerts',
      type: email ? 'email' : 'telegram',
      settings,
      disableResolveMessage: false,
    };
    if (found) {
      contactUid = found.uid;
      if (!dryRun) {
        await api(`/v1/provisioning/contact-points/${found.uid}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
      }
      console.log(`Contact point 'lms-alerts' diperbarui (${found.uid})`);
    } else {
      if (!dryRun) {
        const created = await api('/v1/provisioning/contact-points', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        contactUid = created.uid;
      }
      console.log("Contact point 'lms-alerts' dibuat");
    }
  } else {
    console.log('ALERT_EMAIL / ALERT_TELEGRAM_CHAT_ID tidak diisi — contact point dilewati');
  }

  // 5. Aturan alert (Grafana-managed) dari alerts.yml
  const rulesYml = await readFile(
    join(here, '..', 'infra', 'observability', 'alerts.yml'),
    'utf8',
  );
  const alerts = [...rulesYml.matchAll(/- alert:\s*(\S+)\s*\n\s*expr:\s*(.+)\n\s*for:\s*(\S+)\s*\n\s*labels:\s*\{([^}]*)\}\s*\n\s*annotations:\s*\{([^}]*)\}/g)];
  if (!alerts.length) throw new Error('Tidak ada aturan terbaca dari alerts.yml');
  const groups = await api('/v1/provisioning/rules');
  const existingGroup = groups.find((g) => g.name === 'lms');
  const ruleList = alerts.map(([_, alert, expr, forDuration]) => ({
    title: alert,
    condition: 'A',
    for: forDuration,
    data: [
      {
        refId: 'A',
        relativeTimeRange: { from: 300, to: 0 },
        datasourceUid: byUid.prometheus,
        model: {
          datasource: { type: 'prometheus', uid: byUid.prometheus },
          expr: expr.trim(),
          instant: true,
          intervalMs: 1000,
          maxDataPoints: 43200,
          refId: 'A',
        },
      },
    ],
    labels: Object.fromEntries(
      alerts.find((a) => a[1] === alert)[4].split(',').map((p) => p.split(':').map((s) => s.trim().replace(/['"]/g, ''))).map(([k, ...v]) => [k, v.join(':')]),
    ),
    annotations: Object.fromEntries(
      alerts.find((a) => a[1] === alert)[5].split(',').map((p) => p.split(':').map((s) => s.trim().replace(/['"]/g, ''))).map(([k, ...v]) => [k, v.join(':')]),
    ),
  }));
  const groupBody = {
    name: existingGroup?.name ?? 'lms',
    interval: '1m',
    rules: ruleList,
  };
  if (dryRun) {
    console.log(`[dry-run] ${ruleList.length} aturan alert dipersiapkan`);
  } else if (existingGroup) {
    await api(`/v1/provisioning/rules/${existingGroup.name}`, {
      method: 'PUT',
      body: JSON.stringify(groupBody),
    });
    console.log(`Grup alert 'lms' diperbarui (${ruleList.length} aturan)`);
  } else {
    await api('/v1/provisioning/rules', {
      method: 'POST',
      body: JSON.stringify(groupBody),
    });
    console.log(`Grup alert 'lms' dibuat (${ruleList.length} aturan)`);
  }

  // 6. Policy (opsional)
  if (applyPolicies && contactUid) {
    const tree = await api('/v1/provisioning/policies');
    tree.receiver = tree.receiver ?? 'grafana-default-email';
    tree.group_by = tree.group_by ?? ['grafana_folder', 'alertname'];
    tree.routes = [
      ...(tree.routes ?? []).filter((r) => r.object_matchers?.[0]?.[2] !== 'lms'),
      {
        receiver: 'lms-alerts',
        object_matchers: [['grafana_folder', '=', 'lms']],
      },
    ];
    if (!dryRun) {
      await api('/v1/provisioning/policies', {
        method: 'PUT',
        body: JSON.stringify(tree),
      });
    }
    console.log('Notification policy diperbarui: folder lms → lms-alerts');
  } else if (contactUid && !applyPolicies) {
    console.log("Tambahkan --apply-policies untuk merutekan alert ke 'lms-alerts'");
  }

  console.log(dryRun ? 'SELESAI (dry-run)' : 'SELESAI');
};

main().catch((error) => {
  console.error('Gagal:', error.message);
  process.exit(1);
});
