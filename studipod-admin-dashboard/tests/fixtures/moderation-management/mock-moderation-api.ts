import { ApiError } from '@/services/http/api-error';

import {
  BLOCKS_PAGE_SIZE,
  HISTORY_PAGE_SIZE,
  MODERATION_ERROR_CODES as CODES,
  MODERATION_LIMITS,
  QUEUE_PAGE_SIZE,
  type AppealRow,
  type BlockRow,
  type CaseDetail,
  type CaseRow,
  type DecisionInput,
  type DecisionRow,
  type ModerationApi,
  type ModerationChallenge,
  type ModerationPerson,
  type SeveralBlocksRow,
} from '@/features/moderation-management/api/contract';
import {
  APPEAL_SEEDS,
  ASSIGNEES,
  BLOCK_SEEDS,
  DAY_MS,
  DUE_HOURS,
  HOUR_MS,
  ME,
  PEOPLE_COUNT,
  SEVERITY_OF,
  adminActor,
  caseNumberValue,
  personAt,
  seedCases,
  type MockCase,
} from '@tests/fixtures/moderation-management/mock-moderation-data';

/**
 * Test-only moderation API. Data lives in memory
 * for the page load and follows the backend's rules: dismiss closes at once, other
 * decisions wait for Close, restrict / suspend / block and private messages need the
 * emailed code (always 123456 here), access lasts 30 minutes, and whoever decided
 * can't answer the appeal. The signed-in administrator is Daniel Ubani, a Super Admin.
 */
export const MOCK_MODERATION_CODE = '123456';
const LATENCY_MS = 350;
const CODE_MINUTES = 10;
const RESEND_SECONDS = 45;
const ACCESS_MINUTES = 30;
const MAX_TRIES = 5;
const MASKED_EMAIL = 'd••••@studipod.com';
const MINUTE_MS = 60_000;

type Challenge = {
  id: string;
  purpose:
    { type: 'decision'; caseId: string; input: DecisionInput } | { type: 'access'; caseId: string };
  codeExpiresAt: number;
  resendAvailableAt: number;
  triesLeft: number;
};

type MockBlock = {
  blocker: ModerationPerson;
  blocked: ModerationPerson;
  source: string;
  createdAt: string;
};

type MockAppeal = Omit<AppealRow, 'person' | 'decision' | 'case' | 'canAnswer'> & {
  caseId: string;
};

function fail(status: number, code: string, message: string, meta: object = {}): never {
  throw new ApiError({ status, code, message, requestId: 'mock_req', meta: { ...meta } });
}

function requireText(value: string, field: string, max: number): string {
  const text = value.trim();
  if (text.length < MODERATION_LIMITS.reasonMin || text.length > max) {
    throw new ApiError({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: 'Check the text and try again.',
      requestId: 'mock_req',
      fieldErrors: [{ field, issue: text ? 'length' : 'required' }],
    });
  }
  return text;
}

function matches(term: string, ...values: string[]): boolean {
  const query = term.trim().toLowerCase();
  if (!query) return true;
  return values.some((value) => value.toLowerCase().includes(query));
}

function pageOf<T>(items: T[], page: number, pageSize: number) {
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), page, pageSize, total: items.length };
}

const SEVERITY_RANK = { high: 0, medium: 1, low: 2 } as const;

function seedBlocks(now: number): MockBlock[] {
  const blocks: MockBlock[] = [];
  BLOCK_SEEDS.forEach(([target, count], seedIndex) => {
    for (let n = 0; n < count; n += 1) {
      const blocker = (target + 1 + n * 3) % PEOPLE_COUNT;
      blocks.push({
        blocker: personAt(blocker === target ? (blocker + 1) % PEOPLE_COUNT : blocker),
        blocked: personAt(target),
        source: n % 2 === 0 ? 'messages' : 'partners',
        createdAt: new Date(now - (seedIndex * 9 + n * 31 + 3) * HOUR_MS).toISOString(),
      });
    }
  });
  return blocks.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

function seedAppeals(cases: MockCase[], now: number): MockAppeal[] {
  return APPEAL_SEEDS.flatMap((seed) => {
    const item = cases.find((c) => c.number === seed.caseNumber);
    if (!item) return [];
    return [
      {
        id: `apl_${seed.number.toLowerCase()}`,
        number: seed.number,
        createdAt: new Date(now - seed.hoursAgo * HOUR_MS).toISOString(),
        message: seed.message,
        status: seed.answer?.outcome ?? 'waiting',
        answeredBy: seed.answer?.by ?? null,
        answerNote: seed.answer?.note ?? null,
        answeredAt: seed.answer
          ? new Date(now - seed.answer.hoursAgo * HOUR_MS).toISOString()
          : null,
        caseId: item.id,
      },
    ];
  });
}

/** Mock ModerationApi: everything in memory, the code is always 123456. */
export function createMockModerationApi({ latencyMs = LATENCY_MS } = {}): ModerationApi {
  const startedAt = Date.now();
  const seeded = seedCases(startedAt);
  let cases: MockCase[] = seeded.cases;
  const messages = seeded.messages;
  const blocks = seedBlocks(startedAt);
  let appeals = seedAppeals(cases, startedAt);
  let challenge: Challenge | null = null;
  let grants = new Map<string, number>();
  let challengeCount = 0;

  // Link the seeded appeals to their decisions (and undo the changed one).
  cases = cases.map((item) => {
    const appeal = appeals.find((a) => a.caseId === item.id);
    if (!appeal || !item.decision) return item;
    return {
      ...item,
      decision: {
        ...item.decision,
        appeal: {
          id: appeal.id,
          number: appeal.number,
          status: appeal.status,
          createdAt: appeal.createdAt,
        },
        reversedAt: appeal.status === 'changed' ? appeal.answeredAt : null,
      },
    };
  });

  const now = () => Date.now();
  const iso = (time: number) => new Date(time).toISOString();
  const wait = <T>(value: T): Promise<T> =>
    new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), latencyMs));
  const pause = () => new Promise((resolve) => setTimeout(resolve, latencyMs));

  const find = (id: string): MockCase =>
    cases.find((item) => item.id === id) ?? fail(404, CODES.notFound, 'That report doesn’t exist.');

  const save = (next: MockCase): MockCase => {
    cases = cases.map((item) => (item.id === next.id ? next : item));
    return next;
  };

  const isOpen = (item: Pick<CaseRow, 'status'>) => item.status !== 'closed';
  /** New reports join only a case still waiting for a decision. */
  const isJoinable = (item: Pick<CaseRow, 'status'>) =>
    item.status === 'submitted' || item.status === 'underReview' || item.status === 'escalated';
  const isOverdue = (item: MockCase) =>
    isOpen(item) && item.status !== 'decided' && Date.parse(item.dueAt) < now();

  const activeGrant = (caseId: string): number | null => {
    const until = grants.get(caseId);
    if (!until || until <= now()) return null;
    return until;
  };

  const row = (item: MockCase): CaseRow => ({
    id: item.id,
    number: item.number,
    kind: item.kind,
    reason: item.reason,
    severity: item.severity,
    subject: item.subject,
    where: item.where,
    assignee: item.assignee,
    status: item.status,
    dueAt: item.dueAt,
    isOverdue: isOverdue(item),
    createdAt: item.createdAt,
    reportsCount: item.reportsCount,
    blocksCount: item.blocksCount,
    repeatedBlocks: item.repeatedBlocks,
  });

  const detail = (item: MockCase): CaseDetail => {
    const grant = activeGrant(item.id);
    const open = isOpen(item);
    return {
      ...item,
      isOverdue: isOverdue(item),
      access: grant ? { expiresAt: iso(grant) } : null,
      can: {
        manage: open,
        decide: open && item.status !== 'decided',
        readMessages: item.evidence.messages !== null,
      },
    };
  };

  const step = (kind: MockCase['timeline'][number]['kind'], note: string | null = null) => ({
    kind,
    at: iso(now()),
    actor: adminActor(ME),
    note,
  });

  const newChallenge = (purpose: Challenge['purpose']): ModerationChallenge => {
    challengeCount += 1;
    challenge = {
      id: `mch_${challengeCount}`,
      purpose,
      codeExpiresAt: now() + CODE_MINUTES * MINUTE_MS,
      resendAvailableAt: now() + RESEND_SECONDS * 1000,
      triesLeft: MAX_TRIES,
    };
    return {
      challengeId: challenge.id,
      maskedEmail: MASKED_EMAIL,
      codeExpiresAt: iso(challenge.codeExpiresAt),
      resendAvailableAt: iso(challenge.resendAvailableAt),
    };
  };

  const applyDecision = (item: MockCase, input: DecisionInput): MockCase => {
    const at = now();
    const days = input.kind === 'restrict' ? (input.days ?? 7) : null;
    const decided: MockCase = {
      ...item,
      status: input.kind === 'dismiss' ? 'closed' : 'decided',
      assignee: item.assignee ?? ME,
      decision: {
        id: `dec_${item.number.toLowerCase()}`,
        kind: input.kind,
        reasonCategory: input.reasonCategory,
        note: input.note.trim(),
        days,
        endsAt: days ? iso(at + days * DAY_MS) : null,
        decidedBy: ME,
        createdAt: iso(at),
        appealBy: iso(at + 14 * DAY_MS),
        appeal: null,
        reversedAt: null,
      },
      timeline: [
        ...item.timeline,
        step('decided', input.note.trim()),
        ...(input.kind === 'dismiss' ? [step('closed')] : []),
      ],
    };
    return save(decided);
  };

  const checkCanDecide = (item: MockCase) => {
    if (item.decision) fail(409, CODES.alreadyDecided, 'Someone already decided this report.');
    if (!isOpen(item)) fail(409, CODES.invalidState, 'This report is closed.');
  };

  const appealRow = (appeal: MockAppeal): AppealRow => {
    const item = find(appeal.caseId);
    const decision = item.decision!;
    const { caseId: _caseId, ...rest } = appeal;
    return {
      ...rest,
      person: item.subject,
      decision,
      case: { id: item.id, number: item.number },
      canAnswer: appeal.status === 'waiting' && decision.decidedBy?.id !== ME.id,
    };
  };

  const decisionRows = (): DecisionRow[] =>
    cases
      .filter((item) => item.decision)
      .map((item) => ({
        ...item.decision!,
        case: { id: item.id, number: item.number },
        person: item.subject,
      }))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const severalRows = (): SeveralBlocksRow[] => {
    const byPerson = new Map<string, MockBlock[]>();
    for (const block of blocks) {
      byPerson.set(block.blocked.id, [...(byPerson.get(block.blocked.id) ?? []), block]);
    }
    return [...byPerson.values()]
      .filter((list) => list.length >= 3)
      .map((list) => {
        const person = list[0]!.blocked;
        const about = cases.filter((item) => item.subject.id === person.id);
        const openCase = about.find(isOpen);
        return {
          person,
          blockedBy: list.length,
          last30Days: list.filter((b) => Date.parse(b.createdAt) > now() - 30 * DAY_MS).length,
          reports: {
            open: about.filter(isOpen).length,
            closed: about.filter((item) => !isOpen(item)).length,
          },
          latestBlockAt: list[0]!.createdAt,
          openCaseId: openCase?.id ?? null,
        };
      })
      .sort((a, b) => b.blockedBy - a.blockedBy);
  };

  const blockRows = (): BlockRow[] =>
    blocks.map((block) => ({
      ...block,
      openCaseId:
        cases.find((item) => item.subject.id === block.blocked.id && isOpen(item))?.id ?? null,
    }));

  return {
    getSummary: () => {
      const open = cases.filter(isOpen);
      return wait({
        open: open.length,
        assignedToMe: open.filter((item) => item.assignee?.id === ME.id).length,
        notAssigned: open.filter((item) => item.assignee === null).length,
        overdue: open.filter(isOverdue).length,
        appealsWaiting: appeals.filter((a) => a.status === 'waiting').length,
      });
    },

    listCases: (query) => {
      const byStatus = cases.filter((item) =>
        query.status === 'open' ? isOpen(item) : !isOpen(item),
      );
      const byHandler = byStatus.filter((item) => {
        if (query.handledBy === 'anyone') return true;
        if (query.handledBy === 'me') return item.assignee?.id === ME.id;
        if (query.handledBy === 'none') return item.assignee === null;
        return item.assignee?.id === query.handledBy;
      });
      const searched = byHandler.filter((item) =>
        matches(query.search, item.number, item.subject.fullName, item.subject.shortId),
      );
      const counts = {
        all: searched.length,
        users: searched.filter((item) => item.kind === 'user').length,
        messages: searched.filter((item) => item.kind === 'messages').length,
      };
      const tabbed = searched
        .filter((item) =>
          query.tab === 'all' ? true : item.kind === (query.tab === 'users' ? 'user' : 'messages'),
        )
        .sort((a, b) => {
          const urgentA = isOverdue(a) || a.status === 'escalated' ? 0 : 1;
          const urgentB = isOverdue(b) || b.status === 'escalated' ? 0 : 1;
          if (urgentA !== urgentB) return urgentA - urgentB;
          const severity = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
          if (severity !== 0) return severity;
          return Date.parse(a.dueAt) - Date.parse(b.dueAt);
        })
        .map(row);
      return wait({ ...pageOf(tabbed, query.page, QUEUE_PAGE_SIZE), counts });
    },

    listAssignees: () => wait(ASSIGNEES),

    getCase: (id) => wait(detail(find(id))),

    async assign(id, administratorId) {
      await pause();
      const item = find(id);
      const admin =
        ASSIGNEES.find((a) => a.id === administratorId) ??
        fail(400, 'VALIDATION_FAILED', 'Choose who handles it.');
      if (!isOpen(item)) fail(409, CODES.invalidState, 'This report is closed.');
      const next = save({
        ...item,
        assignee: admin,
        status: item.status === 'submitted' ? 'underReview' : item.status,
        timeline: [...item.timeline, { ...step('assigned'), actor: adminActor(admin) }],
      });
      return structuredClone(detail(next));
    },

    async escalate(id, reason) {
      await pause();
      const text = requireText(reason, 'reason', MODERATION_LIMITS.reason);
      const item = find(id);
      if (item.status !== 'submitted' && item.status !== 'underReview') {
        fail(409, CODES.invalidState, 'This report can’t be escalated now.');
      }
      const next = save({
        ...item,
        status: 'escalated',
        assignee: item.assignee ?? ME,
        escalation: { reason: text, at: iso(now()), by: ME, sentBack: null },
        timeline: [...item.timeline, step('escalated', text)],
      });
      return structuredClone(detail(next));
    },

    async sendBack(id, advice) {
      await pause();
      const text = requireText(advice, 'advice', MODERATION_LIMITS.reason);
      const item = find(id);
      if (item.status !== 'escalated' || !item.escalation) {
        fail(409, CODES.invalidState, 'This report isn’t escalated.');
      }
      const next = save({
        ...item,
        status: 'underReview',
        assignee: item.escalation.by,
        escalation: { ...item.escalation, sentBack: { advice: text, at: iso(now()), by: ME } },
        timeline: [...item.timeline, step('sentBack', text)],
      });
      return structuredClone(detail(next));
    },

    async decide(id, input) {
      await pause();
      requireText(input.note, 'note', MODERATION_LIMITS.note);
      const item = find(id);
      checkCanDecide(item);
      if (input.kind === 'dismiss' || input.kind === 'warn') {
        return structuredClone(detail(applyDecision(item, input)));
      }
      return { challenge: newChallenge({ type: 'decision', caseId: id, input }) };
    },

    async close(id) {
      await pause();
      const item = find(id);
      if (item.status !== 'decided') fail(409, CODES.invalidState, 'Only decided reports close.');
      const next = save({
        ...item,
        status: 'closed',
        timeline: [...item.timeline, step('closed')],
      });
      return structuredClone(detail(next));
    },

    async confirmChallenge(challengeId, code) {
      await pause();
      if (!challenge || challenge.id !== challengeId) {
        fail(410, CODES.challengeExpired, 'This confirmation has expired. Start again.');
      }
      if (challenge.codeExpiresAt <= now()) {
        fail(400, CODES.codeExpired, 'That code has expired. Send a new one.');
      }
      if (code !== MOCK_MODERATION_CODE) {
        const triesLeft = challenge.triesLeft - 1;
        if (triesLeft <= 0) {
          challenge = null;
          fail(423, CODES.accountLocked, 'Too many wrong codes. Try again in 15 minutes.');
        }
        challenge = { ...challenge, triesLeft };
        fail(400, CODES.codeIncorrect, 'That code is incorrect.', { attemptsRemaining: triesLeft });
      }
      const { purpose } = challenge;
      challenge = null;
      const item = find(purpose.caseId);
      if (purpose.type === 'access') {
        const until = now() + ACCESS_MINUTES * MINUTE_MS;
        grants = new Map(grants).set(item.id, until);
        save({ ...item, timeline: [...item.timeline, step('accessOpened')] });
        return { access: { expiresAt: iso(until) } };
      }
      checkCanDecide(item);
      return { case: structuredClone(detail(applyDecision(item, purpose.input))) };
    },

    async resendChallenge(challengeId) {
      await pause();
      if (!challenge || challenge.id !== challengeId) {
        fail(410, CODES.challengeExpired, 'This confirmation has expired. Start again.');
      }
      if (challenge.resendAvailableAt > now()) {
        fail(429, CODES.resendTooSoon, 'Wait a moment before asking for another code.');
      }
      challenge = {
        ...challenge,
        codeExpiresAt: now() + CODE_MINUTES * MINUTE_MS,
        resendAvailableAt: now() + RESEND_SECONDS * 1000,
      };
      return {
        challengeId: challenge.id,
        maskedEmail: MASKED_EMAIL,
        codeExpiresAt: iso(challenge.codeExpiresAt),
        resendAvailableAt: iso(challenge.resendAvailableAt),
      };
    },

    async requestMessageAccess(id, reason) {
      await pause();
      requireText(reason, 'reason', MODERATION_LIMITS.reason);
      const item = find(id);
      if (!item.evidence.messages) fail(409, CODES.invalidState, 'No messages were reported.');
      return { challenge: newChallenge({ type: 'access', caseId: id }) };
    },

    async getMessages(id) {
      await pause();
      const item = find(id);
      const grant = activeGrant(id);
      if (!grant) fail(403, CODES.accessRequired, 'Ask for access to read these messages.');
      return structuredClone({
        expiresAt: iso(grant),
        messages: (messages.get(id) ?? [])
          .slice()
          .sort((a, b) => b.hoursAgo - a.hoursAgo)
          .map((message) => ({
            id: message.id,
            from: { id: item.subject.id, fullName: item.subject.fullName },
            text: message.text,
            at: iso(startedAt - message.hoursAgo * HOUR_MS),
            conversationId: `cnv_${item.id}`,
            editedAt: message.earlier?.length
              ? iso(startedAt - (message.earlier.at(-1)?.hoursAgo ?? 0) * HOUR_MS)
              : null,
            deletedBySenderAt:
              message.deletedHoursAgo === undefined
                ? null
                : iso(startedAt - message.deletedHoursAgo * HOUR_MS),
            earlierVersions: (message.earlier ?? []).map((version) => ({
              text: version.text,
              replacedAt: iso(startedAt - version.hoursAgo * HOUR_MS),
            })),
            attachment: message.file
              ? {
                  ...message.file,
                  contentType: message.file.kind === 'pdf' ? 'application/pdf' : 'image/jpeg',
                  width: null,
                  height: null,
                  urlExpiresAt: iso(grant),
                }
              : null,
          })),
      });
    },

    async endMessageAccess(id) {
      await pause();
      const item = find(id);
      if (grants.has(id)) {
        const next = new Map(grants);
        next.delete(id);
        grants = next;
        save({ ...item, timeline: [...item.timeline, step('accessEnded')] });
      }
    },

    getBlocksSummary: () =>
      wait({
        total: blocks.length,
        last7Days: blocks.filter((b) => Date.parse(b.createdAt) > now() - 7 * DAY_MS).length,
        blockedBy3OrMore: severalRows().length,
      }),

    listSeveralBlocks: (query) =>
      wait(
        pageOf(
          severalRows().filter((r) => matches(query.search, r.person.fullName, r.person.shortId)),
          query.page,
          BLOCKS_PAGE_SIZE,
        ),
      ),

    listBlocks: (query) =>
      wait(
        pageOf(
          blockRows().filter((r) =>
            matches(
              query.search,
              r.blocked.fullName,
              r.blocked.shortId,
              r.blocker.fullName,
              r.blocker.shortId,
            ),
          ),
          query.page,
          BLOCKS_PAGE_SIZE,
        ),
      ),

    async reportFromBlock(input) {
      await pause();
      const details = requireText(input.details, 'details', MODERATION_LIMITS.reason);
      const person =
        blocks.find((b) => b.blocked.id === input.userId)?.blocked ??
        cases.find((item) => item.subject.id === input.userId)?.subject ??
        fail(404, CODES.notFound, 'That person doesn’t exist.');
      const report = {
        id: `rep_admin_${now()}`,
        reason: input.reasonCategory,
        details,
        source: 'admin' as const,
        createdAt: iso(now()),
        group: null,
      };
      const existing = cases.find(
        (item) => item.subject.id === person.id && item.kind === 'user' && isJoinable(item),
      );
      if (existing) {
        // A case only blocks brought in takes the report's reason, as on the backend.
        const fromBlocks = existing.reason === 'blocked';
        const raised =
          SEVERITY_RANK[SEVERITY_OF[input.reasonCategory]] < SEVERITY_RANK[existing.severity];
        const next = save({
          ...existing,
          reason: fromBlocks || raised ? input.reasonCategory : existing.reason,
          severity: raised ? SEVERITY_OF[input.reasonCategory] : existing.severity,
          reports: [...existing.reports, report],
          reportsCount: existing.reportsCount + 1,
          timeline: [...existing.timeline, { ...step('reportAdded'), actor: adminActor(ME) }],
        });
        return structuredClone(row(next));
      }
      const highest = Math.max(...cases.map((item) => caseNumberValue(item.number)));
      const number = `RPT-${highest + 1}`;
      const severity = SEVERITY_OF[input.reasonCategory];
      const created: MockCase = {
        id: `case_${number.toLowerCase()}`,
        number,
        kind: 'user',
        reason: input.reasonCategory,
        severity,
        subject: person,
        where: 'profile',
        assignee: null,
        status: 'submitted',
        dueAt: iso(now() + DUE_HOURS[severity] * HOUR_MS),
        createdAt: report.createdAt,
        reportsCount: 1,
        // Opened by an administrator: it counts as a report, not as a candidate reporting.
        reportersCount: 0,
        blocksCount: 0,
        blockersCount: 0,
        blocks: [],
        repeatedBlocks: false,
        repeatedBlocksAt: null,
        reports: [report],
        subjectStats: {
          earlierReports: cases.filter((item) => item.subject.id === person.id).length,
          sessions: 6,
          blockedBy: blocks.filter((b) => b.blocked.id === person.id).length,
          lastActiveAt: iso(now() - 3 * HOUR_MS),
          sessionsThisWeek: 1,
          hasBlocked: false,
        },
        evidence: { messages: null, earlierCases: [] },
        escalation: null,
        decision: null,
        timeline: [
          { kind: 'submitted', at: report.createdAt, actor: adminActor(ME), note: details },
        ],
      };
      cases = [created, ...cases];
      return structuredClone(row(created));
    },

    getHistorySummary: () => {
      const rows = decisionRows();
      const answered = appeals.filter((a) => a.status !== 'waiting');
      return wait({
        decisions: rows.length,
        last7Days: rows.filter((r) => Date.parse(r.createdAt) > now() - 7 * DAY_MS).length,
        changedOnAppealRate:
          rows.length === 0
            ? 0
            : answered.filter((a) => a.status === 'changed').length / rows.length,
        appealsWaiting: appeals.filter((a) => a.status === 'waiting').length,
      });
    },

    listDecisions: (query) =>
      wait(
        pageOf(
          decisionRows().filter(
            (r) =>
              (query.kind === null || r.kind === query.kind) &&
              matches(query.search, r.case.number, r.person.fullName, r.person.shortId),
          ),
          query.page,
          HISTORY_PAGE_SIZE,
        ),
      ),

    listAppeals: (query) =>
      wait(
        pageOf(
          appeals
            .filter((a) =>
              query.status === 'all'
                ? true
                : query.status === 'waiting'
                  ? a.status === 'waiting'
                  : a.status !== 'waiting',
            )
            .map(appealRow)
            .filter((a) =>
              matches(query.search, a.number, a.case.number, a.person.fullName, a.person.shortId),
            ),
          query.page,
          HISTORY_PAGE_SIZE,
        ),
      ),

    async answerAppeal(id, answer) {
      await pause();
      const note = requireText(answer.note, 'note', MODERATION_LIMITS.note);
      const appeal =
        appeals.find((a) => a.id === id) ?? fail(404, CODES.notFound, 'That appeal doesn’t exist.');
      if (appeal.status !== 'waiting') fail(409, CODES.invalidState, 'Already answered.');
      const item = find(appeal.caseId);
      if (item.decision?.decidedBy?.id === ME.id) {
        fail(403, CODES.notAllowed, 'Someone else must answer an appeal on your decision.');
      }
      const status = answer.outcome === 'keep' ? ('kept' as const) : ('changed' as const);
      const answeredAt = iso(now());
      const next: MockAppeal = { ...appeal, status, answeredBy: ME, answerNote: note, answeredAt };
      appeals = appeals.map((a) => (a.id === id ? next : a));
      save({
        ...item,
        decision: item.decision
          ? {
              ...item.decision,
              appeal: { id: next.id, number: next.number, status, createdAt: next.createdAt },
              reversedAt: status === 'changed' ? answeredAt : null,
            }
          : null,
        timeline: [...item.timeline, step('appealAnswered', note)],
      });
      return structuredClone(appealRow(next));
    },

    getUserModeration: (userId) => {
      const about = cases.filter((item) => item.subject.id === userId);
      const restriction = about
        .map((item) => item.decision)
        .find(
          (d) =>
            d?.kind === 'restrict' && !d.reversedAt && d.endsAt && Date.parse(d.endsAt) > now(),
        );
      return wait({
        cases: about.slice(0, 20).map(row),
        decisions: about.flatMap((item) => (item.decision ? [item.decision] : [])),
        restriction: restriction?.endsAt ? { until: restriction.endsAt } : null,
        blocksAgainst: blocks.filter((b) => b.blocked.id === userId).length,
        reportsSent: 0,
      });
    },
  };
}
