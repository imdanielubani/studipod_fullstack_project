import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { AdminAlerts } from '../../src/modules/admin/bell/admin-alerts.service';
import { AdminBell } from '../../src/modules/admin/bell/admin-bell.service';
import { RealtimePublisher } from '../../src/websocket/realtime-publisher';
import { adminWith, caller, data, errorOf, roleWith } from './support/admin-team-helpers';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

jest.setTimeout(120_000);

let t: TestApp;

interface Notice {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
}

interface NoticePage {
  items: Notice[];
  unreadCount: number;
  nextCursor: string | null;
}

beforeAll(async () => {
  t = await createTestApp();
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
  jest.restoreAllMocks();
});

describe('Admin header bell', () => {
  it('lists my notices newest first, pages them and counts the unread ones', async () => {
    const call = caller(t);
    const ada = await adminWith(t, 'ada@studipod.com', 'Ada', 'Lovelace');
    const grace = await adminWith(t, 'grace@studipod.com', 'Grace', 'Hopper');
    const bell = t.app.get(AdminBell);
    for (const title of ['First', 'Second', 'Third']) {
      await bell.notify([ada.id], { type: 'resource.added', title, link: '/resources' });
    }
    await bell.notify([grace.id], { type: 'resource.added', title: 'Only Grace' });

    const first = data<NoticePage>(await call('GET', '/admin/notifications?limit=2', ada.token));
    expect(first.items.map((item) => item.title)).toEqual(['Third', 'Second']);
    expect(first.unreadCount).toBe(3);
    expect(first.nextCursor).toBe(first.items[1]?.id);
    const second = data<NoticePage>(
      await call('GET', `/admin/notifications?limit=2&before=${first.nextCursor}`, ada.token),
    );
    expect(second.items.map((item) => item.title)).toEqual(['First']);
    expect(second.nextCursor).toBeNull();
    expect(
      data<NoticePage>(await call('GET', '/admin/notifications', grace.token)).items.map(
        (item) => item.title,
      ),
    ).toEqual(['Only Grace']);
  });

  it('marks one or all read, only my own, and sends the new count live', async () => {
    const call = caller(t);
    const ada = await adminWith(t, 'ada@studipod.com', 'Ada', 'Lovelace');
    const grace = await adminWith(t, 'grace@studipod.com', 'Grace', 'Hopper');
    const read = jest.spyOn(t.app.get(RealtimePublisher), 'adminNotificationRead');
    const bell = t.app.get(AdminBell);
    await bell.notify([ada.id], { type: 't', title: 'One' });
    await bell.notify([ada.id], { type: 't', title: 'Two' });
    await bell.notify([grace.id], { type: 't', title: 'Grace' });
    const [newest] = data<NoticePage>(await call('GET', '/admin/notifications', ada.token)).items;
    const graceNotice = data<NoticePage>(await call('GET', '/admin/notifications', grace.token))
      .items[0];

    const marked = await call('POST', `/admin/notifications/${newest?.id}/read`, ada.token);
    expect(marked.statusCode).toBe(200);
    expect(data<{ unreadCount: number }>(marked).unreadCount).toBe(1);
    expect(read).toHaveBeenCalledWith(ada.id, 1);
    // Marking it again changes nothing.
    expect(
      data<{ unreadCount: number }>(
        await call('POST', `/admin/notifications/${newest?.id}/read`, ada.token),
      ).unreadCount,
    ).toBe(1);

    const notMine = await call('POST', `/admin/notifications/${graceNotice?.id}/read`, ada.token);
    expect(notMine.statusCode).toBe(404);
    expect(errorOf(notMine).code).toBe('admin_notifications.not_found');
    const badId = await call('POST', '/admin/notifications/not-a-uuid/read', ada.token);
    expect(badId.statusCode).toBe(400);

    const all = await call('POST', '/admin/notifications/read-all', ada.token);
    expect(data<{ unreadCount: number }>(all).unreadCount).toBe(0);
    expect(read).toHaveBeenLastCalledWith(ada.id, 0);
    expect(
      data<NoticePage>(await call('GET', '/admin/notifications', grace.token)).unreadCount,
    ).toBe(1);
  });

  it('raises notices for holders of a permission with an admin-notifications:new event', async () => {
    await roleWith(t, 'resource-viewer', ['resources.view']);
    await roleWith(t, 'feed-only', ['feed.view']);
    const viewer = await adminWith(t, 'viewer@studipod.com', 'Grace', 'Hopper', [
      'resource-viewer',
    ]);
    const outsider = await adminWith(t, 'outsider@studipod.com', 'Alan', 'Turing', ['feed-only']);
    const superAdmin = await adminWith(t, 'ada@studipod.com', 'Ada', 'Lovelace');
    const created = jest.spyOn(t.app.get(RealtimePublisher), 'adminNotificationCreated');

    const sent = await t.app.get(AdminBell).notifyHolders('resources.view', {
      type: 'resource.added',
      title: 'New resource from Amara Nwosu',
      link: '/resources/abc',
    });
    expect(sent).toBe(2);
    const targets = created.mock.calls.map(([adminId]) => adminId).sort();
    expect(targets).toEqual([viewer.id, superAdmin.id].sort());
    expect(targets).not.toContain(outsider.id);
  });

  it('needs an administrator session', async () => {
    const call = caller(t);
    expect((await call('GET', '/admin/notifications')).statusCode).toBe(401);
    expect((await call('POST', '/admin/notifications/read-all')).statusCode).toBe(401);
  });
});

describe('Notices for new tickets and reports', () => {
  const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };

  async function candidate(firstName: string, lastName: string) {
    const user = await t.prisma.user.create({
      data: {
        email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
        firstName,
        lastName,
        emailVerifiedAt: new Date(),
      },
    });
    const session = await t.app
      .get(CandidateSessionService)
      .start(user, CONTEXT, { persistent: true });
    return { id: user.id, token: session.view.accessToken };
  }

  const asCandidate = (token: string, url: string, payload: Record<string, unknown>) =>
    t.app.inject({
      method: 'POST',
      url: `/api/v1${url}`,
      headers: { origin: WEBAPP_ORIGIN, authorization: `Bearer ${token}` },
      payload,
    });

  const bellOf = async (token: string) =>
    data<NoticePage>(await caller(t)('GET', '/admin/notifications', token)).items;

  it('tells ticket viewers about a new ticket, the agent about an assignment, and updates the Support count', async () => {
    await roleWith(t, 'support-viewer', ['tickets.view', 'tickets.reply']);
    await roleWith(t, 'feed-only', ['feed.view']);
    const agent = await adminWith(t, 'agent@studipod.com', 'Grace', 'Hopper', ['support-viewer']);
    const outsider = await adminWith(t, 'outsider@studipod.com', 'Alan', 'Turing', ['feed-only']);
    const ada = await adminWith(t, 'ada@studipod.com', 'Ada', 'Lovelace');
    const summary = jest.spyOn(t.app.get(RealtimePublisher), 'supportSummary');
    const amara = await candidate('Amara', 'Nwosu');

    const created = await asCandidate(amara.token, '/support/tickets', {
      topic: 'video',
      subject: 'My call paused',
      message: 'It paused after 18 minutes.',
      includeDeviceDetails: false,
    });
    expect(created.statusCode).toBe(201);
    const ticketId = created.json<{ data: { id: string } }>().data.id;
    const [notice] = await bellOf(agent.token);
    expect(notice).toMatchObject({
      type: 'support.ticket_created',
      title: 'New ticket from Amara Nwosu',
      link: `/support/${ticketId}`,
    });
    expect(notice?.body).toMatch(/^TCK-\d+: My call paused$/);
    expect(await bellOf(outsider.token)).toEqual([]);
    expect(summary).toHaveBeenLastCalledWith(1);

    const assigned = await caller(t)(
      'POST',
      `/admin/support/tickets/${ticketId}/assign`,
      ada.token,
      {
        administratorId: agent.id,
      },
    );
    expect(assigned.statusCode).toBe(200);
    const agentBell = await bellOf(agent.token);
    expect(agentBell[0]).toMatchObject({
      type: 'support.ticket_assigned',
      body: 'Ada Lovelace assigned you: My call paused',
    });
    // Assigned tickets no longer wait in the Support badge.
    expect(summary).toHaveBeenLastCalledWith(0);
    // One notice per ticket for each viewer: the new ticket and the assignment only.
    expect(agentBell).toHaveLength(2);
  });

  it('tells moderators about a new report, naming the reported person, never the reporter', async () => {
    await roleWith(t, 'moderation-viewer', ['moderation.view']);
    const moderator = await adminWith(t, 'mod@studipod.com', 'Grace', 'Hopper', [
      'moderation-viewer',
    ]);
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const report = await asCandidate(amara.token, '/partners/reports', {
      userId: chidi.id,
      reason: 'no-show',
      details: 'Missed three sessions.',
      alsoBlock: false,
    });
    expect(report.statusCode).toBe(204);
    const caseId = (await t.prisma.moderationCase.findFirstOrThrow()).id;
    const [notice] = await bellOf(moderator.token);
    expect(notice).toMatchObject({
      type: 'moderation.report',
      title: 'New report about Chidi Okafor',
      link: `/moderation/${caseId}`,
    });
    expect(notice?.body).toContain('Did not show up');
    expect(`${notice?.title} ${notice?.body}`).not.toContain('Amara');
  });

  it('tells group viewers about a group report and feed viewers about a feed report', async () => {
    await roleWith(t, 'groups-viewer', ['groups.view']);
    await roleWith(t, 'feed-viewer', ['feed.view']);
    const groupsAdmin = await adminWith(t, 'groups@studipod.com', 'Grace', 'Hopper', [
      'groups-viewer',
    ]);
    const feedAdmin = await adminWith(t, 'feed@studipod.com', 'Alan', 'Turing', ['feed-viewer']);
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const alerts = t.app.get(AdminAlerts);
    const feedSummary = jest.spyOn(t.app.get(RealtimePublisher), 'feedSummary');

    const group = await t.prisma.studyGroup.create({
      data: { name: 'Final FRCA, Sep 2027', visibility: 'OPEN', createdById: chidi.id },
    });
    const groupReport = await t.prisma.groupReport.create({
      data: { groupId: group.id, reporterId: amara.id, reason: 'SPAM' },
    });
    await alerts.groupReported(groupReport.id);
    expect((await bellOf(groupsAdmin.token))[0]).toMatchObject({
      type: 'groups.report',
      title: 'New report about the group Final FRCA, Sep 2027',
      body: 'Spam',
      link: `/groups/${group.id}`,
    });

    const post = await t.prisma.feedPost.create({
      data: { kind: 'REEL', authorId: chidi.id, text: 'Airway tips' },
    });
    await alerts.feedReported({ type: 'post', id: post.id }, 'Spam or misleading');
    expect((await bellOf(feedAdmin.token))[0]).toMatchObject({
      type: 'feed.report',
      title: 'New report on a reel by Chidi Okafor',
      body: 'Spam or misleading',
      link: `/feed/reels/${post.id}`,
    });
    expect(feedSummary).toHaveBeenCalled();
    expect(await bellOf(groupsAdmin.token)).toHaveLength(1);
  });
});
