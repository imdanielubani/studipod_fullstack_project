import type { Prisma } from '../../database/prisma/generated/client';

// Who an administrator's announcement goes to. Stored on the announcement row as JSON; the
// admin count, the confirmation and the worker all use the same filter.

export interface AnnouncementAudience {
  /** Home countries (ISO codes, from onboarding). Empty: any country. */
  readonly countries: readonly string[];
  /** Exam ids, matched against the exams in onboarding. Empty: any exam (or none). */
  readonly exams: readonly string[];
  /** Only candidates who verified their email address. */
  readonly verifiedOnly: boolean;
}

export const EVERYONE: AnnouncementAudience = { countries: [], exams: [], verifiedOnly: false };

const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? [...new Set(value.filter((item): item is string => typeof item === 'string' && item !== ''))]
    : [];

/** The audience as given (or as stored): trimmed, without repeats, country codes upper case. */
export function normaliseAudience(value: unknown): AnnouncementAudience {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return EVERYONE;
  const raw = value as Record<string, unknown>;
  return {
    countries: [...new Set(strings(raw.countries).map((code) => code.trim().toUpperCase()))],
    exams: [...new Set(strings(raw.exams).map((id) => id.trim()))],
    verifiedOnly: raw.verifiedOnly === true,
  };
}

export const isEveryone = (audience: AnnouncementAudience): boolean =>
  audience.countries.length === 0 && audience.exams.length === 0 && !audience.verifiedOnly;

/** The JSON stored on the row. */
export const audienceJson = (audience: AnnouncementAudience): Prisma.InputJsonObject => ({
  countries: [...audience.countries],
  exams: [...audience.exams],
  verifiedOnly: audience.verifiedOnly,
});

/**
 * Active candidates in the audience. Countries are alternatives (any of them), and so are
 * exams; a country and an exam must both match. `joinedBy` leaves out people who signed up
 * after sending started.
 */
export function audienceWhere(
  audience: AnnouncementAudience,
  joinedBy?: Date,
): Prisma.UserWhereInput {
  const and: Prisma.UserWhereInput[] = [];
  if (audience.countries.length > 0) {
    and.push({
      onboarding: {
        is: {
          OR: audience.countries.map((code) => ({
            answers: { path: ['location', 'homeCountry'], equals: code },
          })),
        },
      },
    });
  }
  if (audience.exams.length > 0) {
    and.push({
      onboarding: {
        is: {
          OR: audience.exams.map((examId) => ({
            answers: { path: ['exam', 'exams'], array_contains: [{ examId }] },
          })),
        },
      },
    });
  }
  return {
    status: 'ACTIVE',
    ...(audience.verifiedOnly ? { emailVerifiedAt: { not: null } } : {}),
    ...(joinedBy ? { createdAt: { lte: joinedBy } } : {}),
    ...(and.length > 0 ? { AND: and } : {}),
  };
}
