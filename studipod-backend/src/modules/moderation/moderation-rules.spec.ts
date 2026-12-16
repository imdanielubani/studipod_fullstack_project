import { caseNumber, fromDbEnum, toDbEnum, appealNumber } from './moderation.constants';
import {
  appealBy,
  blockCase,
  canAppeal,
  compareQueue,
  dueAt,
  isOverdue,
  moreSevere,
  needsCode,
  reachesRepeatedBlocks,
  repeatedBlocksSince,
  restrictionEnd,
  severityOf,
  withBlock,
  withRepeatedBlocks,
  withReport,
  type QueueEntry,
} from './moderation-rules';

const AT = new Date('2026-12-12T07:31:00.000Z');
const HOUR = 3_600_000;

describe('severity and due times', () => {
  it('grades each reason', () => {
    expect(severityOf('harassment')).toBe('high');
    expect(severityOf('offensive')).toBe('medium');
    expect(severityOf('fake')).toBe('medium');
    expect(severityOf('other')).toBe('medium');
    expect(severityOf('spam')).toBe('low');
    expect(severityOf('noShow')).toBe('low');
    expect(moreSevere('low', 'high')).toBe('high');
    expect(moreSevere('medium', 'medium')).toBe('medium');
  });

  it('is due 4, 24 or 48 hours after the report', () => {
    expect(dueAt('high', AT).getTime() - AT.getTime()).toBe(4 * HOUR);
    expect(dueAt('medium', AT).getTime() - AT.getTime()).toBe(24 * HOUR);
    expect(dueAt('low', AT).getTime() - AT.getTime()).toBe(48 * HOUR);
  });
});

describe('a report joining a case', () => {
  const spam = { reason: 'spam' as const, severity: 'low' as const, dueAt: dueAt('low', AT) };

  it('raises the severity and pulls the due time earlier for a more serious reason', () => {
    const later = new Date(AT.getTime() + HOUR);
    const next = withReport(spam, 'harassment', later);
    expect(next).toEqual({
      reason: 'harassment',
      severity: 'high',
      dueAt: new Date(later.getTime() + 4 * HOUR),
    });
  });

  it('keeps the reason, severity and due time for a less serious one', () => {
    const high = {
      reason: 'harassment' as const,
      severity: 'high' as const,
      dueAt: dueAt('high', AT),
    };
    expect(withReport(high, 'spam', new Date(AT.getTime() + HOUR))).toEqual(high);
  });

  it('never pushes the due time later at the same severity', () => {
    const later = new Date(AT.getTime() + 10 * HOUR);
    expect(withReport(spam, 'noShow', later).dueAt).toEqual(spam.dueAt);
  });
});

describe('blocks', () => {
  it('open a low "blocked" case due 72 hours later, after low reports', () => {
    const opened = blockCase(AT);
    expect(opened).toEqual({
      reason: 'blocked',
      severity: 'low',
      dueAt: new Date(AT.getTime() + 72 * HOUR),
    });
    expect(opened.dueAt.getTime()).toBeGreaterThan(dueAt('low', AT).getTime());
  });

  it('joining a case change nothing but an earlier due time', () => {
    const high = {
      reason: 'harassment' as const,
      severity: 'high' as const,
      dueAt: dueAt('high', AT),
    };
    expect(withBlock(high, AT)).toEqual(high);
    const far = { ...high, dueAt: new Date(AT.getTime() + 100 * HOUR) };
    expect(withBlock(far, AT).dueAt).toEqual(new Date(AT.getTime() + 72 * HOUR));
  });

  it('give way to the first report’s reason, even at the same severity', () => {
    const later = new Date(AT.getTime() + HOUR);
    expect(withReport(blockCase(AT), 'spam', later)).toEqual({
      reason: 'spam',
      severity: 'low',
      dueAt: new Date(later.getTime() + 48 * HOUR),
    });
    expect(withReport(blockCase(AT), 'harassment', later).severity).toBe('high');
  });

  it('raise the case at 3 different people, once', () => {
    expect(reachesRepeatedBlocks(2, false)).toBe(false);
    expect(reachesRepeatedBlocks(3, false)).toBe(true);
    expect(reachesRepeatedBlocks(5, true)).toBe(false);
    expect(repeatedBlocksSince(AT)).toEqual(new Date(AT.getTime() - 30 * 24 * HOUR));
  });

  it('repeated blocks make it high and due within 4 hours, keeping the reason', () => {
    expect(withRepeatedBlocks(blockCase(AT), AT)).toEqual({
      reason: 'blocked',
      severity: 'high',
      dueAt: new Date(AT.getTime() + 4 * HOUR),
    });
    const soon = {
      reason: 'spam' as const,
      severity: 'low' as const,
      dueAt: new Date(AT.getTime() + HOUR),
    };
    expect(withRepeatedBlocks(soon, AT)).toEqual({ ...soon, severity: 'high' });
  });
});

describe('queue', () => {
  const now = new Date(AT.getTime() + 5 * HOUR);
  const entry = (changes: Partial<QueueEntry>): QueueEntry => ({
    status: 'submitted',
    severity: 'medium',
    dueAt: new Date(AT.getTime() + 24 * HOUR),
    createdAt: AT,
    ...changes,
  });

  it('counts only open, undecided cases past their due time as overdue', () => {
    expect(isOverdue('submitted', dueAt('high', AT), now)).toBe(true);
    expect(isOverdue('underReview', dueAt('medium', AT), now)).toBe(false);
    expect(isOverdue('decided', dueAt('high', AT), now)).toBe(false);
    expect(isOverdue('closed', dueAt('high', AT), now)).toBe(false);
  });

  it('puts escalated and overdue first, then severity, then the soonest due', () => {
    const low = entry({ severity: 'low', dueAt: new Date(AT.getTime() + 48 * HOUR) });
    const high = entry({ severity: 'high', dueAt: new Date(AT.getTime() + 6 * HOUR) });
    const overdue = entry({ severity: 'low', dueAt: new Date(AT.getTime() + HOUR) });
    const escalated = entry({ status: 'escalated', severity: 'medium' });
    const mediumSoon = entry({ dueAt: new Date(AT.getTime() + 7 * HOUR) });
    const sorted = [low, mediumSoon, high, escalated, overdue].sort(compareQueue(now));
    expect(sorted).toEqual([escalated, overdue, high, mediumSoon, low]);
  });
});

describe('decisions and appeals', () => {
  it('asks for a code only for restrict, suspend and block', () => {
    expect(needsCode('dismiss')).toBe(false);
    expect(needsCode('warn')).toBe(false);
    expect(needsCode('restrict')).toBe(true);
    expect(needsCode('suspend')).toBe(true);
    expect(needsCode('block')).toBe(true);
  });

  it('allows an appeal for 14 days, once, unless dismissed or already reversed', () => {
    const by = appealBy(AT);
    expect(by.getTime() - AT.getTime()).toBe(14 * 24 * HOUR);
    const decision = { kind: 'warn' as const, appealBy: by, reversedAt: null, hasAppeal: false };
    expect(canAppeal(decision, AT)).toBe(true);
    expect(canAppeal(decision, new Date(by.getTime() + 1))).toBe(false);
    expect(canAppeal({ ...decision, hasAppeal: true }, AT)).toBe(false);
    expect(canAppeal({ ...decision, reversedAt: AT }, AT)).toBe(false);
    expect(canAppeal({ ...decision, kind: 'dismiss' }, AT)).toBe(false);
  });

  it('ends a restriction after the chosen days', () => {
    expect(restrictionEnd(AT, 7).getTime() - AT.getTime()).toBe(7 * 24 * HOUR);
  });
});

describe('names', () => {
  it('formats numbers and enum values', () => {
    expect(caseNumber(2059)).toBe('RPT-2059');
    expect(appealNumber(101)).toBe('APL-101');
    expect(fromDbEnum('UNDER_REVIEW')).toBe('underReview');
    expect(fromDbEnum('NO_SHOW')).toBe('noShow');
    expect(toDbEnum('noShow')).toBe('NO_SHOW');
    expect(toDbEnum('reportAdded')).toBe('REPORT_ADDED');
  });
});
