import type { PrismaService } from '../../database/prisma.service';
import { Plan, UserStatus, type User } from '../../database/prisma/generated/client';
import type { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import {
  AccountDetailsService,
  accountView,
  changedFields,
  homeCountryOf,
} from './account-details.service';

const NOW = new Date('2026-12-15T10:00:00Z');

function user(overrides: Partial<User> = {}): User {
  return {
    id: '019a7c1e-5b2d-7c40-9a1e-2f3b4c5d6e7f',
    email: 'amara.okafor@example.com',
    firstName: 'Amara',
    lastName: 'Okafor',
    passwordHash: 'hash',
    status: UserStatus.ACTIVE,
    emailVerifiedAt: NOW,
    verifyReminders: 0,
    verifyRemindedAt: null,
    termsAcceptedAt: NOW,
    passwordChangedAt: NOW,
    photoKey: null,
    onboardingCompletedAt: NOW,
    homeIntroSeenAt: null,
    lastActiveAt: null,
    showOnlineStatus: true,
    showReadReceipts: true,
    whoCanMessage: 'EVERYONE',
    lastSeenAt: null,
    plan: Plan.FREE,
    planUpdatedAt: null,
    restrictedAt: null,
    restrictionReason: null,
    restrictionDetails: null,
    mobileNumber: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

const record = (
  overrides: Partial<User> = {},
  answers: unknown = { location: { homeCountry: 'GB' } },
) => ({
  ...user(overrides),
  emailChange: null,
  onboarding: { answers },
});

function setup(current = record()) {
  const prisma = {
    user: {
      findUnique: jest.fn(() => Promise.resolve(current)),
      update: jest.fn((args: { data: Partial<User> }) =>
        Promise.resolve({ ...current, ...args.data }),
      ),
    },
  };
  const audit = { recordSafely: jest.fn(() => Promise.resolve()) };
  const service = new AccountDetailsService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditLogService,
  );
  return { service, prisma, audit };
}

describe('homeCountryOf', () => {
  it('reads the onboarding Location answer', () => {
    expect(homeCountryOf({ location: { homeCountry: 'NG' } })).toBe('NG');
  });

  it.each([[null], [{}], [{ location: {} }], [{ location: { homeCountry: 'gb!' } }]])(
    'is null without a valid country: %j',
    (answers) => {
      expect(homeCountryOf(answers)).toBeNull();
    },
  );
});

describe('changedFields', () => {
  it('lists only what really changes, in API names', () => {
    expect(
      changedFields(user(), { firstName: 'Amara', lastName: 'Eze', mobileNumber: '+447700900123' }),
    ).toEqual(['lastName', 'mobile']);
    expect(changedFields(user(), {})).toEqual([]);
  });
});

describe('accountView', () => {
  it('says whether there is a password and carries the session candidate', () => {
    const view = accountView(record({ passwordHash: null, mobileNumber: '+447700900123' }));
    expect(view).toMatchObject({
      hasPassword: false,
      mobile: '+447700900123',
      homeCountry: 'GB',
      pendingEmail: null,
      candidate: { firstName: 'Amara', emailVerified: true },
    });
  });
});

describe('AccountDetailsService.update', () => {
  it('stores a number typed without a country code in E.164 and audits without values', async () => {
    const { service, prisma, audit } = setup();
    const view = await service.update('u1', { mobile: '07700 900123', firstName: ' Ama ' });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { firstName: 'Ama', mobileNumber: '+447700900123' } }),
    );
    expect(view.mobile).toBe('+447700900123');
    expect(audit.recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({ metadata: { userId: 'u1', fields: ['firstName', 'mobile'] } }),
    );
    expect(JSON.stringify(audit.recordSafely.mock.calls)).not.toContain('7700');
  });

  it('removes the number when it is empty', async () => {
    const { service, prisma } = setup(record({ mobileNumber: '+447700900123' }));
    await service.update('u1', { mobile: '' });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { mobileNumber: null } }),
    );
  });

  it('refuses a number it can’t read', async () => {
    const { service, prisma } = setup(record({}, {}));
    await expect(service.update('u1', { mobile: '07700 900123' })).rejects.toMatchObject({
      code: 'MOBILE_INVALID',
    });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('writes nothing when nothing changed', async () => {
    const { service, prisma, audit } = setup();
    await service.update('u1', { firstName: 'Amara' });
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(audit.recordSafely).not.toHaveBeenCalled();
  });
});
