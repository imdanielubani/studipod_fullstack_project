import type { PrismaService } from '../../../database/prisma.service';
import type { RealtimePublisher } from '../../../websocket/realtime-publisher';
import { AdminAlerts } from './admin-alerts.service';
import type { AdminBell } from './admin-bell.service';

const AMARA = { firstName: 'Amara', lastName: 'Nwosu' };
const CHIDI = { firstName: 'Chidi', lastName: 'Okafor' };

function setup() {
  const prisma = {
    supportTicket: {
      findUnique: jest.fn((): Promise<unknown> =>
        Promise.resolve({ number: 42, subject: 'My call paused', user: AMARA }),
      ),
      count: jest.fn(() => Promise.resolve(3)),
    },
    administrator: { findUnique: jest.fn((): Promise<unknown> => Promise.resolve(CHIDI)) },
    moderationCase: {
      findUnique: jest.fn((): Promise<unknown> =>
        Promise.resolve({ number: 7, reason: 'SPAM', subject: CHIDI, _count: { reports: 2 } }),
      ),
    },
    groupReport: { findUnique: jest.fn((): Promise<unknown> => Promise.resolve(null)) },
    feedPost: {
      findUnique: jest.fn((): Promise<unknown> => Promise.resolve(null)),
      count: jest.fn(() => Promise.resolve(1)),
    },
    feedComment: {
      findUnique: jest.fn((): Promise<unknown> => Promise.resolve({ author: AMARA })),
      count: jest.fn(() => Promise.resolve(1)),
    },
    feedPhoto: { count: jest.fn(() => Promise.resolve(1)) },
    feedCollection: { findUnique: jest.fn(), count: jest.fn(() => Promise.resolve(0)) },
    feedStory: { findUnique: jest.fn(), count: jest.fn(() => Promise.resolve(2)) },
  };
  const bell = {
    notify: jest.fn(() => Promise.resolve(1)),
    notifyHolders: jest.fn(() => Promise.resolve(1)),
  };
  const realtime = { supportSummary: jest.fn(), feedSummary: jest.fn() };
  const alerts = new AdminAlerts(
    prisma as unknown as PrismaService,
    bell as unknown as AdminBell,
    realtime as unknown as RealtimePublisher,
  );
  return { alerts, prisma, bell, realtime };
}

describe('AdminAlerts', () => {
  it('tells ticket viewers about a new ticket with the candidate’s full name, then the count', async () => {
    const { alerts, bell, realtime } = setup();
    await alerts.ticketCreated('t-1');
    expect(bell.notifyHolders).toHaveBeenCalledWith('tickets.view', {
      type: 'support.ticket_created',
      title: 'New ticket from Amara Nwosu',
      body: 'TCK-42: My call paused',
      link: '/support/t-1',
    });
    expect(realtime.supportSummary).toHaveBeenCalledWith(3);
  });

  it('tells the agent about an assignment, but not when they assigned it to themselves', async () => {
    const { alerts, bell } = setup();
    await alerts.ticketAssigned('t-1', 'agent', 'agent');
    expect(bell.notify).not.toHaveBeenCalled();
    await alerts.ticketAssigned('t-1', 'agent', 'lead');
    expect(bell.notify).toHaveBeenCalledWith(['agent'], {
      type: 'support.ticket_assigned',
      title: 'TCK-42 was assigned to you',
      body: 'Chidi Okafor assigned you: My call paused',
      link: '/support/t-1',
    });
  });

  it('names the reported person, the reason and the number of reports', async () => {
    const { alerts, bell } = setup();
    await alerts.moderationReported('case-1');
    expect(bell.notifyHolders).toHaveBeenCalledWith('moderation.view', {
      type: 'moderation.report',
      title: 'New report about Chidi Okafor',
      body: 'Case 7: Spam · 2 reports',
      link: '/moderation/case-1',
    });
    await alerts.moderationReported('case-1', 'block');
    expect(bell.notifyHolders).toHaveBeenLastCalledWith(
      'moderation.view',
      expect.objectContaining({ type: 'moderation.block', title: 'Chidi Okafor was blocked' }),
    );
  });

  it('links a comment report to its comment and refreshes the Feed count', async () => {
    const { alerts, bell, realtime } = setup();
    await alerts.feedReported({ type: 'comment', id: 'c-1' }, 'Spam or advertising');
    expect(bell.notifyHolders).toHaveBeenCalledWith('feed.view', {
      type: 'feed.report',
      title: 'New report on a comment by Amara Nwosu',
      body: 'Spam or advertising',
      link: '/feed/comments/c-1',
    });
    expect(realtime.feedSummary).toHaveBeenCalledWith(5);
  });

  it('says nothing about items that are gone, but still refreshes the count', async () => {
    const { alerts, bell, realtime } = setup();
    await alerts.feedReported({ type: 'post', id: 'gone' }, 'Spam');
    await alerts.groupReported('gone');
    expect(bell.notifyHolders).not.toHaveBeenCalled();
    expect(realtime.feedSummary).toHaveBeenCalled();
  });

  it('never fails the caller', async () => {
    const { alerts, prisma, realtime } = setup();
    prisma.supportTicket.findUnique.mockRejectedValueOnce(new Error('down'));
    prisma.supportTicket.count.mockRejectedValueOnce(new Error('down'));
    await expect(alerts.ticketCreated('t-1')).resolves.toBeUndefined();
    expect(realtime.supportSummary).not.toHaveBeenCalled();
  });
});
