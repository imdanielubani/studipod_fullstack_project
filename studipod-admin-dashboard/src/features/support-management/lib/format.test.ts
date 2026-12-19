import { describe, expect, it } from 'vitest';

import { formatAgo, formatDuration, historyText, initialsOf } from './format';

const NOW = new Date('2026-12-19T12:00:00.000Z');
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();

describe('formatDuration', () => {
  it('reads minutes, hours and days', () => {
    expect(formatDuration(minutesAgo(0), NOW)).toBe('Just now');
    expect(formatDuration(minutesAgo(5), NOW)).toBe('5m');
    expect(formatDuration(minutesAgo(120), NOW)).toBe('2h');
    expect(formatDuration(minutesAgo(135), NOW)).toBe('2h 15m');
    expect(formatDuration(minutesAgo(60 * 24 * 3 + 240), NOW)).toBe('3d 4h');
  });

  it('says how long ago, then the day after a week', () => {
    expect(formatAgo(minutesAgo(90), NOW)).toBe('1h 30m ago');
    expect(formatAgo('2026-11-01T09:00:00.000Z', NOW)).toBe('1 Nov 2026');
  });
});

describe('initialsOf', () => {
  it('takes the first and last names', () => {
    expect(initialsOf('Grace Wanjiru')).toBe('GW');
    expect(initialsOf('Mary Jane Okafor')).toBe('MO');
    expect(initialsOf('Cher')).toBe('C');
    expect(initialsOf('  ')).toBe('?');
  });
});

describe('historyText', () => {
  const entry = (
    kind: Parameters<typeof historyText>[0]['kind'],
    from: string | null,
    to: string | null,
  ) => ({
    id: 'h',
    kind,
    actor: { kind: 'administrator' as const, name: 'Kemi Adeyemi' },
    from,
    to,
    createdAt: NOW.toISOString(),
  });

  it('describes changes in words with full names and labels', () => {
    expect(historyText(entry('assigned', null, 'Grace Okafor'))).toBe(
      'Kemi Adeyemi assigned it to Grace Okafor',
    );
    expect(historyText(entry('assigned', 'Grace Okafor', 'Daniel Ubani'))).toBe(
      'Kemi Adeyemi reassigned it from Grace Okafor to Daniel Ubani',
    );
    expect(historyText(entry('status', 'open', 'awaiting-candidate'))).toBe(
      'Kemi Adeyemi changed the status from Open to Pending on candidate',
    );
    expect(historyText(entry('topic', 'video', 'partners'))).toBe(
      'Kemi Adeyemi changed the category from Video to Study partners',
    );
    expect(historyText({ ...entry('reopened', null, null), actor: null })).toBe(
      'StudiPod reopened the ticket',
    );
  });
});
