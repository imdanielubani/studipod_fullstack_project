import type { PrismaService } from '../../database/prisma.service';
import { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import {
  DEFAULT_MATCHING_SETTINGS,
  type MatchingSettings,
} from '../../modules/matching/matching.constants';
import type {
  CandidateAnswers,
  MatchingPoolService,
  PoolMember,
} from '../../modules/matching/matching-pool.service';
import type { DiscoverQueryDto } from './dto/partners.dto';
import type { PartnersContextService, RelationInfo } from './partners-context.service';
import { listable, PartnersDiscoverService } from './partners-discover.service';
import type { ViewContext } from './partner-views';

// The reported case: two people registered for the same exam, verified, onboarding finished
// with only the required steps (Where you are, Your exam), and they can't find each other in
// Find partners with nothing filtered.

const NOW = new Date('2026-12-14T12:00:00Z');
const EXAM = 'gb-final-frca';
const PRIMARY = 'gb-primary-frca';
const MRCP = 'gb-mrcp-part-1';
const AMARA = '0193a0b4-0000-7000-8000-00000000000a';
const KWAME = '0193a0b4-0000-7000-8000-00000000000b';
const CHIDI = '0193a0b4-0000-7000-8000-00000000000c';
const FEMI = '0193a0b4-0000-7000-8000-00000000000d';

const catalogue = new CatalogueSnapshot({
  exams: [
    {
      id: EXAM,
      name: 'Final FRCA',
      countryCode: 'GB',
      groupId: null,
      organisation: '',
      summary: '',
      about: '',
      covers: [],
      usualMonths: [],
      live: true,
      sortOrder: 0,
    },
    {
      id: PRIMARY,
      name: 'Primary FRCA',
      countryCode: 'GB',
      groupId: null,
      organisation: '',
      summary: '',
      about: '',
      covers: [],
      usualMonths: [],
      live: true,
      sortOrder: 1,
    },
    {
      id: MRCP,
      name: 'MRCP Part 1',
      countryCode: 'GB',
      groupId: null,
      organisation: '',
      summary: '',
      about: '',
      covers: [],
      usualMonths: [],
      live: true,
      sortOrder: 2,
    },
  ],
  professions: [
    {
      id: 'medical-doctor',
      name: 'Medical doctor',
      groupId: 'health',
      popular: true,
      live: true,
      sortOrder: 0,
    },
    { id: 'lawyer', name: 'Lawyer', groupId: 'law', popular: false, live: true, sortOrder: 1 },
  ],
  groups: [],
  levels: [],
  languages: [],
  regions: [],
  countries: [],
});

/** Only the two required steps: Where you are and Your exam. Everything else skipped. */
function requiredOnly(homeCountry: string, timezone: string): CandidateAnswers {
  return {
    location: { homeCountry, regionId: 'all', timezone },
    exam: { exams: [{ examId: EXAM, month: null }] },
  };
}

/** Someone who answered the optional steps too (subjects, weak areas, exam days, profession). */
function fullyAnswered(homeCountry: string, timezone: string): CandidateAnswers {
  return {
    location: { homeCountry, regionId: 'all', timezone },
    exam: { exams: [{ examId: EXAM, month: '2027-09' }] },
    subjects: { subjects: ['Physiology', 'Pharmacology'], weakAreas: ['Pharmacology'] },
    'exam-days': { days: [{ date: '2027-09-14', slot: 'evening' }] },
    profession: { professionId: 'lawyer', educationLevelId: null },
  };
}

function member(id: string, firstName: string, answers: CandidateAnswers): PoolMember {
  return {
    user: {
      id,
      firstName,
      lastName: 'Mensah',
      photoKey: null,
      lastActiveAt: null,
      showOnlineStatus: true,
      createdAt: NOW,
    },
    answers,
  };
}

interface Options {
  readonly settings?: Partial<MatchingSettings>;
  /** How the viewer stands with everyone, unless `relations` names the person. */
  readonly relation?: RelationInfo['relation'];
  readonly relations?: Record<string, RelationInfo['relation']>;
}

/** The service with everything but its own rules faked: the pool answers like the database. */
function setup(people: Record<string, PoolMember>, options: Options = {}) {
  const settings = { ...DEFAULT_MATCHING_SETTINGS, ...options.settings };
  const ctx: ViewContext = { catalogue, settings, now: NOW, photoUrl: () => null };
  const prisma = {
    matchingEvent: { count: jest.fn(() => Promise.resolve(1)), create: jest.fn() },
    user: {
      count: jest.fn(() => Promise.resolve(1)),
      findUnique: jest.fn(() => Promise.resolve({ whoCanMessage: 'EVERYONE' })),
    },
    studySessionParticipant: { groupBy: jest.fn(() => Promise.resolve([])) },
    conversation: { findUnique: jest.fn(() => Promise.resolve(null)) },
  };
  // Eligible: everyone else sharing an exam (the SQL in MatchingPoolService.eligible).
  const pool = {
    eligible: jest.fn((viewerId: string, examIds: readonly string[]) =>
      Promise.resolve(
        Object.values(people).filter(
          (p) =>
            p.user.id !== viewerId &&
            (p.answers.exam?.exams ?? []).some((e) => examIds.includes(e.examId)),
        ),
      ),
    ),
    members: jest.fn((ids: readonly string[]) =>
      Promise.resolve(ids.map((id) => people[id]).filter((p): p is PoolMember => !!p)),
    ),
    blockedEitherWay: jest.fn(() => Promise.resolve(false)),
  };
  const relation: RelationInfo = {
    relation: options.relation ?? 'none',
    requestId: null,
    connectedSince: null,
  };
  const relationFor = (id: string): RelationInfo => {
    const named = options.relations?.[id];
    return named ? { ...relation, relation: named } : relation;
  };
  const context = {
    view: jest.fn(() => Promise.resolve(ctx)),
    viewer: jest.fn((id: string) =>
      Promise.resolve({
        user: { id, emailVerifiedAt: NOW, showOnlineStatus: true, onboarding: null },
        answers: people[id]?.answers ?? {},
      }),
    ),
    expireStale: jest.fn(),
    relations: jest.fn((_viewer: string, ids: readonly string[]) =>
      Promise.resolve(new Map(ids.map((id) => [id, relationFor(id)]))),
    ),
    relationOf: (map: Map<string, RelationInfo>, id: string) => map.get(id) ?? relationFor(id),
  };
  const service = new PartnersDiscoverService(
    prisma as unknown as PrismaService,
    pool as unknown as MatchingPoolService,
    context as unknown as PartnersContextService,
  );
  return { service, pool };
}

const NOTHING_FILTERED: DiscoverQueryDto = {};

async function namesSeenBy(
  service: PartnersDiscoverService,
  viewerId: string,
  query = NOTHING_FILTERED,
) {
  const page = await service.discover(viewerId, query);
  return { total: page.total, names: page.items.map((item) => item.name) };
}

describe('PartnersDiscoverService: two people on the same exam', () => {
  it('lists each to the other when both answered only the required steps', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      [KWAME]: member(KWAME, 'Kwame', requiredOnly('AU', 'Australia/Sydney')),
    };
    const { service } = setup(people);

    expect(await namesSeenBy(service, AMARA)).toEqual({ total: 1, names: ['Kwame Mensah'] });
    expect(await namesSeenBy(service, KWAME)).toEqual({ total: 1, names: ['Amara Mensah'] });
  });

  it('lists a low match too: one answered every step, the other only the required ones', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', fullyAnswered('GB', 'Europe/London')),
      [KWAME]: member(KWAME, 'Kwame', requiredOnly('AU', 'Australia/Sydney')),
    };
    const { service } = setup(people);

    const seenByAmara = await service.discover(AMARA, NOTHING_FILTERED);
    // Below the default minimum (40): subjects and weak areas score 0 against someone without.
    expect(seenByAmara.items[0]?.match).toBeLessThan(DEFAULT_MATCHING_SETTINGS.minimumScore);
    expect(seenByAmara.items.map((item) => item.name)).toEqual(['Kwame Mensah']);
    expect(await namesSeenBy(service, KWAME)).toEqual({ total: 1, names: ['Amara Mensah'] });
  });

  it('lists them whatever the minimum score is set to in Matching › Configuration', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      [KWAME]: member(KWAME, 'Kwame', requiredOnly('AU', 'Australia/Sydney')),
    };
    const { service } = setup(people, { settings: { minimumScore: 59 } });

    expect((await namesSeenBy(service, AMARA)).names).toEqual(['Kwame Mensah']);
    expect((await namesSeenBy(service, KWAME)).names).toEqual(['Amara Mensah']);
  });

  it('asks the pool for every exam of the viewer when no exam is chosen', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      [KWAME]: member(KWAME, 'Kwame', requiredOnly('GB', 'Europe/London')),
    };
    const { service, pool } = setup(people);

    await service.discover(AMARA, NOTHING_FILTERED);

    expect(pool.eligible).toHaveBeenCalledWith(AMARA, [EXAM]);
  });

  it('recommends a low match too when nobody reaches the minimum (Home › Recommended partners)', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', fullyAnswered('GB', 'Europe/London')),
      [KWAME]: member(KWAME, 'Kwame', requiredOnly('AU', 'Australia/Sydney')),
    };
    const { service } = setup(people);

    // Kwame scores under the minimum for Amara, but is the best there is: Home isn't empty.
    expect(await namesSeenBy(service, AMARA, { recommended: true })).toEqual({
      total: 1,
      names: ['Kwame Mensah'],
    });
    expect((await namesSeenBy(service, KWAME, { recommended: true })).names).toEqual([
      'Amara Mensah',
    ]);
  });

  it('recommends people at or above the minimum first, then the best of the rest', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      // Kwame sorts first by id (same join date) but is the weaker match: far timezone.
      [KWAME]: member(KWAME, 'Kwame', requiredOnly('AU', 'Australia/Sydney')),
      [FEMI]: member(FEMI, 'Femi', requiredOnly('GB', 'Europe/London')),
    };
    const { service } = setup(people);
    const all = await service.discover(AMARA, { recommended: true, sort: 'newest' });
    const matchOf = (id: string) => all.items.find((item) => item.id === id)?.match ?? 0;
    const femi = matchOf(FEMI);
    const kwame = matchOf(KWAME);
    expect(femi).toBeGreaterThan(kwame);
    expect((await service.discover(AMARA, { sort: 'newest' })).items.map((i) => i.id)).toEqual([
      KWAME,
      FEMI,
    ]);
    // A minimum between the two: only Femi reaches it, so Femi comes first whatever the order.
    const { service: strict } = setup(people, {
      settings: { minimumScore: Math.ceil((femi + kwame) / 2) },
    });

    const page = await strict.discover(AMARA, { recommended: true, sort: 'newest', limit: 3 });

    expect(page.total).toBe(2);
    expect(page.items.map((item) => item.id)).toEqual([FEMI, KWAME]);
  });

  it('leaves people who sent the viewer a request out of recommendations only', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      [KWAME]: member(KWAME, 'Kwame', requiredOnly('GB', 'Europe/London')),
      [CHIDI]: member(CHIDI, 'Chidi', requiredOnly('GB', 'Europe/London')),
    };
    const { service } = setup(people, { relations: { [KWAME]: 'received', [CHIDI]: 'requested' } });

    const home = await service.discover(AMARA, { recommended: true });
    const discover = await service.discover(AMARA, NOTHING_FILTERED);

    expect(home.items.map((item) => [item.id, item.relation])).toEqual([[CHIDI, 'requested']]);
    expect(discover.items.map((item) => item.id).sort()).toEqual([KWAME, CHIDI].sort());
  });

  it('still leaves partners out of Discover (they are in My partners)', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      [KWAME]: member(KWAME, 'Kwame', requiredOnly('GB', 'Europe/London')),
    };
    const { service } = setup(people, { relation: 'connected' });

    expect(await namesSeenBy(service, AMARA)).toEqual({ total: 0, names: [] });
  });

  it('never lists a partner on another shared exam, under All my exams or on Home', async () => {
    const twoExams = (homeCountry: string): CandidateAnswers => ({
      location: { homeCountry, regionId: 'all', timezone: 'Europe/London' },
      exam: {
        exams: [
          { examId: EXAM, month: null },
          { examId: PRIMARY, month: null },
        ],
      },
    });
    const people = {
      [AMARA]: member(AMARA, 'Amara', twoExams('GB')),
      [KWAME]: member(KWAME, 'Kwame', twoExams('GB')),
      [CHIDI]: member(CHIDI, 'Chidi', twoExams('GB')),
    };
    // Amara and Kwame connected on Final FRCA; they share Primary FRCA too.
    const { service } = setup(people, { relations: { [KWAME]: 'connected' } });

    for (const query of [
      { examId: EXAM },
      { examId: PRIMARY },
      NOTHING_FILTERED,
      { recommended: true },
    ]) {
      expect((await namesSeenBy(service, AMARA, query)).names).toEqual(['Chidi Mensah']);
    }
  });

  it('shows a pending request as Requested on every shared exam', async () => {
    const twoExams: CandidateAnswers = {
      location: { homeCountry: 'GB', regionId: 'all', timezone: 'Europe/London' },
      exam: {
        exams: [
          { examId: EXAM, month: null },
          { examId: PRIMARY, month: null },
        ],
      },
    };
    const people = {
      [AMARA]: member(AMARA, 'Amara', twoExams),
      [KWAME]: member(KWAME, 'Kwame', twoExams),
    };
    const { service } = setup(people, { relations: { [KWAME]: 'requested' } });

    for (const examId of [EXAM, PRIMARY]) {
      const page = await service.discover(AMARA, { examId });
      expect(page.items.map((item) => item.relation)).toEqual(['requested']);
    }
  });

  it('shows a partner every exam they prepare for, marking the shared ones', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      [KWAME]: member(KWAME, 'Kwame', {
        ...requiredOnly('GB', 'Europe/London'),
        exam: {
          exams: [
            { examId: EXAM, month: '2027-09' },
            { examId: MRCP, month: '2027-03' },
          ],
        },
      }),
    };
    const { service } = setup(people, { relation: 'connected' });

    const profile = await service.profile(AMARA, KWAME);

    expect(profile.exams).toEqual([
      { id: EXAM, name: 'Final FRCA', date: 'Sep 2027', shared: true },
      { id: MRCP, name: 'MRCP Part 1', date: 'Mar 2027', shared: false },
    ]);
  });

  it('shows someone who isn’t a partner only the exams both share', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      [FEMI]: member(FEMI, 'Femi', {
        ...requiredOnly('GB', 'Europe/London'),
        exam: {
          exams: [
            { examId: MRCP, month: null },
            { examId: EXAM, month: null },
          ],
        },
      }),
    };
    const { service } = setup(people);

    const profile = await service.profile(AMARA, FEMI);

    expect(profile.exams).toEqual([{ id: EXAM, name: 'Final FRCA', date: null, shared: true }]);
  });

  it('opens the profile of a low match listed in Discover', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', fullyAnswered('GB', 'Europe/London')),
      [KWAME]: member(KWAME, 'Kwame', requiredOnly('AU', 'Australia/Sydney')),
    };
    const { service } = setup(people);

    const profile = await service.profile(AMARA, KWAME);

    expect(profile.name).toBe('Kwame Mensah');
    expect(profile.match).toBeLessThan(DEFAULT_MATCHING_SETTINGS.minimumScore);
  });
});

describe('listable', () => {
  it('never lists a partner', () => {
    expect(listable('connected', false)).toBe(false);
    expect(listable('connected', true)).toBe(false);
  });

  it('lists requests either way in Discover, only sent ones in recommendations', () => {
    expect(['none', 'requested', 'received'].map((r) => listable(r as never, false))).toEqual([
      true,
      true,
      true,
    ]);
    expect(['none', 'requested', 'received'].map((r) => listable(r as never, true))).toEqual([
      true,
      true,
      false,
    ]);
  });
});
