/**
 * The development server with the service worker turned on, for trying push notifications
 * and the install and notification banners: builds public/sw.js, then starts `next dev`
 * on port 3100 with NEXT_PUBLIC_DEV_SERVICE_WORKER=true. Extra arguments go to `next dev`.
 *
 * Browsers only allow a service worker on https:// or on localhost (docs/pwa/push-notifications.md).
 */
import { spawnSync, spawn } from 'node:child_process';

const isWindows = process.platform === 'win32';
const npx = isWindows ? 'npx.cmd' : 'npx';

const built = spawnSync(npx, ['serwist', 'build', 'serwist.config.mjs'], {
  stdio: 'inherit',
  shell: isWindows,
});
if (built.status !== 0) process.exit(built.status ?? 1);

const server = spawn(npx, ['next', 'dev', '--port', '3100', ...process.argv.slice(2)], {
  stdio: 'inherit',
  shell: isWindows,
  env: { ...process.env, NEXT_PUBLIC_DEV_SERVICE_WORKER: 'true' },
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.kill(signal));
}
server.on('exit', (code) => process.exit(code ?? 0));
