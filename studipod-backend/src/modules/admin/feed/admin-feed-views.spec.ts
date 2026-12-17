import {
  accessStatus,
  commentStatus,
  contentStatus,
  historyOf,
  photoStatus,
  reportView,
  sharedWithOf,
  withoutOwnReports,
  UNKNOWN_PERSON,
} from './admin-feed-views';
import {
  DECISIONS_FOR,
  decisionLabel,
  formatDuration,
  itemNumber,
  numberIn,
} from './admin-feed.constants';

const at = (iso: string) => new Date(iso);
const report = (
  createdAt: string,
  reason: string,
  resolvedAt: string | null = null,
  note = '',
) => ({
  createdAt: at(createdAt),
  reason,
  note: note || null,
  resolvedAt: resolvedAt ? at(resolvedAt) : null,
});

describe('reportView', () => {
  it('is null without reports', () => {
    expect(reportView([])).toBeNull();
  });

  it('takes the most common open reason, and is due 4 hours after the first open report', () => {
    const view = reportView([
      report('2026-12-17T08:00:00.000Z', 'Spam', '2026-12-17T09:00:00.000Z'),
      report('2026-12-17T10:00:00.000Z', 'Exam answers', null, 'Live paper'),
      report('2026-12-17T11:00:00.000Z', 'Exam answers', null, 'Same again'),
      report('2026-12-17T12:00:00.000Z', 'Harassment'),
    ]);
    expect(view).toEqual({
      reason: 'Exam answers',
      firstAt: '2026-12-17T10:00:00.000Z',
      dueAt: '2026-12-17T14:00:00.000Z',
      notes: ['Same again', 'Live paper'],
    });
  });

  it('uses every report once they are all handled', () => {
    const view = reportView([
      report('2026-12-17T08:00:00.000Z', 'Spam', '2026-12-17T09:00:00.000Z'),
    ]);
    expect(view?.reason).toBe('Spam');
    expect(view?.firstAt).toBe('2026-12-17T08:00:00.000Z');
  });
});

describe('statuses', () => {
  const open = [report('2026-12-17T08:00:00.000Z', 'Spam')];
  const handled = [report('2026-12-17T08:00:00.000Z', 'Spam', '2026-12-17T09:00:00.000Z')];

  it('shows live items with open reports as reported', () => {
    expect(contentStatus({ status: 'LIVE', reports: open })).toBe('reported');
    expect(contentStatus({ status: 'LIVE', reports: handled })).toBe('live');
    expect(contentStatus({ status: 'HELD', reports: open })).toBe('held');
    expect(contentStatus({ status: 'HIDDEN', reports: open })).toBe('hidden');
    expect(contentStatus({ status: 'REMOVED', reports: [] })).toBe('removed');
    expect(commentStatus({ status: 'LIVE', reports: open })).toBe('reported');
    expect(commentStatus({ status: 'REMOVED', reports: open })).toBe('removed');
    expect(photoStatus({ status: 'HELD', reports: [] })).toBe('held');
    expect(photoStatus({ status: 'LIVE', reports: open })).toBe('reported');
  });

  it('tells paused, ended and restored early apart', () => {
    const now = at('2026-12-17T12:00:00.000Z');
    expect(accessStatus({ until: at('2026-12-20T00:00:00.000Z'), endedAt: null }, now)).toBe(
      'paused',
    );
    expect(accessStatus({ until: at('2026-12-16T00:00:00.000Z'), endedAt: null }, now)).toBe(
      'ended',
    );
    expect(
      accessStatus(
        { until: at('2026-12-20T00:00:00.000Z'), endedAt: at('2026-12-17T10:00:00Z') },
        now,
      ),
    ).toBe('restoredEarly');
  });

  it('shows the exam it was shared with, or Everyone', () => {
    expect(sharedWithOf('EXAM', { name: 'Final FRCA' })).toBe('Final FRCA');
    expect(sharedWithOf('EVERYONE', null)).toBe('Everyone');
    expect(sharedWithOf('EXAM', null)).toBe('Everyone');
  });

  it('leaves the item’s own reports out of earlier reports, never below zero', () => {
    expect(withoutOwnReports({ ...UNKNOWN_PERSON, earlierReports: 5 }, 2).earlierReports).toBe(3);
    expect(withoutOwnReports({ ...UNKNOWN_PERSON, earlierReports: 1 }, 3).earlierReports).toBe(0);
  });
});

describe('historyOf', () => {
  const admin = { id: 'a', firstName: 'Daniel', lastName: 'Ubani' };

  it('starts with sharing, adds the reports, then every action in time order', () => {
    const lines = historyOf(
      'Post',
      { at: at('2026-12-17T08:00:00.000Z'), wasHeld: false },
      [report('2026-12-17T09:00:00.000Z', 'Spam'), report('2026-12-17T09:30:00.000Z', 'Spam')],
      [
        {
          createdAt: at('2026-12-17T10:00:00.000Z'),
          historyWord: 'Hidden',
          historyDetail: 'Spam links.',
          reason: 'Spam links.',
          administrator: admin,
        },
        {
          createdAt: at('2026-12-17T11:00:00.000Z'),
          historyWord: null,
          historyDetail: null,
          reason: 'not shown',
          administrator: admin,
        },
        {
          createdAt: at('2026-12-17T12:00:00.000Z'),
          historyWord: 'Comments turned off',
          historyDetail: null,
          reason: '',
          administrator: null,
        },
      ],
    );
    expect(lines.map((line) => line.title)).toEqual([
      'Post shared',
      'Reported by 2 people',
      'Hidden by Daniel Ubani',
      'Comments turned off by StudiPod',
    ]);
    expect(lines[3]?.detail).toBe('No reason needed.');
  });

  it('says a first post was held', () => {
    const [first] = historyOf(
      'Reel',
      { at: at('2026-12-17T08:00:00.000Z'), wasHeld: true },
      [],
      [],
    );
    expect(first?.title).toBe('Reel held for review');
  });
});

describe('numbers, durations and decisions', () => {
  it('reads POST-3121, "post 3121" and 3121 as 3121', () => {
    expect(numberIn('POST-3121')).toBe(3121);
    expect(numberIn('comment 8841')).toBe(8841);
    expect(numberIn('3121')).toBe(3121);
    expect(numberIn('Sarah')).toBeNull();
    expect(itemNumber('PHOTO', 5530)).toBe('PHOTO-5530');
  });

  it('formats reel lengths', () => {
    expect(formatDuration(58)).toBe('0:58');
    expect(formatDuration(3900)).toBe('1:05:00');
    expect(formatDuration(null)).toBeNull();
  });

  it('labels decisions and offers each kind of item its own', () => {
    expect(decisionLabel('removeAndPause', 'post')).toBe(
      'Remove post and pause posting for 7 days',
    );
    expect(decisionLabel('dismiss', 'photo')).toBe('Dismiss reports');
    expect(DECISIONS_FOR.photo).toEqual(['remove', 'dismiss']);
    expect(DECISIONS_FOR.comment).not.toContain('hide');
  });
});
