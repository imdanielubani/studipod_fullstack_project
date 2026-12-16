import {
  MODERATION_RULES as RULES,
  type CaseReason,
  type CaseStatus,
  type DecisionKind,
  type ReportReason,
  type Severity,
} from './moderation.constants';

// Pure rules for Moderation: severity, due times, which case a report joins, queue order,
// appeals and what a decision means for the person.

const SEVERITY_OF: Record<ReportReason, Severity> = {
  harassment: 'high',
  offensive: 'medium',
  fake: 'medium',
  other: 'medium',
  spam: 'low',
  noShow: 'low',
};

const RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

export function severityOf(reason: ReportReason): Severity {
  return SEVERITY_OF[reason];
}

/** The more serious of two severities. */
export function moreSevere(first: Severity, second: Severity): Severity {
  return RANK[first] <= RANK[second] ? first : second;
}

export function dueAt(severity: Severity, reportedAt: Date): Date {
  return new Date(reportedAt.getTime() + RULES.dueHours[severity] * RULES.hourMs);
}

export interface CaseSnapshot {
  readonly reason: CaseReason;
  readonly severity: Severity;
  readonly dueAt: Date;
}

/**
 * A new report joining a case: a more serious reason raises the severity (and becomes the
 * case reason), and the due time only ever moves earlier. A case only blocks brought in
 * takes the report's reason whatever it is.
 */
export function withReport(current: CaseSnapshot, reason: ReportReason, at: Date): CaseSnapshot {
  const severity = severityOf(reason);
  const raises = RANK[severity] < RANK[current.severity];
  const due = dueAt(severity, at);
  return {
    reason: raises || current.reason === 'blocked' ? reason : current.reason,
    severity: raises ? severity : current.severity,
    dueAt: due < current.dueAt ? due : current.dueAt,
  };
}

// Blocks. A block is a lower-priority signal than a report: low severity and due after low
// reports. Several different people blocking the same person raise the case to high.

/** A case a block opens: reason `blocked`, low, due after `blockDueHours`. */
export function blockCase(at: Date): CaseSnapshot {
  return {
    reason: 'blocked',
    severity: 'low',
    dueAt: new Date(at.getTime() + RULES.blockDueHours * RULES.hourMs),
  };
}

/** A block joining an open case changes nothing but, at most, an earlier due time. */
export function withBlock(current: CaseSnapshot, at: Date): CaseSnapshot {
  const due = blockCase(at).dueAt;
  return { ...current, dueAt: due < current.dueAt ? due : current.dueAt };
}

/** Since when blocks count towards repeated blocks. */
export function repeatedBlocksSince(at: Date): Date {
  return new Date(at.getTime() - RULES.repeatedBlockDays * RULES.dayMs);
}

/**
 * Whether this many different people blocking the person (within the window) raise the case.
 * A case is raised once.
 */
export function reachesRepeatedBlocks(blockers: number, alreadyRaised: boolean): boolean {
  return !alreadyRaised && blockers >= RULES.repeatedBlockPeople;
}

/** Repeated blocks: high, due within the high hours at the latest; the reason stays. */
export function withRepeatedBlocks(current: CaseSnapshot, at: Date): CaseSnapshot {
  const due = dueAt('high', at);
  return {
    reason: current.reason,
    severity: 'high',
    dueAt: due < current.dueAt ? due : current.dueAt,
  };
}

/** Statuses a new report can still join; decided or closed cases start a new case. */
export const JOINABLE_STATUSES: readonly CaseStatus[] = ['submitted', 'underReview', 'escalated'];
/** Everything not closed counts as open in the queue. */
export const OPEN_STATUSES: readonly CaseStatus[] = [
  'submitted',
  'underReview',
  'escalated',
  'decided',
];

export function isOverdue(status: CaseStatus, due: Date, now: Date): boolean {
  return status !== 'closed' && status !== 'decided' && now.getTime() > due.getTime();
}

export interface QueueEntry {
  readonly status: CaseStatus;
  readonly severity: Severity;
  readonly dueAt: Date;
  readonly createdAt: Date;
}

/** Queue order: overdue or escalated first, then severity, then the soonest due. */
export function compareQueue(now: Date) {
  return (a: QueueEntry, b: QueueEntry): number => {
    const urgent = (entry: QueueEntry) =>
      entry.status === 'escalated' || isOverdue(entry.status, entry.dueAt, now) ? 0 : 1;
    return (
      urgent(a) - urgent(b) ||
      RANK[a.severity] - RANK[b.severity] ||
      a.dueAt.getTime() - b.dueAt.getTime() ||
      a.createdAt.getTime() - b.createdAt.getTime()
    );
  };
}

/** Restrict, suspend and block are confirmed with an emailed code. */
export function needsCode(kind: DecisionKind): boolean {
  return kind === 'restrict' || kind === 'suspend' || kind === 'block';
}

export function appealBy(decidedAt: Date): Date {
  return new Date(decidedAt.getTime() + RULES.appealDays * RULES.dayMs);
}

export function restrictionEnd(decidedAt: Date, days: number): Date {
  return new Date(decidedAt.getTime() + days * RULES.dayMs);
}

export interface AppealableDecision {
  readonly kind: DecisionKind;
  readonly appealBy: Date;
  readonly reversedAt: Date | null;
  readonly hasAppeal: boolean;
}

/** Whether the person can still appeal: not a dismissal, in time, not reversed, not yet appealed. */
export function canAppeal(decision: AppealableDecision, now: Date): boolean {
  return (
    decision.kind !== 'dismiss' &&
    !decision.reversedAt &&
    !decision.hasAppeal &&
    now.getTime() <= decision.appealBy.getTime()
  );
}
