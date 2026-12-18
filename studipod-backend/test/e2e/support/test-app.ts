import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Controller, Get, UseGuards } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { Redis } from 'ioredis';
import { AppModule } from '../../../src/app.module';
import { configureApp, createFastifyAdapter } from '../../../src/bootstrap';
import { PrismaService } from '../../../src/database/prisma.service';
import { CatalogueStore } from '../../../src/modules/catalogue/catalogue-store.service';
import { FirebaseAuthVerifier } from '../../../src/integrations/firebase/firebase-auth';
import { GoogleSignInVerifier } from '../../../src/integrations/google/google-sign-in';
import type { SignInVerification } from '../../../src/integrations/sign-in-identity';
import {
  ObjectStorage,
  type PrivateObject,
  type PublicObject,
  type SignedLink,
} from '../../../src/integrations/cloudflare-r2/object-storage';
import { SUPER_ADMIN_ROLE } from '../../../src/modules/admin/permissions/permission-catalogue';
import {
  AdminAuthGuard,
  CurrentAdministrator,
  PermissionsGuard,
  RequirePermissions,
} from '../../../src/modules/authentication/admin/guards/admin-auth.guard';
import type { AuthenticatedAdministrator } from '../../../src/modules/authentication/admin/admin-session.service';
import { AuthenticationModule } from '../../../src/modules/authentication/authentication.module';
import { DataExportModule } from '../../../src/modules/data-export/data-export.module';
import { PasswordHasher } from '../../../src/modules/authentication/password/password-hasher.service';
import { EmailService, type EmailMessage } from '../../../src/modules/email/email.service';
import { NotificationSettingsStore } from '../../../src/modules/notifications/notification-settings.store';
import { REDIS_CLIENT } from '../../../src/shared/redis/redis.module';

export const DASHBOARD_ORIGIN = 'http://admin.test';
export const WEBAPP_ORIGIN = 'http://webapp.test';
export const AUTH = '/api/v1/admin/auth';

/** Records emails instead of sending them. */
export class CapturingEmailService {
  readonly sent: EmailMessage[] = [];

  send(message: EmailMessage): Promise<void> {
    this.sent.push(message);
    return Promise.resolve();
  }

  sendInBackground(message: EmailMessage): void {
    this.sent.push(message);
  }

  to(address: string): EmailMessage[] {
    return this.sent.filter((message) => message.to === address);
  }

  lastCodeFor(address: string): string {
    const code = this.to(address)
      .map((message) => /sign-in code is (\d{6})/.exec(message.text)?.[1])
      .filter((value): value is string => value !== undefined)
      .at(-1);
    if (!code) throw new Error(`No sign-in code was emailed to ${address}`);
    return code;
  }

  lastLinkTokenFor(address: string): string {
    const token = this.to(address)
      .map((message) => /token=([A-Za-z0-9_-]+)/.exec(message.text)?.[1])
      .filter((value): value is string => value !== undefined)
      .at(-1);
    if (!token) throw new Error(`No password link was emailed to ${address}`);
    return token;
  }
}

export const TEST_MEDIA_URL = 'https://media.test';

export const TEST_PRIVATE_URL = 'https://private.test';

/** Keeps public and private objects in memory instead of Cloudflare R2. */
export class MemoryObjectStorage {
  readonly objects = new Map<string, PublicObject>();
  readonly privateObjects = new Map<string, PrivateObject>();
  configured = true;
  privateConfigured = true;

  isConfigured(): boolean {
    return this.configured;
  }

  putPublicObject(object: PublicObject): Promise<void> {
    this.objects.set(object.key, object);
    return Promise.resolve();
  }

  deletePublicObjectSafely(key: string): Promise<void> {
    this.objects.delete(key);
    return Promise.resolve();
  }

  publicUrl(key: string): string {
    return `${TEST_MEDIA_URL}/${key}`;
  }

  publicUrlOrNull(key: string | null): string | null {
    return key ? this.publicUrl(key) : null;
  }

  isPrivateConfigured(): boolean {
    return this.privateConfigured;
  }

  putPrivateObject(object: PrivateObject): Promise<void> {
    this.privateObjects.set(object.key, object);
    return Promise.resolve();
  }

  deletePrivateObjectSafely(key: string): Promise<void> {
    this.privateObjects.delete(key);
    return Promise.resolve();
  }

  /** Signed in 5 minute windows and valid for two, like the real one. */
  signedPrivateUrl(key: string, _file: unknown, now: Date = new Date()): Promise<SignedLink> {
    const windowMs = 300_000;
    const start = Math.floor(now.getTime() / windowMs) * windowMs;
    return Promise.resolve({
      url: `${TEST_PRIVATE_URL}/${key}?signed=${start}`,
      downloadUrl: `${TEST_PRIVATE_URL}/${key}?signed=${start}&download=1`,
      expiresAt: new Date(start + 2 * windowMs),
    });
  }

  /** A link that opens a file in the page (feed photos and videos), signed like the real one. */
  signedPrivateViewUrl(key: string, _contentType: string, now: Date = new Date()): Promise<string> {
    const start = Math.floor(now.getTime() / 300_000) * 300_000;
    return Promise.resolve(`${TEST_PRIVATE_URL}/${key}?signed=${start}&view=1`);
  }

  /** A download link that lasts `expiresInSeconds`, like the real one. */
  signedPrivateDownloadUrl(
    key: string,
    _file: unknown,
    expiresInSeconds: number,
    now: Date = new Date(),
  ): Promise<{ url: string; expiresAt: Date }> {
    const expiresAt = new Date(now.getTime() + expiresInSeconds * 1000);
    return Promise.resolve({
      url: `${TEST_PRIVATE_URL}/${key}?expires=${expiresAt.getTime()}&download=1`,
      expiresAt,
    });
  }
}

/** Answers Firebase ID tokens (Apple) from a table instead of calling Firebase. */
export class FakeFirebaseVerifier {
  readonly tokens = new Map<string, SignInVerification>();
  configured = true;

  isConfigured(): boolean {
    return this.configured;
  }

  verify(idToken: string): Promise<SignInVerification> {
    return Promise.resolve(this.tokens.get(idToken) ?? { ok: false, reason: 'INVALID_TOKEN' });
  }
}

/** Answers Google sign-in codes from a table instead of calling Google. */
export class FakeGoogleVerifier {
  readonly codes = new Map<string, SignInVerification>();
  configured = true;

  isConfigured(): boolean {
    return this.configured;
  }

  verify(code: string): Promise<SignInVerification> {
    return Promise.resolve(this.codes.get(code) ?? { ok: false, reason: 'INVALID_CODE' });
  }
}

/** Routes used only to exercise the admin guards. */
@Controller({ path: 'admin/test-probe', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class GuardProbeController {
  @Get('dashboard')
  @RequirePermissions('dashboard.view')
  dashboard(@CurrentAdministrator() administrator: AuthenticatedAdministrator): { id: string } {
    return { id: administrator.id };
  }

  @Get('audit')
  @RequirePermissions('audit.view')
  audit(): { ok: true } {
    return { ok: true };
  }
}

export interface TestApp {
  readonly app: NestFastifyApplication;
  readonly prisma: PrismaService;
  readonly redis: Redis;
  readonly email: CapturingEmailService;
  readonly storage: MemoryObjectStorage;
  readonly hasher: PasswordHasher;
  readonly firebase: FakeFirebaseVerifier;
  readonly google: FakeGoogleVerifier;
}

export async function createTestApp(): Promise<TestApp> {
  const email = new CapturingEmailService();
  const storage = new MemoryObjectStorage();
  const firebase = new FakeFirebaseVerifier();
  const google = new FakeGoogleVerifier();
  const moduleRef = await Test.createTestingModule({
    // AuthenticationModule exports the guards' dependencies, as it will for feature modules.
    // DataExportModule runs in the worker; it is loaded here so tests can build an export.
    imports: [AppModule, AuthenticationModule, DataExportModule],
    controllers: [GuardProbeController],
  })
    .overrideProvider(EmailService)
    .useValue(email)
    .overrideProvider(ObjectStorage)
    .useValue(storage)
    .overrideProvider(FirebaseAuthVerifier)
    .useValue(firebase)
    .overrideProvider(GoogleSignInVerifier)
    .useValue(google)
    .compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(createFastifyAdapter(0));
  await configureApp(app);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  return {
    app,
    prisma: app.get(PrismaService),
    redis: app.get<Redis>(REDIS_CLIENT),
    email,
    storage,
    hasher: app.get(PasswordHasher),
    firebase,
    google,
  };
}

/** Empties every table the tests write to (roles and permissions are kept) and Valkey test keys. */
let seedStatements: string[] | null = null;
/** The INSERT statements of the catalogue seed migration. */
/** Migrations that write catalogue rows (rather than change the schema). */
const CATALOGUE_DATA_MIGRATIONS = [
  '_catalogue_seed',
  '_catalogue_profession_categories',
  '_exam_directory_seed',
];

function catalogueSeed(): string[] {
  if (!seedStatements) {
    const dir = join(process.cwd(), 'prisma', 'migrations');
    // The seed, then the data migrations that change it, in migration order.
    const folders = readdirSync(dir)
      .filter((name) => CATALOGUE_DATA_MIGRATIONS.some((suffix) => name.endsWith(suffix)))
      .sort();
    if (folders.length !== CATALOGUE_DATA_MIGRATIONS.length) {
      throw new Error('Catalogue data migrations not found');
    }
    seedStatements = folders.flatMap((folder) =>
      readFileSync(join(dir, folder, 'migration.sql'), 'utf8')
        .split(/;\s*\n/)
        .map((statement) => statement.replace(/^--.*$/gm, '').trim())
        .filter((statement) => statement.length > 0),
    );
  }
  return seedStatements;
}

export async function resetState({
  app,
  prisma,
  redis,
  email,
  storage,
  firebase,
  google,
}: TestApp): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE catalogue_imports, catalogue_request_askers, catalogue_requests, user_refresh_tokens, user_sessions, users, admin_sign_in_reports, audit_logs, admin_access_requests, admin_password_reset_tokens, admin_refresh_tokens, admin_sessions, admin_sign_in_challenges, administrator_roles, administrators CASCADE',
  );
  // Moderation numbers start again (RPT-2001, APL-101) so tests can name them.
  await prisma.$executeRawUnsafe('ALTER SEQUENCE moderation_cases_number_seq RESTART WITH 2001');
  await prisma.$executeRawUnsafe('ALTER SEQUENCE moderation_appeals_number_seq RESTART WITH 101');
  // The catalogue is seeded by a migration; tests that change it get a fresh copy each time.
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE catalogue_exams, catalogue_professions, catalogue_profession_groups, catalogue_education_levels, catalogue_languages, catalogue_country_settings, catalogue_regions CASCADE',
  );
  for (const statement of catalogueSeed()) await prisma.$executeRawUnsafe(statement);
  app.get(CatalogueStore).invalidate();
  app.get(NotificationSettingsStore, { strict: false }).invalidate();
  const prefix = redis.options.keyPrefix ?? '';
  const keys = await redis.keys(`${prefix}*`);
  if (keys.length > 0) {
    // KEYS returns prefixed names; strip the prefix because DEL adds it again.
    await redis.del(...keys.map((key) => key.slice(prefix.length)));
  }
  email.sent.length = 0;
  storage.objects.clear();
  storage.configured = true;
  storage.privateObjects.clear();
  storage.privateConfigured = true;
  firebase.tokens.clear();
  firebase.configured = true;
  google.codes.clear();
  google.configured = true;
}

export interface SeedAdministrator {
  readonly email: string;
  readonly password?: string;
  readonly firstName?: string;
  readonly lastName?: string;
  readonly roles?: readonly string[];
}

export async function seedAdministrator(
  { prisma, hasher }: TestApp,
  {
    email,
    password,
    firstName = 'Ada',
    lastName = 'Lovelace',
    roles = [SUPER_ADMIN_ROLE.key],
  }: SeedAdministrator,
): Promise<string> {
  const roleRecords = await prisma.role.findMany({ where: { key: { in: [...roles] } } });
  const administrator = await prisma.administrator.create({
    data: {
      email,
      firstName,
      lastName,
      passwordHash: password ? await hasher.hash(password) : null,
      roles: { create: roleRecords.map((role) => ({ roleId: role.id })) },
    },
  });
  return administrator.id;
}
