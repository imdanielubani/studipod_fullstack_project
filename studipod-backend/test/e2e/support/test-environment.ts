import { config as loadDotenv } from 'dotenv';

/**
 * End-to-end tests run against real PostgreSQL and Valkey, but never the
 * development data: they use a separate "<name>_test" database and Valkey
 * database 15 with their own key prefix.
 *
 * Connection settings come from TEST_DATABASE_URL / TEST_REDIS_URL, or are
 * derived from DATABASE_URL / REDIS_URL in .env.
 */
export interface TestConnections {
  readonly databaseUrl: string;
  readonly redisUrl: string;
}

const TEST_REDIS_DB = '15';

export function resolveTestConnections(): TestConnections {
  loadDotenv({ quiet: true });
  const source = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!source) {
    throw new Error('Set TEST_DATABASE_URL (or DATABASE_URL in .env) to run the e2e tests.');
  }
  const database = new URL(source);
  if (!process.env.TEST_DATABASE_URL) {
    database.pathname = `${database.pathname.replace(/^\//, '')}_test`;
  }
  if (!database.pathname.endsWith('_test')) {
    throw new Error(
      `Refusing to run e2e tests against "${database.pathname}": the name must end in _test.`,
    );
  }

  const redis = new URL(
    process.env.TEST_REDIS_URL ?? process.env.REDIS_URL ?? 'redis://localhost:6379',
  );
  if (!process.env.TEST_REDIS_URL) redis.pathname = `/${TEST_REDIS_DB}`;
  return { databaseUrl: database.toString(), redisUrl: redis.toString() };
}

/** Environment for the application under test. Applied before any module loads. */
export function applyTestEnvironment(): void {
  const { databaseUrl, redisUrl } = resolveTestConnections();
  Object.assign(process.env, {
    NODE_ENV: 'test',
    APP_ENV: 'test',
    DATABASE_URL: databaseUrl,
    DIRECT_DATABASE_URL: databaseUrl,
    DATABASE_POOL_MAX: '5',
    REDIS_URL: redisUrl,
    REDIS_KEY_PREFIX: 'studipod-e2e:',
    // Queue keys share the e2e prefix, so resetState clears them too.
    BULLMQ_PREFIX: 'studipod-e2e:queue',
    // Push is "not set up" in tests, even when .env has VAPID keys.
    VAPID_PUBLIC_KEY: '',
    VAPID_PRIVATE_KEY: '',
    VAPID_SUBJECT: '',
    CORS_ALLOWED_ORIGINS: 'http://admin.test,http://webapp.test',
    ADMIN_DASHBOARD_URL: 'http://admin.test',
    ADMIN_EMAIL_DOMAIN: 'studipod.com',
    JWT_ADMIN_ACCESS_SECRET: 'e2e-admin-access-secret-0123456789abcdef',
    JWT_ADMIN_REFRESH_SECRET: 'e2e-admin-refresh-secret-0123456789abcdef',
    JWT_ADMIN_ACCESS_TTL: '10m',
    JWT_ADMIN_REFRESH_TTL: '24h',
    JWT_ACCESS_SECRET: 'e2e-candidate-access-secret-0123456789abcdef',
    JWT_REFRESH_SECRET: 'e2e-candidate-refresh-secret-0123456789abcdef',
    JWT_ACCESS_TTL: '15m',
    JWT_REFRESH_TTL: '30d',
    COOKIE_SECRET: 'e2e-cookie-secret-0123456789abcdef0123',
    // A test-only key (32 bytes, base64) for two-step secrets.
    TWO_STEP_ENCRYPTION_KEY: 'ZTJlLXR3by1zdGVwLWtleS0wMTIzNDU2Nzg5YWJjZGU=',
    // Never send real email from tests, even when .env configures SMTP.
    EMAIL_PROVIDER: 'log',
    SMTP_HOST: '',
    RESEND_API_KEY: '',
    PASSWORD_BREACH_CHECK_ENABLED: 'false',
    RATE_LIMIT_MAX: '10000',
    RATE_LIMIT_AUTH_MAX: '10000',
    // Fast hashing for tests only.
    ARGON2_MEMORY_KIB: '1024',
    ARGON2_TIME_COST: '1',
    ARGON2_PARALLELISM: '1',
    SWAGGER_ENABLED: 'false',
  });
}
