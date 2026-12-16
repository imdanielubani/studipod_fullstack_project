import type { Prisma } from '../../database/prisma/generated/client';
import {
  isWithinScheduleWindow,
  nextFreeTime,
  scheduleWindow,
  sendingTime,
  takenTimes,
} from './announcement-schedule';

const at = (time: string) => new Date(`2026-12-16T${time}:00.000Z`);
const NOW = at('10:00');

describe('announcement schedule rules', () => {
  it('uses the start time, else the scheduled time, else the confirmation', () => {
    const base = { scheduledAt: null, startedAt: null, confirmedAt: at('09:00') };
    expect(sendingTime({ ...base, status: 'sent' })).toEqual(at('09:00'));
    expect(sendingTime({ ...base, status: 'sending', startedAt: at('09:30') })).toEqual(
      at('09:30'),
    );
    expect(sendingTime({ ...base, status: 'scheduled', scheduledAt: at('12:00') })).toEqual(
      at('12:00'),
    );
    expect(sendingTime({ ...base, status: 'cancelled', scheduledAt: at('12:00') })).toBeNull();
    expect(sendingTime({ ...base, status: 'awaiting-code' })).toBeNull();
  });

  it('allows a time 10 minutes or more from every other sending time', () => {
    expect(nextFreeTime([], NOW)).toBeNull();
    expect(nextFreeTime([at('09:50'), at('10:10')], NOW)).toBeNull();
    expect(nextFreeTime([at('09:55')], NOW)).toEqual(at('10:05'));
    // A scheduled one 5 minutes ahead blocks "send now" too.
    expect(nextFreeTime([at('10:05')], NOW)).toEqual(at('10:15'));
  });

  it('moves past a chain of clashes to the first free time', () => {
    expect(nextFreeTime([at('10:12'), at('09:58'), at('10:21')], NOW)).toEqual(at('10:31'));
  });

  it('schedules between 10 minutes and 30 days ahead', () => {
    const { earliest, latest } = scheduleWindow(NOW);
    expect(earliest).toEqual(at('10:10'));
    expect(latest.toISOString()).toBe('2027-01-15T10:00:00.000Z');
    expect(isWithinScheduleWindow(at('10:09'), NOW)).toBe(false);
    expect(isWithinScheduleWindow(at('10:10'), NOW)).toBe(true);
    expect(isWithinScheduleWindow(latest, NOW)).toBe(true);
    expect(isWithinScheduleWindow(new Date(latest.getTime() + 1), NOW)).toBe(false);
  });

  it('reads the other sending times from 10 minutes before', async () => {
    const findMany = jest.fn(() =>
      Promise.resolve([
        { status: 'scheduled', scheduledAt: at('10:20'), startedAt: null, confirmedAt: NOW },
        { status: 'sent', scheduledAt: null, startedAt: null, confirmedAt: at('09:55') },
      ]),
    );
    const client = { announcement: { findMany } } as unknown as Prisma.TransactionClient;
    expect(await takenTimes(client, NOW, { exceptId: 'a1' })).toEqual([at('10:20'), at('09:55')]);
    const where = (findMany.mock.calls[0] as unknown as [{ where: Record<string, unknown> }])[0]
      .where;
    expect(where.id).toEqual({ not: 'a1' });
    expect(where.OR).toHaveLength(3);

    await takenTimes(client, NOW, { startedOnly: true });
    const started = (findMany.mock.calls[1] as unknown as [{ where: { OR: unknown[] } }])[0].where;
    expect(started.OR).toHaveLength(2);
  });
});
