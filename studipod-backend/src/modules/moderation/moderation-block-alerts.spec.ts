import type { Prisma } from '../../database/prisma/generated/client';
import { fileBlock, markUnblocked, recentBlockers } from './moderation-block-alerts';

const AT = new Date('2026-12-16T09:00:00.000Z');
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

interface CaseRecord {
  id: string;
  kind: 'USER' | 'MESSAGES';
  subjectId: string;
  reason: string;
  severity: string;
  status: string;
  dueAt: Date;
  repeatedBlocksAt: Date | null;
  createdAt: Date;
  events: { kind: string; byCandidate: boolean; note?: string | null; createdAt: Date }[];
}

interface SignalRecord {
  id: string;
  caseId: string | null;
  blockerId: string;
  blockedId: string;
  source: string;
  context: string | null;
  conversationId: string | null;
  groupId: string | null;
  withReport: boolean;
  createdAt: Date;
  unblockedAt: Date | null;
}

type EventInput = CaseRecord['events'][number];

/** Just enough of Prisma's transaction client, kept in memory. */
function fakeDb() {
  const cases: CaseRecord[] = [];
  const signals: SignalRecord[] = [];
  let next = 0;
  const id = (prefix: string) => `${prefix}-${++next}`;
  const caseById = (caseId: string) => {
    const found = cases.find((row) => row.id === caseId);
    if (!found) throw new Error(`No case ${caseId}`);
    return found;
  };
  const tx = {
    moderationCase: {
      findFirst: jest.fn(
        ({ where }: { where: { subjectId: string; kind: string; status: { in: string[] } } }) =>
          Promise.resolve(
            [...cases]
              .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
              .find(
                (row) =>
                  row.subjectId === where.subjectId &&
                  row.kind === where.kind &&
                  where.status.in.includes(row.status),
              ) ?? null,
          ),
      ),
      findUniqueOrThrow: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(caseById(where.id)),
      ),
      create: jest.fn(
        ({
          data,
        }: {
          data: Omit<CaseRecord, 'id' | 'events' | 'status' | 'repeatedBlocksAt'> & {
            events: { create: EventInput };
          };
        }) => {
          const row: CaseRecord = {
            ...data,
            id: id('case'),
            status: 'SUBMITTED',
            repeatedBlocksAt: null,
            events: [data.events.create],
          };
          cases.push(row);
          return Promise.resolve(row);
        },
      ),
      update: jest.fn(
        ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<CaseRecord> & { events?: { create: EventInput } };
        }) => {
          const row = caseById(where.id);
          const { events, ...rest } = data;
          Object.assign(row, rest);
          if (events) row.events.push(events.create);
          return Promise.resolve(row);
        },
      ),
    },
    moderationBlockSignal: {
      create: jest.fn(({ data }: { data: Omit<SignalRecord, 'id' | 'unblockedAt'> }) => {
        const row = { ...data, id: id('signal'), unblockedAt: null };
        signals.push(row);
        return Promise.resolve(row);
      }),
      findMany: jest.fn(
        ({
          where,
        }: {
          where: {
            blockedId: string;
            createdAt: { gte: Date };
            OR: [unknown, { case: { status: { in: string[] } } }];
          };
        }) => {
          const open = where.OR[1].case.status.in;
          const rows = signals.filter(
            (row) =>
              row.blockedId === where.blockedId &&
              row.createdAt >= where.createdAt.gte &&
              (row.caseId === null || open.includes(caseById(row.caseId).status)),
          );
          const seen = new Set<string>();
          return Promise.resolve(
            rows.filter((row) => !seen.has(row.blockerId) && seen.add(row.blockerId)),
          );
        },
      ),
      updateMany: jest.fn(
        ({
          where,
          data,
        }: {
          where: { blockerId: string; blockedId: string; unblockedAt: null };
          data: { unblockedAt: Date };
        }) => {
          const rows = signals.filter(
            (row) =>
              row.blockerId === where.blockerId &&
              row.blockedId === where.blockedId &&
              row.unblockedAt === null,
          );
          for (const row of rows) row.unblockedAt = data.unblockedAt;
          return Promise.resolve({ count: rows.length });
        },
      ),
      deleteMany: jest.fn(),
    },
  };
  return { tx, client: tx as unknown as Prisma.TransactionClient, cases, signals };
}

const block = (blockerId: string, over: Record<string, unknown> = {}) => ({
  blockerId,
  blockedId: 'marcus',
  source: 'partners' as const,
  ...over,
});

describe('a single block', () => {
  it('opens a low "blocked" case about the person, due after low reports', async () => {
    const db = fakeDb();
    const alert = await fileBlock(db.client, block('amara'), AT);

    expect(alert).toEqual({ caseId: db.cases[0]?.id, repeated: false });
    expect(db.cases).toHaveLength(1);
    expect(db.cases[0]).toMatchObject({
      kind: 'USER',
      subjectId: 'marcus',
      reason: 'BLOCKED',
      severity: 'LOW',
      dueAt: new Date(AT.getTime() + 72 * HOUR),
    });
    expect(db.cases[0]?.events).toEqual([
      { kind: 'BLOCK_ADDED', byCandidate: true, createdAt: AT },
    ]);
    expect(db.signals).toEqual([
      expect.objectContaining({
        caseId: db.cases[0]?.id,
        blockerId: 'amara',
        blockedId: 'marcus',
        source: 'PARTNERS',
        withReport: false,
        unblockedAt: null,
      }),
    ]);
  });

  it('keeps where it happened', async () => {
    const db = fakeDb();
    await fileBlock(
      db.client,
      block('amara', { source: 'messages', context: 'conversation', conversationId: 'c-1' }),
      AT,
    );
    expect(db.signals[0]).toMatchObject({
      source: 'MESSAGES',
      context: 'conversation',
      conversationId: 'c-1',
      groupId: null,
    });
  });

  it('joins the person’s open user case without changing its reason or severity', async () => {
    const db = fakeDb();
    const due = new Date(AT.getTime() + 4 * HOUR);
    db.cases.push({
      id: 'case-open',
      kind: 'USER',
      subjectId: 'marcus',
      reason: 'HARASSMENT',
      severity: 'HIGH',
      status: 'UNDER_REVIEW',
      dueAt: due,
      repeatedBlocksAt: null,
      createdAt: new Date(AT.getTime() - DAY),
      events: [],
    });

    const alert = await fileBlock(db.client, block('amara'), AT);

    expect(alert?.caseId).toBe('case-open');
    expect(db.cases).toHaveLength(1);
    expect(db.cases[0]).toMatchObject({ reason: 'HARASSMENT', severity: 'HIGH', dueAt: due });
    expect(db.cases[0]?.events.map((event) => event.kind)).toEqual(['BLOCK_ADDED']);
  });

  it('opens a new case when the person’s earlier case was decided', async () => {
    const db = fakeDb();
    db.cases.push({
      id: 'case-done',
      kind: 'USER',
      subjectId: 'marcus',
      reason: 'SPAM',
      severity: 'LOW',
      status: 'CLOSED',
      dueAt: AT,
      repeatedBlocksAt: null,
      createdAt: new Date(AT.getTime() - DAY),
      events: [],
    });
    const alert = await fileBlock(db.client, block('amara'), AT);
    expect(alert?.caseId).not.toBe('case-done');
    expect(db.cases).toHaveLength(2);
  });
});

describe('repeated blocks', () => {
  it('raise the case to high once 3 different people block within 30 days', async () => {
    const db = fakeDb();
    await fileBlock(db.client, block('amara'), new Date(AT.getTime() - 2 * DAY));
    const second = await fileBlock(db.client, block('tobi'), new Date(AT.getTime() - DAY));
    expect(second?.repeated).toBe(false);
    expect(db.cases[0]?.severity).toBe('LOW');

    const third = await fileBlock(db.client, block('priya'), AT);

    expect(third).toEqual({ caseId: db.cases[0]?.id, repeated: true });
    expect(db.cases[0]).toMatchObject({
      reason: 'BLOCKED',
      severity: 'HIGH',
      repeatedBlocksAt: AT,
      dueAt: new Date(AT.getTime() + 4 * HOUR),
    });
    expect(db.cases[0]?.events.at(-1)).toEqual({
      kind: 'REPEATED_BLOCKS',
      byCandidate: false,
      note: 'Blocked by 3 different people within 30 days.',
      createdAt: AT,
    });
  });

  it('raise a case only once', async () => {
    const db = fakeDb();
    for (const who of ['amara', 'tobi', 'priya', 'chen']) {
      await fileBlock(db.client, block(who), AT);
    }
    const raised = db.cases[0]?.events.filter((event) => event.kind === 'REPEATED_BLOCKS');
    expect(raised).toHaveLength(1);
  });

  it('count different people, not the same person blocking again', async () => {
    const db = fakeDb();
    await fileBlock(db.client, block('amara'), AT);
    await fileBlock(db.client, block('amara'), AT);
    const alert = await fileBlock(db.client, block('tobi'), AT);
    expect(alert?.repeated).toBe(false);
    expect(await recentBlockers(db.client, 'marcus', AT)).toBe(2);
  });

  it('ignore blocks older than 30 days', async () => {
    const db = fakeDb();
    await fileBlock(db.client, block('amara'), new Date(AT.getTime() - 31 * DAY));
    await fileBlock(db.client, block('tobi'), AT);
    const alert = await fileBlock(db.client, block('priya'), AT);
    expect(alert?.repeated).toBe(false);
  });

  it('ignore blocks a decided or closed case already reviewed', async () => {
    const db = fakeDb();
    await fileBlock(db.client, block('amara'), AT);
    await fileBlock(db.client, block('tobi'), AT);
    const first = db.cases[0];
    if (first) first.status = 'CLOSED';
    const alert = await fileBlock(db.client, block('priya'), AT);
    expect(alert?.repeated).toBe(false);
    expect(db.cases).toHaveLength(2);
  });
});

describe('Report + Also block', () => {
  it('joins the report’s case without a second alert', async () => {
    const db = fakeDb();
    db.cases.push({
      id: 'case-report',
      kind: 'MESSAGES',
      subjectId: 'marcus',
      reason: 'SPAM',
      severity: 'LOW',
      status: 'SUBMITTED',
      dueAt: new Date(AT.getTime() + 48 * HOUR),
      repeatedBlocksAt: null,
      createdAt: AT,
      events: [{ kind: 'SUBMITTED', byCandidate: true, createdAt: AT }],
    });

    const alert = await fileBlock(
      db.client,
      block('amara', { source: 'messages', reportCaseId: 'case-report', context: 'groupChat' }),
      AT,
    );

    expect(alert).toEqual({ caseId: 'case-report', repeated: false });
    expect(db.cases).toHaveLength(1);
    expect(db.cases[0]?.events.map((event) => event.kind)).toEqual(['SUBMITTED']);
    expect(db.tx.moderationCase.findFirst).not.toHaveBeenCalled();
    expect(db.signals[0]).toMatchObject({ caseId: 'case-report', withReport: true });
  });
});

describe('blocks that don’t alert', () => {
  it.each(['admin', 'system'] as const)('ignores a block by the %s', async (by) => {
    const db = fakeDb();
    expect(await fileBlock(db.client, block('amara', { by }), AT)).toBeNull();
    expect(db.cases).toHaveLength(0);
    expect(db.signals).toHaveLength(0);
  });
});

describe('unblocking', () => {
  it('keeps the record and notes when they unblocked', async () => {
    const db = fakeDb();
    await fileBlock(db.client, block('amara'), AT);
    const later = new Date(AT.getTime() + DAY);

    expect(await markUnblocked(db.client, 'amara', 'marcus', later)).toBe(1);

    expect(db.signals).toHaveLength(1);
    expect(db.signals[0]?.unblockedAt).toEqual(later);
    expect(db.tx.moderationBlockSignal.deleteMany).not.toHaveBeenCalled();
    expect(db.cases).toHaveLength(1);
  });

  it('a later block counts again, after an unblock', async () => {
    const db = fakeDb();
    await fileBlock(db.client, block('amara'), AT);
    await markUnblocked(db.client, 'amara', 'marcus', AT);
    await fileBlock(db.client, block('amara'), AT);
    expect(db.signals.map((row) => row.unblockedAt)).toEqual([AT, null]);
  });
});
