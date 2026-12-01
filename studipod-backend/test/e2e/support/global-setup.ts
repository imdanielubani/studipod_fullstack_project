import { execFileSync } from 'node:child_process';
import { Client } from 'pg';
import { resolveTestConnections } from './test-environment';

/** Creates the "_test" database if needed and applies every migration to it. */
export default async function globalSetup(): Promise<void> {
  const { databaseUrl } = resolveTestConnections();
  const target = new URL(databaseUrl);
  const name = target.pathname.replace(/^\//, '');

  const admin = new URL(databaseUrl);
  admin.pathname = '/postgres';
  admin.search = '';
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (rowCount === 0) {
      // The name is validated to end in "_test" and comes from configuration, not input.
      await client.query(`CREATE DATABASE "${name.replace(/"/g, '')}"`);
    }
  } finally {
    await client.end();
  }

  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: databaseUrl, DIRECT_DATABASE_URL: databaseUrl },
    // An open stdin makes the Prisma CLI wait for input; close it.
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 120_000,
  });
}
