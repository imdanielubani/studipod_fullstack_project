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
      groupId: 'anaesthetics',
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
      groupId: 'anaesthetics',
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
  groups: [{ id: 'anaesthetics', name: 'Anaesthetics', sortOrder: 0 }],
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
      lastSeenAt: null,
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
  /** People whose app is connected now (Messages' presence). */
  readonly connected?: readonly string[];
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
  // Eligible: everyone else sharing an exam, or a related one when they chose Everyone on
  // StudiPod (the SQL in MatchingPoolService.eligible).
  const pool = {
    eligible: jest.fn(
      (
        viewerId: string,
        examIds: readonly string[],
        { relatedExamIds = [] }: { relatedExamIds?: readonly string[] } = {},
      ) =>
        Promise.resolve(
          Object.values(people).filter((p) => {
            const ids = (p.answers.exam?.exams ?? []).map((e) => e.examId);
            const related =
              p.answers.visibility?.visibility === 'everyone' &&
              ids.some((id) => relatedExamIds.includes(id));
            return p.user.id !== viewerId && (ids.some((id) => examIds.includes(id)) || related);
          }),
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
    connectedNow: jest.fn((viewerShows: boolean) =>
      Promise.resolve(new Set<string>(viewerShows ? (options.connected ?? []) : [])),
    ),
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

    // Ranked on all of the viewer's exams (primary first), partners and requesters left out.
    expect(pool.eligible).toHaveBeenCalledWith(AMARA, [EXAM], {
      relatedExamIds: [PRIMARY],
      rankExamIds: [EXAM],
      excludeTied: true,
    });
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
    // Joined the same day: Newest members breaks the tie by exams, then the score.
    expect((await service.discover(AMARA, { sort: 'newest' })).items.map((i) => i.id)).toEqual([
      FEMI,
      KWAME,
    ]);
    // A minimum between the two: only Femi reaches it, so Femi comes first whatever the order.
    const { service: strict } = setup(people, {
      settings: { minimumScore: Math.ceil((femi + kwame) / 2) },
    });

    const page = await strict.discover(AMARA, { recommended: true, sort: 'newest', limit: 3 });

    expect(page.total).toBe(2);
    expect(page.items.map((item) => item.id)).toEqual([FEMI, KWAME]);
  });

  it('leaves people who sent the viewer a request out of Discover and recommendations', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      [KWAME]: member(KWAME, 'Kwame', requiredOnly('GB', 'Europe/London')),
      [CHIDI]: member(CHIDI, 'Chidi', requiredOnly('GB', 'Europe/London')),
    };
    const { service } = setup(people, { relations: { [KWAME]: 'received', [CHIDI]: 'requested' } });

    const home = await service.discover(AMARA, { recommended: true });
    const discover = await service.discover(AMARA, NOTHING_FILTERED);

    expect(home.items.map((item) => [item.id, item.relation])).toEqual([[CHIDI, 'requested']]);
    expect(discover.items.map((item) => item.id)).toEqual([CHIDI]);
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
      { id: EXAM, name: 'Final FRCA', date: 'Sep 2027', shared: true, related: false },
      { id: MRCP, name: 'MRCP Part 1', date: 'Mar 2027', shared: false, related: false },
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

    expect(profile.exams).toEqual([
      { id: EXAM, name: 'Final FRCA', date: null, shared: true, related: false },
    ]);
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

const EVERYONE = {
  visibility: 'everyone',
  showProfession: true,
  showEducationLevel: true,
  showExamDate: true,
} as const;

/** On Primary FRCA only: the same category (Anaesthetics) as Final FRCA. */
function onPrimary(visibility?: CandidateAnswers['visibility']): CandidateAnswers {
  return {
    location: { homeCountry: 'GB', regionId: 'all', timezone: 'Europe/London' },
    exam: { exams: [{ examId: PRIMARY, month: null }] },
    ...(visibility ? { visibility } : {}),
  };
}

describe('PartnersDiscoverService: exams in the same category', () => {
  it('lists someone on a related exam after people on the same exam, saying why', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      // Far timezone: no better a score than the related exam, but on the same exam.
      [KWAME]: member(KWAME, 'Kwame', requiredOnly('AU', 'Australia/Sydney')),
      [CHIDI]: member(CHIDI, 'Chidi', onPrimary(EVERYONE)),
    };
    const { service } = setup(people);

    for (const query of [NOTHING_FILTERED, { examId: EXAM }]) {
      const page = await service.discover(AMARA, query);
      expect(
        page.items.map((item) => [item.id, item.matchKind, item.examId, item.theirExamName]),
      ).toEqual([
        [KWAME, 'exact', EXAM, 'Final FRCA'],
        [CHIDI, 'category', EXAM, 'Primary FRCA'],
      ]);
      const chidi = page.items[1];
      expect(chidi?.categoryName).toBe('Anaesthetics');
      expect(chidi?.reasons[0]).toEqual({
        kind: 'check',
        text: 'Preparing for a related exam: Primary FRCA (Anaesthetics)',
      });
      expect(page.items[0]?.reasons[0]).toEqual({
        kind: 'check',
        text: 'Also preparing for Final FRCA',
      });
    }
  });

  it('never lists someone on a related exam who keeps to their own exam', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      [CHIDI]: member(CHIDI, 'Chidi', onPrimary()),
      [FEMI]: member(FEMI, 'Femi', onPrimary({ ...EVERYONE, visibility: 'same-exam' })),
    };
    const { service } = setup(people);

    expect(await namesSeenBy(service, AMARA)).toEqual({ total: 0, names: [] });
    await expect(service.profile(AMARA, CHIDI)).rejects.toThrow();
  });

  it('lists someone once, on the shared exam, when they also have a related one', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      [KWAME]: member(KWAME, 'Kwame', {
        ...requiredOnly('GB', 'Europe/London'),
        exam: {
          exams: [
            { examId: PRIMARY, month: null },
            { examId: EXAM, month: null },
          ],
        },
        visibility: EVERYONE,
      }),
    };
    const { service } = setup(people);

    const page = await service.discover(AMARA, NOTHING_FILTERED);

    expect(page.items.map((item) => [item.id, item.matchKind, item.theirExamId])).toEqual([
      [KWAME, 'exact', EXAM],
    ]);
    const profile = await service.profile(AMARA, KWAME);
    expect(profile.exam.id).toBe(EXAM);
    expect(profile.exams.map((exam) => [exam.id, exam.shared, exam.related])).toEqual([
      [PRIMARY, false, true],
      [EXAM, true, false],
    ]);
  });

  it('recommends same exam people before related ones on each side of the minimum', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      [KWAME]: member(KWAME, 'Kwame', requiredOnly('AU', 'Australia/Sydney')),
      [CHIDI]: member(CHIDI, 'Chidi', onPrimary(EVERYONE)),
    };
    // Nobody reaches 99: everyone is below the minimum, exact still first.
    const { service } = setup(people, { settings: { minimumScore: 99 } });

    const page = await service.discover(AMARA, { recommended: true });

    expect(page.items.map((item) => item.id)).toEqual([KWAME, CHIDI]);
  });

  it('reaches someone on a related exam for a request naming the sender’s exam', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      [CHIDI]: member(CHIDI, 'Chidi', onPrimary(EVERYONE)),
      [FEMI]: member(FEMI, 'Femi', onPrimary()),
    };
    const { service } = setup(people);
    const ctx: ViewContext = {
      catalogue,
      settings: DEFAULT_MATCHING_SETTINGS,
      now: NOW,
      photoUrl: () => null,
    };
    const mine = people[AMARA].answers;

    const found = await service.reachable(AMARA, mine, CHIDI, ctx, EXAM);

    expect(found.result).toMatchObject({ examId: EXAM, theirExamId: PRIMARY, kind: 'category' });
    await expect(service.reachable(AMARA, mine, FEMI, ctx, EXAM)).rejects.toThrow();
  });
});

/** Required steps only, on these exams (the first is the primary one). */
function onExams(...examIds: string[]): CandidateAnswers {
  return {
    ...requiredOnly('GB', 'Europe/London'),
    exam: { exams: examIds.map((examId) => ({ examId, month: null })) },
  };
}

describe('PartnersDiscoverService: several exams', () => {
  it('lists people sharing only the primary exam with a viewer who has several (the reported case)', async () => {
    const people = {
      // Final FRCA from onboarding, the others added in My exams.
      [AMARA]: member(AMARA, 'Amara', onExams(EXAM, PRIMARY, MRCP)),
      [KWAME]: member(KWAME, 'Kwame', onExams(EXAM)),
      [CHIDI]: member(CHIDI, 'Chidi', onExams(MRCP)),
      [FEMI]: member(FEMI, 'Femi', onExams(MRCP, PRIMARY, EXAM)),
    };
    const { service } = setup(people);

    for (const query of [NOTHING_FILTERED, { recommended: true }]) {
      const page = await service.discover(AMARA, query);
      expect(page.items.map((item) => [item.id, item.sharedCount, item.examId])).toEqual([
        [FEMI, 3, EXAM],
        [KWAME, 1, EXAM],
        [CHIDI, 1, MRCP],
      ]);
    }
    const page = await service.discover(AMARA, NOTHING_FILTERED);
    expect(page.items[0]?.sharedExams).toEqual([
      { id: EXAM, name: 'Final FRCA', primary: true },
      { id: PRIMARY, name: 'Primary FRCA', primary: false },
      { id: MRCP, name: 'MRCP Part 1', primary: false },
    ]);
    expect(page.items[0]?.reasons[0]?.text).toBe(
      'Also preparing for Final FRCA, Primary FRCA and 1 more',
    );
    // Someone with three exams sees the viewer too, sharing their first.
    expect((await namesSeenBy(service, FEMI)).names).toContain('Amara Mensah');
    // Filtering by one exam lists everyone with it.
    expect((await namesSeenBy(service, AMARA, { examId: MRCP })).names).toEqual([
      'Femi Mensah',
      'Chidi Mensah',
    ]);
  });
});

describe('PartnersDiscoverService: online and last seen', () => {
  const lastSeen = new Date(NOW.getTime() - 2 * 3_600_000);
  const withUser = (base: PoolMember, user: Partial<PoolMember['user']>): PoolMember => ({
    ...base,
    user: { ...base.user, ...user },
  });

  it('shows online, last seen or offline as Messages does, and nothing when hidden', async () => {
    const people = {
      [AMARA]: member(AMARA, 'Amara', requiredOnly('GB', 'Europe/London')),
      [KWAME]: member(KWAME, 'Kwame', requiredOnly('GB', 'Europe/London')),
      [CHIDI]: withUser(member(CHIDI, 'Chidi', requiredOnly('GB', 'Europe/London')), {
        lastSeenAt: lastSeen,
      }),
      [FEMI]: withUser(member(FEMI, 'Femi', requiredOnly('GB', 'Europe/London')), {
        lastSeenAt: lastSeen,
        showOnlineStatus: false,
      }),
    };
    const { service } = setup(people, { connected: [KWAME] });

    const page = await service.discover(AMARA, NOTHING_FILTERED);
    const presence = Object.fromEntries(
      page.items.map((item) => [item.id, [item.isOnline, item.lastSeenAt, item.presenceVisible]]),
    );
    expect(presence).toEqual({
      [KWAME]: [true, null, true],
      [CHIDI]: [false, lastSeen.toISOString(), true],
      [FEMI]: [false, null, false],
    });
    const profile = await service.profile(AMARA, CHIDI);
    expect([profile.isOnline, profile.lastSeenAt, profile.presenceVisible]).toEqual([
      false,
      lastSeen.toISOString(),
      true,
    ]);
  });
});

describe('listable', () => {
  it('never lists a partner', () => {
    expect(listable('connected')).toBe(false);
  });

  it('lists people with no request or one the viewer sent, never one who sent the viewer a request', () => {
    expect(['none', 'requested', 'received'].map((r) => listable(r as never))).toEqual([
      true,
      true,
      false,
    ]);
  });
});
