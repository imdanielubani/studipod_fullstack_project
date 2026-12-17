import type { PrismaService } from '../../database/prisma.service';
import { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { DEFAULT_MATCHING_SETTINGS } from '../../modules/matching/matching.constants';
import type {
  CandidateAnswers,
  MatchingPoolService,
  PoolMember,
} from '../../modules/matching/matching-pool.service';
import type { NotificationEvents } from '../../modules/notifications/notification-events.service';
import { ApiException } from '../../common/exceptions/api.exception';
import { PARTNERS_ERROR_CODES } from './partners.constants';
import type { PartnersContextService, RelationInfo } from './partners-context.service';
import type { PartnersDiscoverService } from './partners-discover.service';
import { PartnerRequestsService } from './partner-requests.service';
import type { Relation, ViewContext } from './partner-views';

// One connection per pair of people: whichever exam a request names, a partner or a pending
// request between the two (either way, on any exam) refuses a new one.

const NOW = new Date('2026-12-16T12:00:00Z');
const AMARA = '0193a0b4-0000-7000-8000-00000000000a';
const KWAME = '0193a0b4-0000-7000-8000-00000000000b';
const FINAL = 'gb-final-frca';
const PRIMARY = 'gb-primary-frca';

const catalogue = new CatalogueSnapshot({
  exams: [],
  professions: [],
  groups: [],
  levels: [],
  languages: [],
  regions: [],
  countries: [],
});
const ctx: ViewContext = {
  catalogue,
  settings: DEFAULT_MATCHING_SETTINGS,
  now: NOW,
  photoUrl: () => null,
};

const bothExams: CandidateAnswers = {
  location: { homeCountry: 'GB', regionId: 'all', timezone: 'Europe/London' },
  exam: {
    exams: [
      { examId: FINAL, month: null },
      { examId: PRIMARY, month: null },
    ],
  },
};

const kwame: PoolMember = {
  user: {
    id: KWAME,
    firstName: 'Kwame',
    lastName: 'Mensah',
    photoKey: null,
    lastActiveAt: null,
    lastSeenAt: null,
    showOnlineStatus: true,
    createdAt: NOW,
  },
  answers: bothExams,
};

function setup(relation: Relation) {
  const info: RelationInfo = { relation, requestId: null, connectedSince: null };
  const prisma = {
    connectionRequest: {
      findFirst: jest.fn(() => Promise.resolve(null)),
      create: jest.fn((args: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'request-1', createdAt: NOW, ...args.data }),
      ),
    },
    matchingEvent: { create: jest.fn() },
  };
  const context = {
    view: jest.fn(() => Promise.resolve(ctx)),
    viewer: jest.fn(() =>
      Promise.resolve({
        user: { id: AMARA, emailVerifiedAt: NOW, showOnlineStatus: true },
        answers: bothExams,
      }),
    ),
    expireStale: jest.fn(),
    allowance: jest.fn(() => Promise.resolve({ limit: 5, used: 0, resetsAt: NOW.toISOString() })),
    presences: jest.fn(() => Promise.resolve(new Map())),
  };
  const discover = {
    reachable: jest.fn(() =>
      Promise.resolve({
        member: kwame,
        result: { examId: PRIMARY, percent: 55, factors: [] },
        relation: info,
      }),
    ),
  };
  const events = { partnerRequestChanged: jest.fn() };
  const service = new PartnerRequestsService(
    prisma as unknown as PrismaService,
    {} as MatchingPoolService,
    context as unknown as PartnersContextService,
    discover as unknown as PartnersDiscoverService,
    events as unknown as NotificationEvents,
  );
  return { service, prisma };
}

async function codeOf(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    if (!(error instanceof ApiException)) throw error;
    return error.code;
  }
}

describe('PartnerRequestsService.send: one connection per pair', () => {
  it('refuses a request to a partner on another shared exam', async () => {
    const { service, prisma } = setup('connected');

    const code = await codeOf(service.send(AMARA, { recipientId: KWAME, examId: PRIMARY }));

    expect(code).toBe(PARTNERS_ERROR_CODES.alreadyConnected);
    expect(prisma.connectionRequest.create).not.toHaveBeenCalled();
  });

  it.each<Relation>(['requested', 'received'])(
    'refuses a second request while one waits (%s) on another exam',
    async (relation) => {
      const { service, prisma } = setup(relation);

      const code = await codeOf(service.send(AMARA, { recipientId: KWAME, examId: PRIMARY }));

      expect(code).toBe(PARTNERS_ERROR_CODES.alreadyRequested);
      expect(prisma.connectionRequest.create).not.toHaveBeenCalled();
    },
  );

  it('sends when nothing ties them yet', async () => {
    const { service, prisma } = setup('none');

    const sent = await service.send(AMARA, { recipientId: KWAME, examId: PRIMARY });

    expect(sent.candidate.name).toBe('Kwame Mensah');
    expect(prisma.connectionRequest.create).toHaveBeenCalledTimes(1);
  });
});
