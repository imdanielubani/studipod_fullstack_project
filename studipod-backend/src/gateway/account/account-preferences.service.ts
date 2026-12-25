import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ConsentSource, type UserPreferences } from '../../database/prisma/generated/client';
import {
  type ConsentSourceName,
  DATE_FORMATS,
  DEFAULT_PREFERENCES,
  LANGUAGES,
  knownTimeZone,
  TIME_FORMATS,
  WEEK_STARTS,
  type DateFormat,
  type Language,
  type TimeFormat,
  type WeekStart,
} from './account-preferences.constants';

/** Settings › Language & region as the webapp reads it. */
export interface AccountPreferencesView {
  readonly language: Language;
  readonly timeFormat: TimeFormat;
  readonly dateFormat: DateFormat;
  readonly weekStart: WeekStart;
  /** Calendar's second timezone (IANA, "America/New_York"); null for none. */
  readonly secondTimeZone: string | null;
  /** When a choice was last saved; null while the account uses the defaults. */
  readonly updatedAt: string | null;
  /** Cookie choices; null until the candidate makes one. Strictly necessary are always on. */
  readonly cookies: CookieChoices | null;
  /** When the cookie choices were last saved. */
  readonly consentUpdatedAt: string | null;
}

export interface CookieChoices {
  readonly preferences: boolean;
  readonly analytics: boolean;
}

export interface ConsentChange extends CookieChoices {
  readonly source: ConsentSourceName;
}

const SOURCE: Record<ConsentSourceName, ConsentSource> = {
  banner: ConsentSource.BANNER,
  settings: ConsentSource.SETTINGS,
  'sign-in': ConsentSource.SIGN_IN,
};

/** Only what changes; anything left out keeps its saved (or default) value. */
export interface AccountPreferencesChange {
  readonly language?: Language;
  readonly timeFormat?: TimeFormat;
  readonly dateFormat?: DateFormat;
  readonly weekStart?: WeekStart;
  /** An IANA timezone, or null to show no second timezone. */
  readonly secondTimeZone?: string | null;
}

const pick = <T extends string>(allowed: readonly T[], value: string, fallback: T): T =>
  (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

/** The saved row, or the defaults without one. A value no longer offered reads as its default. */
export function preferencesView(row: UserPreferences | null): AccountPreferencesView {
  if (!row)
    return {
      ...DEFAULT_PREFERENCES,
      secondTimeZone: null,
      updatedAt: null,
      cookies: null,
      consentUpdatedAt: null,
    };
  const hasCookies = row.cookiePreferences !== null && row.cookieAnalytics !== null;
  return {
    language: pick(LANGUAGES, row.language, DEFAULT_PREFERENCES.language),
    timeFormat: pick(TIME_FORMATS, row.timeFormat, DEFAULT_PREFERENCES.timeFormat),
    dateFormat: pick(DATE_FORMATS, row.dateFormat, DEFAULT_PREFERENCES.dateFormat),
    weekStart: pick(WEEK_STARTS, row.weekStart, DEFAULT_PREFERENCES.weekStart),
    // A zone the runtime no longer knows reads as none.
    secondTimeZone: row.secondTimeZone === null ? null : knownTimeZone(row.secondTimeZone),
    updatedAt: row.updatedAt.toISOString(),
    cookies: hasCookies
      ? { preferences: row.cookiePreferences === true, analytics: row.cookieAnalytics === true }
      : null,
    consentUpdatedAt: row.consentUpdatedAt?.toISOString() ?? null,
  };
}

/** The fields of `change` that are set, ready for the database. */
export function preferencesData(change: AccountPreferencesChange): AccountPreferencesChange {
  const data: { -readonly [K in keyof AccountPreferencesChange]: AccountPreferencesChange[K] } = {};
  if (change.language !== undefined) data.language = change.language;
  if (change.timeFormat !== undefined) data.timeFormat = change.timeFormat;
  if (change.dateFormat !== undefined) data.dateFormat = change.dateFormat;
  if (change.weekStart !== undefined) data.weekStart = change.weekStart;
  if (change.secondTimeZone !== undefined) {
    data.secondTimeZone =
      change.secondTimeZone === null ? null : knownTimeZone(change.secondTimeZone);
  }
  return data;
}

/**
 * Settings › Language & region, kept with the account so every device and browser shows
 * dates, times and weeks the same way. One row per account, made on the first save.
 */
@Injectable()
export class AccountPreferencesService {
  constructor(private readonly prisma: PrismaService) {}

  async current(userId: string): Promise<AccountPreferencesView> {
    return preferencesView(await this.prisma.userPreferences.findUnique({ where: { userId } }));
  }

  async update(userId: string, change: AccountPreferencesChange): Promise<AccountPreferencesView> {
    const data = preferencesData(change);
    if (Object.keys(data).length === 0) return this.current(userId);
    const row = await this.prisma.userPreferences.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    return preferencesView(row);
  }

  /**
   * Saves the cookie choices and adds them to the consent history in one transaction, so the
   * history always holds what the account shows. Every save is recorded, even an unchanged one:
   * each is a choice the candidate made.
   */
  async saveConsent(userId: string, change: ConsentChange): Promise<AccountPreferencesView> {
    const now = new Date();
    const data = {
      cookiePreferences: change.preferences,
      cookieAnalytics: change.analytics,
      consentUpdatedAt: now,
    };
    const [row] = await this.prisma.$transaction([
      this.prisma.userPreferences.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
      }),
      this.prisma.userConsentRecord.create({
        data: {
          userId,
          preferences: change.preferences,
          analytics: change.analytics,
          source: SOURCE[change.source],
          createdAt: now,
        },
      }),
    ]);
    return preferencesView(row);
  }
}
