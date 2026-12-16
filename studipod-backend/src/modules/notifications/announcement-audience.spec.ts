import {
  EVERYONE,
  audienceJson,
  audienceWhere,
  isEveryone,
  normaliseAudience,
} from './announcement-audience';

describe('announcement audience', () => {
  it('reads what was stored or sent, and treats anything else as everyone', () => {
    expect(normaliseAudience({})).toEqual(EVERYONE);
    expect(normaliseAudience(null)).toEqual(EVERYONE);
    expect(normaliseAudience(['GB'])).toEqual(EVERYONE);
    expect(
      normaliseAudience({
        countries: ['gb', 'GB', ' ie', 3],
        exams: ['e1', 'e1', ''],
        verifiedOnly: true,
      }),
    ).toEqual({ countries: ['GB', 'IE'], exams: ['e1'], verifiedOnly: true });
    expect(normaliseAudience({ verifiedOnly: 'yes' }).verifiedOnly).toBe(false);
  });

  it('knows when it is every active candidate', () => {
    expect(isEveryone(EVERYONE)).toBe(true);
    expect(isEveryone({ ...EVERYONE, verifiedOnly: true })).toBe(false);
    expect(isEveryone({ ...EVERYONE, exams: ['e1'] })).toBe(false);
    expect(audienceJson({ countries: ['GB'], exams: [], verifiedOnly: false })).toEqual({
      countries: ['GB'],
      exams: [],
      verifiedOnly: false,
    });
  });

  it('matches every active candidate when nothing is chosen', () => {
    expect(audienceWhere(EVERYONE)).toEqual({ status: 'ACTIVE' });
  });

  it('matches any of the countries and any of the exams, and both together', () => {
    const joinedBy = new Date('2026-12-16T10:00:00.000Z');
    expect(
      audienceWhere({ countries: ['GB', 'IE'], exams: ['frca'], verifiedOnly: true }, joinedBy),
    ).toEqual({
      status: 'ACTIVE',
      emailVerifiedAt: { not: null },
      createdAt: { lte: joinedBy },
      AND: [
        {
          onboarding: {
            is: {
              OR: [
                { answers: { path: ['location', 'homeCountry'], equals: 'GB' } },
                { answers: { path: ['location', 'homeCountry'], equals: 'IE' } },
              ],
            },
          },
        },
        {
          onboarding: {
            is: {
              OR: [{ answers: { path: ['exam', 'exams'], array_contains: [{ examId: 'frca' }] } }],
            },
          },
        },
      ],
    });
  });

  it('filters by exam alone', () => {
    const where = audienceWhere({ countries: [], exams: ['e1', 'e2'], verifiedOnly: false });
    expect(where.AND).toHaveLength(1);
    expect(where.emailVerifiedAt).toBeUndefined();
  });
});
