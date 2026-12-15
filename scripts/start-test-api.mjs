import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const build = spawnSync(
  process.execPath,
  [resolve(root, 'node_modules/@nestjs/cli/bin/nest.js'), 'build'],
  { cwd: resolve(root, 'apps/api'), stdio: 'inherit' },
);
if (build.status !== 0) process.exit(build.status ?? 1);
const child = spawn(process.execPath, [resolve(root, 'apps/api/dist/main.js')], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    API_PORT: new URL(process.env.API_URL ?? 'http://localhost:3000').port || '3000',
    THROTTLE_AUTH_LIMIT: '1000',
    THROTTLE_LOGIN_LIMIT: '1000',
    THROTTLE_CONTACT_LIMIT: '1000',
  },
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', (code) => process.exit(code ?? 1));
