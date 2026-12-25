import type { PrismaService } from '../../database/prisma.service';
import type { UserPreferences } from '../../database/prisma/generated/client';
import {
  AccountPreferencesService,
  preferencesData,
  preferencesView,
} from './account-preferences.service';

const USER_ID = '019a7c1e-5b2d-7c40-9a1e-2f3b4c5d6e7f';
const NOW = new Date('2026-12-19T10:00:00Z');

function row(overrides: Partial<UserPreferences> = {}): UserPreferences {
  return {
    userId: USER_ID,
    language: 'en-GB',
    timeFormat: '24h',
    dateFormat: 'numeric',
    weekStart: 'sunday',
    secondTimeZone: null,
    cookiePreferences: null,
    cookieAnalytics: null,
    consentUpdatedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function setup(saved: UserPreferences | null = null) {
  const prisma = {
    $transaction: jest.fn((operations: Promise<unknown>[]) => Promise.all(operations)),
    userConsentRecord: {
      create: jest.fn((args: { data: object }) => Promise.resolve({ id: 'r1', ...args.data })),
    },
    userPreferences: {
      findUnique: jest.fn(() => Promise.resolve(saved)),
      upsert: jest.fn(
        (args: { create: Partial<UserPreferences>; update: Partial<UserPreferences> }) =>
          Promise.resolve(row({ ...(saved ?? {}), ...args.update })),
      ),
    },
  };
  const service = new AccountPreferencesService(prisma as unknown as PrismaService);
  return { prisma, service };
}

describe('preferencesView', () => {
  it('gives the defaults while nothing is saved', () => {
    expect(preferencesView(null)).toEqual({
      language: 'en-GB',
      timeFormat: '12h',
      dateFormat: 'weekday',
      weekStart: 'monday',
      secondTimeZone: null,
      updatedAt: null,
      cookies: null,
      consentUpdatedAt: null,
    });
  });

  it('gives the saved choices with when they were saved', () => {
    expect(preferencesView(row())).toEqual({
      language: 'en-GB',
      timeFormat: '24h',
      dateFormat: 'numeric',
      weekStart: 'sunday',
      secondTimeZone: null,
      updatedAt: NOW.toISOString(),
      cookies: null,
      consentUpdatedAt: null,
    });
  });

  it('gives the cookie choices once both are saved', () => {
    const view = preferencesView(
      row({ cookiePreferences: false, cookieAnalytics: true, consentUpdatedAt: NOW }),
    );
    expect(view.cookies).toEqual({ preferences: false, analytics: true });
    expect(view.consentUpdatedAt).toBe(NOW.toISOString());
  });

  it('reads a value that is no longer offered as its default', () => {
    const view = preferencesView(row({ timeFormat: 'xx', weekStart: 'friday', language: 'fr' }));
    expect(view).toMatchObject({ timeFormat: '12h', weekStart: 'monday', language: 'en-GB' });
  });

  it('gives the saved second timezone, and none for a zone no longer known', () => {
    expect(preferencesView(row({ secondTimeZone: 'America/New_York' })).secondTimeZone).toBe(
      'America/New_York',
    );
    expect(preferencesView(row({ secondTimeZone: 'Mars/Olympus_Mons' })).secondTimeZone).toBeNull();
  });
});

describe('preferencesData', () => {
  it('keeps only the fields that are set', () => {
    expect(preferencesData({ timeFormat: '24h', weekStart: undefined })).toEqual({
      timeFormat: '24h',
    });
  });

  it('saves the second timezone as sent, and null to clear it', () => {
    expect(preferencesData({ secondTimeZone: 'Asia/Kolkata' })).toEqual({
      secondTimeZone: 'Asia/Kolkata',
    });
    expect(preferencesData({ secondTimeZone: null })).toEqual({ secondTimeZone: null });
  });
});

describe('AccountPreferencesService', () => {
  it('reads the saved row', async () => {
    const { service, prisma } = setup(row());
    await expect(service.current(USER_ID)).resolves.toMatchObject({ timeFormat: '24h' });
    expect(prisma.userPreferences.findUnique).toHaveBeenCalledWith({ where: { userId: USER_ID } });
  });

  it('makes the row on the first save, with only what changed', async () => {
    const { service, prisma } = setup(null);
    const view = await service.update(USER_ID, { weekStart: 'saturday' });
    expect(prisma.userPreferences.upsert).toHaveBeenCalledWith({
      where: { userId: USER_ID },
      create: { userId: USER_ID, weekStart: 'saturday' },
      update: { weekStart: 'saturday' },
    });
    expect(view.weekStart).toBe('saturday');
  });

  it('changes nothing for an empty change', async () => {
    const { service, prisma } = setup(row());
    await expect(service.update(USER_ID, {})).resolves.toMatchObject({ dateFormat: 'numeric' });
    expect(prisma.userPreferences.upsert).not.toHaveBeenCalled();
  });

  it('saves the cookie choices and records them with where they were made', async () => {
    const { service, prisma } = setup(null);
    const view = await service.saveConsent(USER_ID, {
      preferences: true,
      analytics: false,
      source: 'banner',
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const [record] = prisma.userConsentRecord.create.mock.calls[0] ?? [];
    expect(record?.data).toMatchObject({
      userId: USER_ID,
      preferences: true,
      analytics: false,
      source: 'BANNER',
    });
    expect(view.cookies).toEqual({ preferences: true, analytics: false });
  });
});
