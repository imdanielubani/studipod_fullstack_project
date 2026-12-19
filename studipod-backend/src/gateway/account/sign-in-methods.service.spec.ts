import type { PrismaService } from '../../database/prisma.service';
import { IdentityProvider } from '../../database/prisma/generated/client';
import type { FirebaseAuthVerifier } from '../../integrations/firebase/firebase-auth';
import type { GoogleSignInVerifier } from '../../integrations/google/google-sign-in';
import type { SignInVerification } from '../../integrations/sign-in-identity';
import type { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import type { AccountSettingsEmails } from './account-settings.emails';
import { canUnlink, shownProviders, SignInMethodsService } from './sign-in-methods.service';

const NOW = new Date('2026-12-15T10:00:00Z');
const IDENTITY_ID = '019a7c1e-5b2d-7c40-9a1e-2f3b4c5d6e70';
const GOOGLE_OK: SignInVerification = {
  ok: true,
  identity: {
    provider: 'google',
    subject: 'g-123',
    email: 'Amara@Gmail.com',
    emailVerified: true,
    name: 'Amara Okafor',
  },
};

interface SetupOptions {
  readonly passwordHash?: string | null;
  readonly identities?: { id: string; provider: IdentityProvider; email: string }[];
  readonly existing?: { userId: string } | null;
  readonly linkedProviders?: IdentityProvider[];
  readonly verification?: SignInVerification;
}

function setup({
  passwordHash = 'hash',
  identities = [],
  existing = null,
  linkedProviders = [],
  verification = GOOGLE_OK,
}: SetupOptions = {}) {
  const user = {
    id: 'u1',
    email: 'amara.okafor@example.com',
    firstName: 'Amara',
    passwordHash,
    identities: identities.map((identity) => ({
      ...identity,
      createdAt: NOW,
      lastUsedAt: NOW,
    })),
  };
  const prisma = {
    user: { findUnique: jest.fn(() => Promise.resolve(user)) },
    userIdentity: {
      findUnique: jest.fn(() => Promise.resolve(existing)),
      findMany: jest.fn(() => Promise.resolve(linkedProviders.map((provider) => ({ provider })))),
      create: jest.fn(() => Promise.resolve({})),
      deleteMany: jest.fn(() => Promise.resolve({ count: 1 })),
    },
  };
  const google = {
    isConfigured: () => true,
    verify: jest.fn(() => Promise.resolve(verification)),
  };
  const firebase = { isConfigured: () => false, verify: jest.fn() };
  const emails = { signInMethodAdded: jest.fn() };
  const audit = { recordSafely: jest.fn(() => Promise.resolve()) };
  const service = new SignInMethodsService(
    prisma as unknown as PrismaService,
    google as unknown as GoogleSignInVerifier,
    firebase as unknown as FirebaseAuthVerifier,
    emails as unknown as AccountSettingsEmails,
    audit as unknown as AuditLogService,
  );
  return { service, prisma, emails, audit };
}

describe('canUnlink', () => {
  it('needs a password or another connected account', () => {
    expect(canUnlink(true, 0)).toBe(true);
    expect(canUnlink(false, 1)).toBe(true);
    expect(canUnlink(false, 0)).toBe(false);
  });
});

describe('shownProviders', () => {
  it('offers both while nothing is connected (email and password accounts)', () => {
    expect(shownProviders([])).toEqual(['apple', 'google']);
  });

  it('shows only the connected one: Google never sees Apple and the other way round', () => {
    expect(shownProviders([{ provider: 'google' }])).toEqual(['google']);
    expect(shownProviders([{ provider: 'apple' }])).toEqual(['apple']);
  });

  it('shows both when an older account has both, so one can be disconnected', () => {
    expect(shownProviders([{ provider: 'google' }, { provider: 'apple' }])).toEqual([
      'apple',
      'google',
    ]);
  });
});

describe('SignInMethodsService.list', () => {
  it('returns the rows to show with the methods', async () => {
    const { service } = setup({
      passwordHash: null,
      identities: [{ id: IDENTITY_ID, provider: IdentityProvider.GOOGLE, email: 'a@gmail.com' }],
    });
    expect(await service.list('u1')).toMatchObject({ hasPassword: false, providers: ['google'] });
  });
});

describe('SignInMethodsService.link', () => {
  it('connects a verified Google account and tells the owner', async () => {
    const { service, prisma, emails } = setup();
    await service.linkGoogle('u1', 'code');
    const created = prisma.userIdentity.create.mock.calls as unknown as {
      data: Record<string, unknown>;
    }[][];
    expect(created[0]?.[0]?.data).toMatchObject({
      userId: 'u1',
      provider: IdentityProvider.GOOGLE,
      providerSubject: 'g-123',
      email: 'amara@gmail.com',
    });
    expect(emails.signInMethodAdded).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'u1' }),
      'google',
      expect.any(Date),
    );
  });

  it('changes nothing when the same account is connected again', async () => {
    const { service, prisma, emails } = setup({ existing: { userId: 'u1' } });
    await service.linkGoogle('u1', 'code');
    expect(prisma.userIdentity.create).not.toHaveBeenCalled();
    expect(emails.signInMethodAdded).not.toHaveBeenCalled();
  });

  it('refuses an account that logs in to someone else, and a second Google account', async () => {
    await expect(
      setup({ existing: { userId: 'u2' } }).service.linkGoogle('u1', 'code'),
    ).rejects.toMatchObject({ code: 'IDENTITY_IN_USE' });
    await expect(
      setup({ linkedProviders: [IdentityProvider.GOOGLE] }).service.linkGoogle('u1', 'code'),
    ).rejects.toMatchObject({ code: 'PROVIDER_ALREADY_LINKED' });
  });

  it('refuses Google while Apple is connected: one of the two', async () => {
    const { service, prisma } = setup({ linkedProviders: [IdentityProvider.APPLE] });
    await expect(service.linkGoogle('u1', 'code')).rejects.toMatchObject({
      code: 'OTHER_PROVIDER_LINKED',
    });
    expect(prisma.userIdentity.create).not.toHaveBeenCalled();
  });

  it('passes on what the provider said', async () => {
    await expect(
      setup({ verification: { ok: false, reason: 'INVALID_CODE' } }).service.linkGoogle('u1', 'x'),
    ).rejects.toMatchObject({ code: 'SSO_FAILED', meta: { reason: 'INVALID_CODE' } });
    await expect(
      setup({ verification: { ok: false, reason: 'UNREACHABLE' } }).service.linkGoogle('u1', 'x'),
    ).rejects.toMatchObject({ code: 'SSO_UNAVAILABLE' });
    await expect(setup().service.linkApple('u1', 'token')).rejects.toMatchObject({
      code: 'SSO_UNAVAILABLE',
    });
  });
});

describe('SignInMethodsService.unlink', () => {
  const google = { id: IDENTITY_ID, provider: IdentityProvider.GOOGLE, email: 'a@gmail.com' };

  it('disconnects while a password remains', async () => {
    const { service, prisma } = setup({ identities: [google] });
    await service.unlink('u1', IDENTITY_ID);
    expect(prisma.userIdentity.deleteMany).toHaveBeenCalledWith({
      where: { id: IDENTITY_ID, userId: 'u1' },
    });
  });

  it('keeps the only way to log in', async () => {
    const { service, prisma } = setup({ passwordHash: null, identities: [google] });
    await expect(service.unlink('u1', IDENTITY_ID)).rejects.toMatchObject({
      code: 'LAST_SIGN_IN_METHOD',
    });
    expect(prisma.userIdentity.deleteMany).not.toHaveBeenCalled();
  });

  it('only disconnects this account’s own identities', async () => {
    await expect(setup().service.unlink('u1', IDENTITY_ID)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(setup().service.unlink('u1', 'nope')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
