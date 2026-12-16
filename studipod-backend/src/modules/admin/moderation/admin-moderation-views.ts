import type { PrismaService } from '../../../database/prisma.service';
import type { Prisma } from '../../../database/prisma/generated/client';
import {
  appealNumber,
  caseNumber,
  fromDbEnum,
  type AppealStatus,
  type CaseKind,
  type CaseReason,
  type CaseStatus,
  type DecisionKind,
  type ReportReason,
  type Severity,
} from '../../moderation/moderation.constants';
import { isOverdue } from '../../moderation/moderation-rules';
import {
  fullName,
  listStatus,
  maskEmail,
  referenceDigits,
  userReference,
} from '../users/admin-users-present';

// What admin Moderation returns. Reporters are never named; message text only appears in
// GET /cases/:id/messages with a running access grant.

export const PERSON_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  photoKey: true,
  status: true,
  emailVerifiedAt: true,
  deactivationRequest: { select: { status: true } },
} as const satisfies Prisma.UserSelect;

export const ADMIN_SELECT = { id: true, firstName: true, lastName: true } as const;

export const CASE_ROW_INCLUDE = {
  subject: { select: PERSON_SELECT },
  assignee: { select: ADMIN_SELECT },
  _count: { select: { reports: true, blockSignals: true } },
} as const satisfies Prisma.ModerationCaseInclude;

export const DECISION_INCLUDE = {
  decidedBy: { select: ADMIN_SELECT },
  appeal: { select: { id: true, number: true, status: true, createdAt: true } },
} as const satisfies Prisma.ModerationDecisionInclude;

export type PersonRecord = Prisma.UserGetPayload<{ select: typeof PERSON_SELECT }>;
export type NamedAdmin = { id: string; firstName: string; lastName: string };
export type CaseRowRecord = Prisma.ModerationCaseGetPayload<{ include: typeof CASE_ROW_INCLUDE }>;
export type DecisionRecord = Prisma.ModerationDecisionGetPayload<{
  include: typeof DECISION_INCLUDE;
}>;

export interface AdminViewContext {
  readonly now: Date;
  photoUrl(key: string | null): string | null;
}

export interface AdminPerson {
  readonly id: string;
  readonly fullName: string;
  /** Masked, as everywhere in the admin dashboard. */
  readonly email: string;
  readonly avatarUrl: string | null;
  /** "usr_" and the last 8 hex digits of the id, as on the Users pages. */
  readonly shortId: string;
  readonly status: string;
}

export interface AdminRef {
  readonly id: string;
  readonly fullName: string;
}

export interface CaseRow {
  readonly id: string;
  readonly number: string;
  readonly kind: CaseKind;
  /** A report reason, or `blocked` when only blocks brought the case in. */
  readonly reason: CaseReason;
  readonly severity: Severity;
  readonly subject: AdminPerson;
  readonly where: 'privateMessages' | 'profile';
  readonly assignee: AdminRef | null;
  readonly status: CaseStatus;
  readonly dueAt: string;
  readonly isOverdue: boolean;
  readonly createdAt: string;
  readonly reportsCount: number;
  /** Blocks by candidates filed on this case (never who). */
  readonly blocksCount: number;
  /** Several different people blocked the person within the window: raised to high. */
  readonly repeatedBlocks: boolean;
}

export interface DecisionView {
  readonly id: string;
  readonly kind: DecisionKind;
  readonly reasonCategory: ReportReason;
  readonly note: string;
  readonly days: number | null;
  readonly endsAt: string | null;
  readonly decidedBy: AdminRef | null;
  readonly createdAt: string;
  readonly appealBy: string;
  readonly appeal: {
    readonly id: string;
    readonly number: string;
    readonly status: AppealStatus;
    readonly createdAt: string;
  } | null;
  readonly reversedAt: string | null;
}

/** The same "usr_…" reference the Users pages show (last 8 hex digits of the id). */
export const shortId = (id: string): string => userReference(id);

export function adminPerson(user: PersonRecord, ctx: AdminViewContext): AdminPerson {
  return {
    id: user.id,
    fullName: fullName(user.firstName, user.lastName),
    email: maskEmail(user.email),
    avatarUrl: ctx.photoUrl(user.photoKey),
    shortId: shortId(user.id),
    status: listStatus({
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
      deactivationStatus: user.deactivationRequest?.status ?? null,
    }),
  };
}

export function adminRef(admin: NamedAdmin): AdminRef {
  return { id: admin.id, fullName: fullName(admin.firstName, admin.lastName) };
}

export function caseRow(row: CaseRowRecord, ctx: AdminViewContext): CaseRow {
  const status = fromDbEnum<CaseStatus>(row.status);
  const kind = fromDbEnum<CaseKind>(row.kind);
  return {
    id: row.id,
    number: caseNumber(row.number),
    kind,
    reason: fromDbEnum<CaseReason>(row.reason),
    severity: fromDbEnum<Severity>(row.severity),
    subject: adminPerson(row.subject, ctx),
    where: kind === 'messages' ? 'privateMessages' : 'profile',
    assignee: row.assignee ? adminRef(row.assignee) : null,
    status,
    dueAt: row.dueAt.toISOString(),
    isOverdue: isOverdue(status, row.dueAt, ctx.now),
    createdAt: row.createdAt.toISOString(),
    reportsCount: row._count.reports,
    blocksCount: row._count.blockSignals,
    repeatedBlocks: row.repeatedBlocksAt !== null,
  };
}

export function decisionView(decision: DecisionRecord): DecisionView {
  return {
    id: decision.id,
    kind: fromDbEnum<DecisionKind>(decision.kind),
    reasonCategory: fromDbEnum<ReportReason>(decision.reasonCategory),
    note: decision.note,
    days: decision.days,
    endsAt: decision.endsAt?.toISOString() ?? null,
    decidedBy: decision.decidedBy ? adminRef(decision.decidedBy) : null,
    createdAt: decision.createdAt.toISOString(),
    appealBy: decision.appealBy.toISOString(),
    appeal: decision.appeal
      ? {
          id: decision.appeal.id,
          number: appealNumber(decision.appeal.number),
          status: fromDbEnum<AppealStatus>(decision.appeal.status),
          createdAt: decision.appeal.createdAt.toISOString(),
        }
      : null,
    reversedAt: decision.reversedAt?.toISOString() ?? null,
  };
}

export interface Paged<T> {
  readonly items: T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

/**
 * Search on a person: full name, email, or the "usr_" short id. Returns null when there is
 * nothing to search for.
 */
export async function personSearch(
  prisma: PrismaService,
  q: string | undefined,
): Promise<Prisma.UserWhereInput | null> {
  const term = q?.trim();
  if (!term) return null;
  const words = term.split(/\s+/).filter(Boolean);
  const or: Prisma.UserWhereInput[] = [
    { email: { contains: term, mode: 'insensitive' } },
    {
      AND: words.map((word) => ({
        OR: [
          { firstName: { contains: word, mode: 'insensitive' as const } },
          { lastName: { contains: word, mode: 'insensitive' as const } },
        ],
      })),
    },
  ];
  const hex = referenceDigits(term);
  if (hex) {
    const rows = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM users WHERE replace(id::text, '-', '') LIKE ${`%${hex}`} LIMIT 200`;
    if (rows.length > 0) or.push({ id: { in: rows.map((row) => row.id) } });
  }
  return { OR: or };
}
