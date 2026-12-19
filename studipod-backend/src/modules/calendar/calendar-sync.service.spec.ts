import type { ConfigType } from '@nestjs/config';
import type { appConfig } from '../../config/app.config';
import type { PrismaService } from '../../database/prisma.service';
import type { CalendarProducer } from '../../queues/producers/calendar.producer';
import {
  CalendarConnectionBroken,
  type CalendarAccess,
  type ConnectionRef,
} from './calendar-access.service';
import type { CalendarProviders } from './calendar-providers';
import { CalendarSyncService } from './calendar-sync.service';
import { CalendarProviderError } from './providers/calendar-provider';

const START = new Date('2026-12-21T18:00:00.000Z');
const person = (userId: string, firstName: string) => ({
  userId,
  response: 'ACCEPTED',
  leftAt: null,
  user: { firstName, lastName: 'Okafor' },
});

function setup({ status = 'CONFIRMED', mapping = null as null | Record<string, string> } = {}) {
  const session = {
    id: 's1',
    title: 'Pharmacology practice',
    subject: 'Pharmacology',
    status,
    startsAt: START,
    endsAt: new Date(START.getTime() + 3_600_000),
    participants: [person('amara', 'Amara'), person('daniel', 'Daniel')],
  };
  const connections = [
    { id: 'c-amara', userId: 'amara', provider: 'GOOGLE', status: 'CONNECTED' },
    { id: 'c-daniel', userId: 'daniel', provider: 'MICROSOFT', status: 'CONNECTED' },
  ];
  const prisma = {
    studySession: { findUnique: jest.fn(() => Promise.resolve(session)) },
    calendarConnection: {
      findMany: jest.fn(() => Promise.resolve(connections)),
      updateMany: jest.fn(() => Promise.resolve({ count: 1 })),
    },
    calendarEvent: {
      findUnique: jest.fn(() => Promise.resolve(mapping)),
      upsert: jest.fn(() => Promise.resolve({})),
      deleteMany: jest.fn(() => Promise.resolve({ count: 1 })),
    },
    candidateOnboarding: {
      findMany: jest.fn(() =>
        Promise.resolve([{ userId: 'amara', answers: { location: { timezone: 'Africa/Lagos' } } }]),
      ),
    },
  };
  const client = {
    createEvent: jest.fn(() => Promise.resolve('evt-1')),
    updateEvent: jest.fn(() => Promise.resolve()),
    deleteEvent: jest.fn(() => Promise.resolve()),
  };
  const access = {
    withToken: jest.fn((_ref: ConnectionRef, call: (token: string) => Promise<unknown>) =>
      call('token'),
    ),
  };
  const service = new CalendarSyncService(
    { webappUrl: 'https://app.studipod.com' } as ConfigType<typeof appConfig>,
    prisma as unknown as PrismaService,
    { get: () => client } as unknown as CalendarProviders,
    access as unknown as CalendarAccess,
    { sessionChanged: jest.fn() } as unknown as CalendarProducer,
  );
  return { service, prisma, client, access };
}

describe('CalendarSyncService.syncSession', () => {
  it('adds a confirmed session to each booked-in person’s calendar in their time zone', async () => {
    const { service, client, prisma } = setup();
    await service.syncSession('s1');
    expect(client.createEvent).toHaveBeenCalledTimes(2);
    const calls = client.createEvent.mock.calls as unknown as [
      string,
      { title: string; timeZone: string | null },
    ][];
    expect(calls[0]?.[1]).toMatchObject({
      title: 'StudiPod session with Daniel Okafor',
      timeZone: 'Africa/Lagos',
    });
    expect(calls[1]?.[1]).toMatchObject({
      title: 'StudiPod session with Amara Okafor',
      timeZone: null,
    });
    expect(prisma.calendarEvent.upsert).toHaveBeenCalledTimes(2);
  });

  it('writes nothing when what was written hasn’t changed', async () => {
    const { service, client } = setup();
    await service.syncSession('s1');
    const written = (client.createEvent.mock.calls[0] as unknown as [string, { hash: string }])[1];
    const again = setup({
      mapping: { id: 'm1', providerEventId: 'evt-1', contentHash: written.hash },
    });
    await again.service.syncSession('s1');
    expect(again.client.updateEvent).toHaveBeenCalledTimes(1); // Daniel's hash differs
    expect(again.client.createEvent).not.toHaveBeenCalled();
  });

  it('removes a cancelled session and forgets the event', async () => {
    const { service, client, prisma } = setup({
      status: 'CANCELLED',
      mapping: { id: 'm1', providerEventId: 'evt-1', contentHash: 'x' },
    });
    await service.syncSession('s1');
    expect(client.deleteEvent).toHaveBeenCalledWith('token', 'evt-1');
    expect(prisma.calendarEvent.deleteMany).toHaveBeenCalledWith({ where: { id: 'm1' } });
  });

  it('adds it again when it was deleted in the calendar but the session is still on', async () => {
    const { service, client } = setup({
      mapping: { id: 'm1', providerEventId: 'evt-0', contentHash: 'old' },
    });
    client.updateEvent.mockRejectedValue(new CalendarProviderError('gone', '404'));
    await service.syncSession('s1');
    expect(client.createEvent).toHaveBeenCalledTimes(2);
  });

  it('finishes the other calendars, then throws so an outage is retried', async () => {
    const { service, client, access } = setup();
    client.createEvent.mockRejectedValueOnce(new CalendarProviderError('retry', '503'));
    await expect(service.syncSession('s1')).rejects.toMatchObject({ failure: 'retry' });
    expect(client.createEvent).toHaveBeenCalledTimes(2);
    expect(access.withToken).toHaveBeenCalledTimes(2);
  });

  it('skips a calendar that lost access without failing the job', async () => {
    const { service, access } = setup();
    access.withToken.mockRejectedValueOnce(new CalendarConnectionBroken('c-amara'));
    await expect(service.syncSession('s1')).resolves.toBeUndefined();
  });
});
