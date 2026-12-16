import type { Prisma } from '../../database/prisma/generated/client';
import {
  BLOCK_SOURCE_TO_DB,
  CASE_REASON_TO_DB,
  MODERATION_RULES as RULES,
  fromDbEnum,
  toDbEnum,
  type BlockContext,
  type BlockSource,
  type CaseReason,
  type Severity,
} from './moderation.constants';
import {
  JOINABLE_STATUSES,
  blockCase,
  reachesRepeatedBlocks,
  repeatedBlocksSince,
  withBlock,
  withRepeatedBlocks,
  type CaseSnapshot,
} from './moderation-rules';

// Blocks alert Moderation. Each candidate block is kept as a block signal on a case about the
// blocked person: it joins their open user case, or opens one with the reason "blocked" (low,
// due after low reports). Report + Also block joins the report's case without a second alert.
// Several different people blocking the same person within the window raise the case to high.
// The blocked person is never told, and admins are never told who blocked.

type Tx = Prisma.TransactionClient;

/** Who blocked. Only a candidate's own block alerts Moderation. */
export type BlockActor = 'candidate' | 'admin' | 'system';

export interface CandidateBlock {
  readonly blockerId: string;
  readonly blockedId: string;
  readonly source: BlockSource;
  readonly context?: BlockContext | null;
  readonly conversationId?: string | null;
  readonly groupId?: string | null;
  /** Report + Also block: the case the report was just filed into. */
  readonly reportCaseId?: string | null;
  readonly by?: BlockActor;
}

export interface BlockAlert {
  readonly caseId: string;
  /** This block raised the case for repeated blocks. */
  readonly repeated: boolean;
}

const JOINABLE_DB = JOINABLE_STATUSES.map(toDbEnum) as (
  'SUBMITTED' | 'UNDER_REVIEW' | 'ESCALATED'
)[];

type DbSeverity = 'HIGH' | 'MEDIUM' | 'LOW';
const severityToDb = (severity: Severity) => toDbEnum(severity) as DbSeverity;

function snapshotOf(row: { reason: string; severity: string; dueAt: Date }): CaseSnapshot {
  return {
    reason: fromDbEnum<CaseReason>(row.reason),
    severity: fromDbEnum<Severity>(row.severity),
    dueAt: row.dueAt,
  };
}

/**
 * Records a candidate's new block and files it on a case. Run inside the caller's
 * transaction, only when the block is new (not when they had already blocked the person).
 * Returns null for blocks by an administrator or the system.
 */
export async function fileBlock(
  tx: Tx,
  block: CandidateBlock,
  now = new Date(),
): Promise<BlockAlert | null> {
  if ((block.by ?? 'candidate') !== 'candidate') return null;
  const caseId = block.reportCaseId ?? (await blockCaseFor(tx, block.blockedId, now));
  await tx.moderationBlockSignal.create({
    data: {
      caseId,
      blockerId: block.blockerId,
      blockedId: block.blockedId,
      source: BLOCK_SOURCE_TO_DB[block.source],
      context: block.context ?? null,
      conversationId: block.conversationId ?? null,
      groupId: block.groupId ?? null,
      withReport: Boolean(block.reportCaseId),
      createdAt: now,
    },
  });
  const repeated = await raiseIfRepeated(tx, caseId, block.blockedId, now);
  return { caseId, repeated };
}

/** Unblocking keeps the signal: it only notes when they unblocked. */
export async function markUnblocked(
  tx: Pick<Tx, 'moderationBlockSignal'>,
  blockerId: string,
  blockedId: string,
  now = new Date(),
): Promise<number> {
  const { count } = await tx.moderationBlockSignal.updateMany({
    where: { blockerId, blockedId, unblockedAt: null },
    data: { unblockedAt: now },
  });
  return count;
}

/** The person's open user case (a block entry is added), or a new "blocked" case. */
async function blockCaseFor(tx: Tx, subjectId: string, now: Date): Promise<string> {
  const event = { kind: 'BLOCK_ADDED' as const, byCandidate: true, createdAt: now };
  const existing = await tx.moderationCase.findFirst({
    where: { subjectId, kind: 'USER', status: { in: JOINABLE_DB } },
    orderBy: { createdAt: 'asc' },
  });
  if (existing) {
    const next = withBlock(snapshotOf(existing), now);
    await tx.moderationCase.update({
      where: { id: existing.id },
      data: { dueAt: next.dueAt, events: { create: event } },
    });
    return existing.id;
  }
  const opened = blockCase(now);
  const created = await tx.moderationCase.create({
    data: {
      kind: 'USER',
      subjectId,
      reason: CASE_REASON_TO_DB[opened.reason],
      severity: severityToDb(opened.severity),
      dueAt: opened.dueAt,
      createdAt: now,
      events: { create: event },
    },
  });
  return created.id;
}

/**
 * Different people who blocked the person within the window, counting blocks not yet
 * reviewed (on no case, or on a case still open for review).
 */
export async function recentBlockers(tx: Tx, blockedId: string, now: Date): Promise<number> {
  const rows = await tx.moderationBlockSignal.findMany({
    where: {
      blockedId,
      createdAt: { gte: repeatedBlocksSince(now) },
      OR: [{ caseId: null }, { case: { status: { in: JOINABLE_DB } } }],
    },
    distinct: ['blockerId'],
    select: { blockerId: true },
  });
  return rows.length;
}

async function raiseIfRepeated(
  tx: Tx,
  caseId: string,
  blockedId: string,
  now: Date,
): Promise<boolean> {
  const row = await tx.moderationCase.findUniqueOrThrow({
    where: { id: caseId },
    select: { reason: true, severity: true, dueAt: true, repeatedBlocksAt: true },
  });
  if (row.repeatedBlocksAt) return false;
  const blockers = await recentBlockers(tx, blockedId, now);
  if (!reachesRepeatedBlocks(blockers, false)) return false;
  const next = withRepeatedBlocks(snapshotOf(row), now);
  await tx.moderationCase.update({
    where: { id: caseId },
    data: {
      severity: severityToDb(next.severity),
      dueAt: next.dueAt,
      repeatedBlocksAt: now,
      events: {
        create: {
          kind: 'REPEATED_BLOCKS',
          byCandidate: false,
          note: `Blocked by ${blockers} different people within ${RULES.repeatedBlockDays} days.`,
          createdAt: now,
        },
      },
    },
  });
  return true;
}
