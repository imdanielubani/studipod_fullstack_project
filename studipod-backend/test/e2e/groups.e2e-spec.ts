import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { AccountErasureService } from '../../src/modules/users/account-erasure.service';
import { RealtimePublisher } from '../../src/websocket/realtime-publisher';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  TEST_MEDIA_URL,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';
import { givePlus } from './support/billing-helpers';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const SUPER = 'grace.hopper@studipod.com';
const VIEWER = 'dorothy.vaughan@studipod.com';
const PASSWORD = 'violet-harbour-lantern-92';
const FRCA = 'gb-final-frca';
const PRIMARY = 'gb-primary-frca';
const REASON = 'Repeated spam in the group chat.';

jest.setTimeout(180_000);

let t: TestApp;
let candidateSessions: CandidateSessionService;

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
function call(
  method: Method,
  path: string,
  token?: string,
  body?: object,
  origin = WEBAPP_ORIGIN,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
  });
}
const dash = (method: Method, path: string, token?: string, body?: object) =>
  call(method, path, token, body, DASHBOARD_ORIGIN);
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{
    error: { code: string; meta?: Record<string, unknown>; details?: { field: string }[] };
  }>().error;

interface Person {
  id: string;
  token: string;
}

interface GroupDetail {
  id: string;
  name: string;
  initials: string;
  visibility: string;
  status: string;
  memberCount: number;
  isFull: boolean;
  myRole: string | null;
  conversationId: string | null;
  exam: { id: string; name: string } | null;
  owner: { id: string; fullName: string } | null;
  members: { id: string; fullName: string; role: string; isMe: boolean }[];
  myInvitationId: string | null;
  pendingInvitations: { id: string; invitee: { id: string } }[];
  can: Record<string, boolean>;
}

interface Conversation {
  id: string;
  kind: string;
  partner: { id: string } | null;
  group: { id: string; name: string; memberCount: number; myRole: string; status: string } | null;
  lastMessage: {
    text: string | null;
    status: string | null;
    sender: { fullName: string; role: string | null } | null;
  } | null;
  unreadCount: number;
  canMessage: boolean;
  cantMessageReason: string | null;
}

interface Message {
  id: string;
  fromMe: boolean;
  text: string | null;
  status: string | null;
  sender: { id: string; fullName: string; initials: string; role: string | null } | null;
  replyTo: { sender: { fullName: string } | null } | null;
}

interface CandidateOptions {
  plan?: 'FREE' | 'PLUS';
  verified?: boolean;
  exams?: string[];
}

async function candidate(
  firstName: string,
  lastName: string,
  options: CandidateOptions = {},
): Promise<Person> {
  const user = await t.prisma.user.create({
    data: {
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
      firstName,
      lastName,
      emailVerifiedAt: options.verified === false ? null : new Date(),
      plan: 'FREE',
    },
  });
  if (options.plan === 'PLUS') await givePlus(t.prisma, user.id);
  if (options.exams) {
    await t.prisma.candidateOnboarding.create({
      data: {
        userId: user.id,
        answers: { exam: { exams: options.exams.map((examId) => ({ examId, month: null })) } },
        completedSteps: ['exam'],
        answeredSteps: ['exam'],
      },
    });
  }
  const token = (await candidateSessions.start(user, CONTEXT, { persistent: true })).view
    .accessToken;
  return { id: user.id, token };
}

async function partners(first: Person, second: Person): Promise<void> {
  const [userAId, userBId] = first.id < second.id ? [first.id, second.id] : [second.id, first.id];
  await t.prisma.partnership.create({ data: { userAId, userBId } });
}

async function createGroup(owner: Person, body: object = {}): Promise<GroupDetail> {
  const response = await call('POST', '/groups', owner.token, {
    name: 'Final FRCA, Sep 2027',
    visibility: 'open',
    examId: FRCA,
    ...body,
  });
  expect(response.statusCode).toBe(201);
  return data<GroupDetail>(response);
}

async function join(person: Person, groupId: string): Promise<LightMyRequestResponse> {
  return call('POST', `/groups/${groupId}/join`, person.token);
}

async function send(from: Person, conversationId: string, text: string): Promise<Message> {
  const response = await call(
    'POST',
    `/messages/conversations/${conversationId}/messages`,
    from.token,
    {
      text,
    },
  );
  expect(response.statusCode).toBe(201);
  return data<Message>(response);
}

const conversations = async (person: Person, filter = 'all') =>
  data<{ items: Conversation[] }>(
    await call('GET', `/messages/conversations?filter=${filter}`, person.token),
  ).items;

async function signIn(email: string): Promise<string> {
  const challenge = await dash('POST', '/admin/auth/sign-in', undefined, {
    email,
    password: PASSWORD,
  });
  const verified = await dash('POST', '/admin/auth/sign-in/verify', undefined, {
    challengeId: data<{ challengeId: string }>(challenge).challengeId,
    code: t.email.lastCodeFor(email),
  });
  return data<{ accessToken: string }>(verified).accessToken;
}

async function admin(email: string, firstName: string, lastName: string, roles?: string[]) {
  await seedAdministrator(t, {
    email,
    password: PASSWORD,
    firstName,
    lastName,
    ...(roles ? { roles } : {}),
  });
  return signIn(email);
}

async function roleWith(key: string, permissions: string[]): Promise<string> {
  const role = await t.prisma.role.upsert({
    where: { key },
    create: { key, name: key, description: 'Test' },
    update: {},
  });
  await t.prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
  const found = await t.prisma.permission.findMany({ where: { key: { in: permissions } } });
  await t.prisma.rolePermission.createMany({
    data: found.map((p) => ({ roleId: role.id, permissionId: p.id })),
  });
  return role.key;
}

beforeAll(async () => {
  t = await createTestApp();
  candidateSessions = t.app.get(CandidateSessionService);
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
});

describe('Groups: creating', () => {
  it('needs a candidate access token', async () => {
    expect((await call('GET', '/groups')).statusCode).toBe(401);
    expect((await call('POST', '/groups', undefined, {})).statusCode).toBe(401);
  });

  it('needs a confirmed email, then the Plus plan, and says why in the hint', async () => {
    const unverified = await candidate('Ngozi', 'Adeyemi', { plan: 'PLUS', verified: false });
    const free = await candidate('Chidi', 'Okafor');
    const plus = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });

    const mineUnverified = data<{ canCreate: boolean; cantCreateReason: string }>(
      await call('GET', '/groups', unverified.token),
    );
    expect(mineUnverified).toMatchObject({
      canCreate: false,
      cantCreateReason: 'emailNotVerified',
    });
    const refused = await call('POST', '/groups', unverified.token, {
      name: 'Anatomy crew',
      visibility: 'inviteOnly',
    });
    expect(refused.statusCode).toBe(403);
    expect(errorOf(refused).code).toBe('groups.email_not_verified');

    expect(
      data<{ cantCreateReason: string }>(await call('GET', '/groups', free.token)),
    ).toMatchObject({ canCreate: false, cantCreateReason: 'planRequired' });
    const noPlan = await call('POST', '/groups', free.token, {
      name: 'Anatomy crew',
      visibility: 'inviteOnly',
    });
    expect(noPlan.statusCode).toBe(403);
    expect(errorOf(noPlan).code).toBe('groups.plan_required');

    const group = await createGroup(plus);
    expect(group).toMatchObject({
      name: 'Final FRCA, Sep 2027',
      initials: 'FF',
      visibility: 'open',
      status: 'active',
      memberCount: 1,
      myRole: 'owner',
      exam: { id: FRCA },
      owner: { id: plus.id, fullName: 'Chiamaka Eze' },
    });
    expect(group.conversationId).toBeTruthy();
    expect(group.can).toMatchObject({ edit: true, delete: true, invite: true, transfer: true });
    const mine = data<{ items: { id: string }[]; canCreate: boolean; ownedCount: number }>(
      await call('GET', '/groups', plus.token),
    );
    expect(mine).toMatchObject({ canCreate: true, ownedCount: 1, ownedLimit: 10 });
    expect(mine.items.map((item) => item.id)).toEqual([group.id]);
  });

  it('needs an exam for open groups and checks the name', async () => {
    const plus = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const noExam = await call('POST', '/groups', plus.token, {
      name: 'Anatomy',
      visibility: 'open',
    });
    expect(noExam.statusCode).toBe(400);
    expect(errorOf(noExam).details?.[0]?.field).toBe('examId');
    const unknown = await call('POST', '/groups', plus.token, {
      name: 'Anatomy',
      visibility: 'open',
      examId: 'not-an-exam',
    });
    expect(unknown.statusCode).toBe(400);
    const short = await call('POST', '/groups', plus.token, {
      name: 'ab',
      visibility: 'inviteOnly',
    });
    expect(short.statusCode).toBe(400);
    const inviteOnly = await call('POST', '/groups', plus.token, {
      name: 'Anatomy crew',
      visibility: 'inviteOnly',
    });
    expect(inviteOnly.statusCode).toBe(201);
    expect(data<GroupDetail>(inviteOnly).exam).toBeNull();
  });

  it('lets a candidate own at most 10 groups', async () => {
    const plus = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    for (let i = 0; i < 10; i += 1) {
      await createGroup(plus, { name: `Group number ${i + 1}`, visibility: 'inviteOnly' });
    }
    const eleventh = await call('POST', '/groups', plus.token, {
      name: 'One too many',
      visibility: 'inviteOnly',
    });
    expect(eleventh.statusCode).toBe(409);
    expect(errorOf(eleventh)).toMatchObject({ code: 'groups.limit_reached', meta: { limit: 10 } });
    expect(
      data<{ cantCreateReason: string }>(await call('GET', '/groups', plus.token)),
    ).toMatchObject({ cantCreateReason: 'groupLimit' });
  });

  it('lets the owner and moderators edit, and only the owner delete', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const group = await createGroup(owner);
    expect((await join(member, group.id)).statusCode).toBe(200);

    const memberEdit = await call('PATCH', `/groups/${group.id}`, member.token, {
      name: 'Mine now',
    });
    expect(memberEdit.statusCode).toBe(403);
    expect(errorOf(memberEdit).code).toBe('groups.not_allowed');

    await call('PATCH', `/groups/${group.id}/members/${member.id}`, owner.token, {
      role: 'moderator',
    });
    const edited = await call('PATCH', `/groups/${group.id}`, member.token, {
      name: 'Final FRCA study circle',
      description: '  Weekly mocks  ',
    });
    expect(edited.statusCode).toBe(200);
    expect(data<GroupDetail & { description: string }>(edited)).toMatchObject({
      name: 'Final FRCA study circle',
      description: 'Weekly mocks',
    });
    const closeWithoutExam = await call('PATCH', `/groups/${group.id}`, owner.token, {
      examId: null,
    });
    expect(closeWithoutExam.statusCode).toBe(400);

    expect((await call('DELETE', `/groups/${group.id}`, member.token)).statusCode).toBe(403);
    expect((await call('DELETE', `/groups/${group.id}`, owner.token)).statusCode).toBe(204);
    expect((await call('GET', `/groups/${group.id}`, owner.token)).statusCode).toBe(404);
    expect(await conversations(member)).toEqual([]);
    expect(
      (await call('GET', `/messages/conversations/${group.conversationId}`, member.token))
        .statusCode,
    ).toBe(404);
  });
});

describe('Groups: discover and join', () => {
  it('lists open groups for My exams, without mine, invite-only ones or blocked owners', async () => {
    const me = await candidate('Chidi', 'Okafor', { exams: [FRCA] });
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const blocked = await candidate('Tunde', 'Bakare', { plan: 'PLUS' });
    const other = await candidate('Amara', 'Nwosu', { plan: 'PLUS' });

    const open = await createGroup(owner);
    await createGroup(owner, { name: 'Invite only FRCA', visibility: 'inviteOnly', examId: FRCA });
    await createGroup(blocked, { name: 'Blocked owner group' });
    await createGroup(other, { name: 'Primary FRCA', examId: PRIMARY });
    await t.prisma.userBlock.create({
      data: { blockerId: me.id, blockedId: blocked.id, source: 'MESSAGES' },
    });

    const page = data<{ items: { id: string; isFull: boolean; myRole: null }[]; total: number }>(
      await call('GET', '/groups/discover', me.token),
    );
    expect(page.total).toBe(1);
    expect(page.items.map((item) => item.id)).toEqual([open.id]);
    expect(page.items[0]).toMatchObject({ isFull: false, myRole: null, conversationId: null });

    const primary = data<{ total: number }>(
      await call('GET', `/groups/discover?examId=${PRIMARY}`, me.token),
    );
    expect(primary.total).toBe(1);

    const detail = data<GroupDetail>(await call('GET', `/groups/${open.id}`, me.token));
    expect(detail.can).toMatchObject({ join: true, leave: false, write: false });
    expect(detail.pendingInvitations).toEqual([]);

    const joined = await join(me, open.id);
    expect(joined.statusCode).toBe(200);
    expect(data<GroupDetail>(joined)).toMatchObject({ myRole: 'member', memberCount: 2 });
    expect(data<{ total: number }>(await call('GET', '/groups/discover', me.token)).total).toBe(0);
    const again = await join(me, open.id);
    expect(errorOf(again).code).toBe('groups.already_member');
  });

  it('lists the candidate’s own groups first with includeJoined, invite-only ones too', async () => {
    const me = await candidate('Chidi', 'Okafor', { exams: [FRCA], plan: 'PLUS' });
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const crowd = await candidate('Amara', 'Nwosu');
    await partners(owner, me);

    const big = await createGroup(owner, { name: 'Big FRCA group' });
    expect((await join(crowd, big.id)).statusCode).toBe(200);
    const joinedOpen = await createGroup(owner, { name: 'Joined FRCA group' });
    expect((await join(me, joinedOpen.id)).statusCode).toBe(200);
    const mine = await createGroup(me, { name: 'My own FRCA group' });
    const closed = await createGroup(owner, { name: 'Invite only FRCA', visibility: 'inviteOnly' });
    const invited = data<{ invited: { invitationId: string }[] }>(
      await call('POST', `/groups/${closed.id}/invitations`, owner.token, { userIds: [me.id] }),
    );
    const invitationId = invited.invited[0]?.invitationId;
    expect(
      (await call('POST', `/groups/invitations/${invitationId}/accept`, me.token)).statusCode,
    ).toBe(200);
    await createGroup(owner, { name: 'Other exam group', examId: PRIMARY });

    type Item = { id: string; myRole: string | null; conversationId: string | null };
    const plain = data<{ items: Item[]; total: number }>(
      await call('GET', '/groups/discover', me.token),
    );
    expect(plain.items.map((item) => item.id)).toEqual([big.id]);
    expect(plain.total).toBe(1);

    const withMine = data<{ items: Item[]; total: number }>(
      await call('GET', '/groups/discover?includeJoined=true', me.token),
    );
    expect(withMine.total).toBe(4);
    // Their own groups first (biggest first, then newest), then the others.
    expect(withMine.items.map((item) => item.id)).toEqual([
      closed.id,
      joinedOpen.id,
      mine.id,
      big.id,
    ]);
    expect(withMine.items.map((item) => item.myRole)).toEqual(['member', 'member', 'owner', null]);
    expect(withMine.items[0]?.conversationId).toBe(closed.conversationId);
    expect(withMine.items[3]?.conversationId).toBeNull();

    const one = data<{ total: number }>(
      await call('GET', `/groups/discover?examId=${PRIMARY}&includeJoined=true`, me.token),
    );
    expect(one.total).toBe(1);

    const invalid = await call('GET', '/groups/discover?includeJoined=maybe', me.token);
    expect(invalid.statusCode).toBe(400);
  });

  it('refuses invite-only groups, unconfirmed emails and full groups', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const unverified = await candidate('Ngozi', 'Adeyemi', { verified: false });
    const first = await candidate('Chidi', 'Okafor');
    const second = await candidate('Amara', 'Nwosu');
    const closed = await createGroup(owner, { name: 'Invite only', visibility: 'inviteOnly' });
    const open = await createGroup(owner);

    expect((await call('GET', `/groups/${closed.id}`, first.token)).statusCode).toBe(404);
    const inviteOnly = await join(first, closed.id);
    expect(inviteOnly.statusCode).toBe(403);
    expect(errorOf(inviteOnly).code).toBe('groups.invite_only');

    const notVerified = await join(unverified, open.id);
    expect(errorOf(notVerified).code).toBe('groups.email_not_verified');

    await t.prisma.studyGroup.update({ where: { id: open.id }, data: { memberLimit: 2 } });
    expect((await join(first, open.id)).statusCode).toBe(200);
    const full = await join(second, open.id);
    expect(full.statusCode).toBe(409);
    expect(errorOf(full)).toMatchObject({ code: 'groups.full', meta: { spotsLeft: 0 } });
  });
});

describe('Groups: invitations and members', () => {
  it('invites partners only, and the invitee accepts without Plus', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const partner = await candidate('Chidi', 'Okafor');
    const stranger = await candidate('Amara', 'Nwosu');
    const declining = await candidate('Tunde', 'Bakare');
    await partners(owner, partner);
    await partners(owner, declining);
    const group = await createGroup(owner, { name: 'Invite only', visibility: 'inviteOnly' });

    const invited = await call('POST', `/groups/${group.id}/invitations`, owner.token, {
      userIds: [partner.id, stranger.id, declining.id, owner.id],
    });
    expect(invited.statusCode).toBe(201);
    const result = data<{
      invited: { userId: string }[];
      skipped: { userId: string; reason: string }[];
    }>(invited);
    expect(result.invited.map((row) => row.userId).sort()).toEqual(
      [partner.id, declining.id].sort(),
    );
    expect(result.skipped).toEqual([{ userId: stranger.id, reason: 'notPartner' }]);

    const twice = data<{ skipped: { reason: string }[] }>(
      await call('POST', `/groups/${group.id}/invitations`, owner.token, { userIds: [partner.id] }),
    );
    expect(twice.skipped).toEqual([{ userId: partner.id, reason: 'alreadyInvited' }]);

    const notice = await t.prisma.notification.findFirst({
      where: { userId: partner.id, type: 'group.invited' },
    });
    expect(notice).not.toBeNull();

    const mine = data<{
      items: { id: string; group: { id: string }; invitedBy: { fullName: string } }[];
    }>(await call('GET', '/groups/invitations', partner.token));
    expect(mine.items).toHaveLength(1);
    expect(mine.items[0]).toMatchObject({
      group: { id: group.id },
      invitedBy: { fullName: 'Chiamaka Eze' },
    });
    expect(
      data<GroupDetail>(await call('GET', `/groups/${group.id}`, partner.token)).myInvitationId,
    ).toBe(mine.items[0]?.id);
    const ownerView = data<GroupDetail>(await call('GET', `/groups/${group.id}`, owner.token));
    expect(ownerView.pendingInvitations).toHaveLength(2);

    const accepted = await call(
      'POST',
      `/groups/invitations/${mine.items[0]?.id}/accept`,
      partner.token,
    );
    expect(accepted.statusCode).toBe(200);
    expect(data<GroupDetail>(accepted)).toMatchObject({ myRole: 'member', memberCount: 2 });
    const answeredAgain = await call(
      'POST',
      `/groups/invitations/${mine.items[0]?.id}/accept`,
      partner.token,
    );
    expect(errorOf(answeredAgain).code).toBe('groups.invitation_closed');

    const theirs = data<{ items: { id: string }[] }>(
      await call('GET', '/groups/invitations', declining.token),
    );
    const declined = await call(
      'POST',
      `/groups/invitations/${theirs.items[0]?.id}/decline`,
      declining.token,
    );
    expect(declined.statusCode).toBe(204);
    const already = data<{ skipped: { reason: string }[] }>(
      await call('POST', `/groups/${group.id}/invitations`, owner.token, { userIds: [partner.id] }),
    );
    expect(already.skipped).toEqual([{ userId: partner.id, reason: 'alreadyMember' }]);
  });

  it('counts pending invitations toward the limit and lets leads withdraw them', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const first = await candidate('Chidi', 'Okafor');
    const second = await candidate('Amara', 'Nwosu');
    await partners(owner, first);
    await partners(owner, second);
    const group = await createGroup(owner, { name: 'Small group', visibility: 'inviteOnly' });
    await t.prisma.studyGroup.update({ where: { id: group.id }, data: { memberLimit: 2 } });

    const tooMany = await call('POST', `/groups/${group.id}/invitations`, owner.token, {
      userIds: [first.id, second.id],
    });
    expect(tooMany.statusCode).toBe(409);
    expect(errorOf(tooMany)).toMatchObject({ code: 'groups.full', meta: { spotsLeft: 1 } });

    const one = data<{ invited: { invitationId: string }[] }>(
      await call('POST', `/groups/${group.id}/invitations`, owner.token, { userIds: [first.id] }),
    );
    const invitationId = one.invited[0]?.invitationId;
    const withdrawn = await call(
      'DELETE',
      `/groups/${group.id}/invitations/${invitationId}`,
      owner.token,
    );
    expect(withdrawn.statusCode).toBe(204);
    const late = await call('POST', `/groups/invitations/${invitationId}/accept`, first.token);
    expect(errorOf(late).code).toBe('groups.invitation_closed');
  });

  it('applies roles to removing, role changes, handing on and leaving', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const moderator = await candidate('Chidi', 'Okafor');
    const member = await candidate('Amara', 'Nwosu');
    const other = await candidate('Tunde', 'Bakare');
    const group = await createGroup(owner);
    for (const person of [moderator, member, other]) await join(person, group.id);

    const memberPromotes = await call(
      'PATCH',
      `/groups/${group.id}/members/${other.id}`,
      member.token,
      {
        role: 'moderator',
      },
    );
    expect(memberPromotes.statusCode).toBe(403);
    const promoted = await call(
      'PATCH',
      `/groups/${group.id}/members/${moderator.id}`,
      owner.token,
      {
        role: 'moderator',
      },
    );
    expect(promoted.statusCode).toBe(200);
    expect(data<GroupDetail>(promoted).members.map((m) => m.role)).toEqual([
      'owner',
      'moderator',
      'member',
      'member',
    ]);

    const removesOwner = await call(
      'DELETE',
      `/groups/${group.id}/members/${owner.id}`,
      moderator.token,
    );
    expect(removesOwner.statusCode).toBe(403);
    const removed = await call(
      'DELETE',
      `/groups/${group.id}/members/${other.id}`,
      moderator.token,
    );
    expect(removed.statusCode).toBe(204);
    expect((await call('GET', `/groups/${group.id}`, other.token)).statusCode).toBe(200);
    expect(
      data<GroupDetail>(await call('GET', `/groups/${group.id}`, other.token)).myRole,
    ).toBeNull();
    expect(await conversations(other)).toEqual([]);

    const ownerLeaves = await call('POST', `/groups/${group.id}/leave`, owner.token);
    expect(ownerLeaves.statusCode).toBe(409);
    expect(errorOf(ownerLeaves).code).toBe('groups.owner_must_transfer');

    const handed = await call('POST', `/groups/${group.id}/transfer`, owner.token, {
      userId: member.id,
    });
    expect(handed.statusCode).toBe(200);
    const roles = Object.fromEntries(data<GroupDetail>(handed).members.map((m) => [m.id, m.role]));
    expect(roles).toEqual({
      [member.id]: 'owner',
      [owner.id]: 'moderator',
      [moderator.id]: 'moderator',
    });

    expect((await call('POST', `/groups/${group.id}/leave`, owner.token)).statusCode).toBe(204);
    expect((await call('POST', `/groups/${group.id}/leave`, moderator.token)).statusCode).toBe(204);
    expect((await call('POST', `/groups/${group.id}/leave`, member.token)).statusCode).toBe(204);
    const gone = await t.prisma.studyGroup.findUniqueOrThrow({ where: { id: group.id } });
    expect(gone.status).toBe('DELETED');
    const history = await t.prisma.studyGroupEvent.findMany({
      where: { groupId: group.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(history.map((event) => event.kind)).toEqual([
      'CREATED',
      'MEMBER_REMOVED',
      'OWNERSHIP_TRANSFERRED',
      'DELETED',
    ]);
  });
});

describe('Groups: the group chat in Messages', () => {
  it('lets members write, shows the sender and notifies the others', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const muted = await candidate('Amara', 'Nwosu');
    const outsider = await candidate('Tunde', 'Bakare');
    const group = await createGroup(owner);
    await join(member, group.id);
    await join(muted, group.id);
    const conversationId = group.conversationId ?? '';
    await call('PATCH', `/messages/conversations/${conversationId}`, muted.token, {
      isMuted: true,
    });

    const created = jest.spyOn(t.app.get(RealtimePublisher), 'messageCreated');
    const first = await send(owner, conversationId, 'Mock exam on Saturday at nine.');
    expect(first).toMatchObject({ fromMe: true, status: 'sent' });
    expect(first.sender).toMatchObject({ id: owner.id, fullName: 'Chiamaka Eze', role: 'owner' });
    expect(created.mock.calls.at(-1)?.[0]).toEqual(
      expect.arrayContaining([owner.id, member.id, muted.id]),
    );
    created.mockRestore();

    const reply = await call(
      'POST',
      `/messages/conversations/${conversationId}/messages`,
      member.token,
      {
        text: 'I will bring the past papers.',
        replyToId: first.id,
      },
    );
    expect(reply.statusCode).toBe(201);
    expect(data<Message>(reply).replyTo?.sender?.fullName).toBe('Chiamaka Eze');

    const notices = await t.prisma.notification.findMany({ where: { type: 'group.message' } });
    expect(notices.map((n) => n.userId).sort()).toEqual([owner.id, member.id].sort());

    const list = await conversations(member);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: conversationId,
      kind: 'group',
      partner: null,
      group: { id: group.id, name: group.name, memberCount: 3, myRole: 'member', status: 'active' },
      lastMessage: {
        text: 'I will bring the past papers.',
        status: 'sent',
        sender: { fullName: 'Chidi Okafor', role: 'member' },
      },
      canMessage: true,
    });
    const ownerList = await conversations(owner, 'groups');
    expect(ownerList[0]?.lastMessage?.sender).toMatchObject({
      fullName: 'Chidi Okafor',
      role: 'member',
    });
    expect(ownerList[0]?.unreadCount).toBe(1);

    const page = data<{ items: Message[] }>(
      await call('GET', `/messages/conversations/${conversationId}/messages`, owner.token),
    );
    expect(page.items.map((m) => m.sender?.fullName)).toEqual(['Chiamaka Eze', 'Chidi Okafor']);
    expect(page.items.every((m) => !m.fromMe || m.status === 'sent')).toBe(true);
    expect(
      (await call('POST', `/messages/conversations/${conversationId}/read`, owner.token))
        .statusCode,
    ).toBe(204);
    expect((await conversations(owner))[0]?.unreadCount).toBe(0);

    const found = data<{ items: { conversationId: string }[] }>(
      await call('GET', '/messages/search?q=past%20papers', owner.token),
    );
    expect(found.items.map((item) => item.conversationId)).toEqual([conversationId]);

    const reacted = await call(
      'PUT',
      `/messages/conversations/${conversationId}/messages/${first.id}/reaction`,
      muted.token,
      { emoji: '👍' },
    );
    expect(reacted.statusCode).toBe(200);

    const outsiderWrites = await call(
      'POST',
      `/messages/conversations/${conversationId}/messages`,
      outsider.token,
      { text: 'Hello' },
    );
    expect(outsiderWrites.statusCode).toBe(404);
    expect(await conversations(outsider)).toEqual([]);
  });

  it('reports a member from the group chat', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const group = await createGroup(owner);
    await join(member, group.id);
    const conversationId = group.conversationId ?? '';
    const spam = await send(member, conversationId, 'Buy cheap notes at my site');
    const mine = await send(owner, conversationId, 'Please keep it on topic.');

    const noMessages = await call('POST', '/messages/reports', owner.token, {
      conversationId,
      reason: 'spam',
      alsoBlock: false,
    });
    expect(noMessages.statusCode).toBe(400);
    expect(errorOf(noMessages).details?.[0]?.field).toBe('messageIds');
    const own = await call('POST', '/messages/reports', owner.token, {
      conversationId,
      reason: 'spam',
      alsoBlock: false,
      messageIds: [mine.id],
    });
    expect(own.statusCode).toBe(400);
    expect(errorOf(own).details?.[0]?.field).toBe('messageIds');

    const reported = await call('POST', '/messages/reports', owner.token, {
      conversationId,
      reason: 'spam',
      alsoBlock: false,
      messageIds: [spam.id],
    });
    expect(reported.statusCode).toBe(204);
    const report = await t.prisma.userReport.findFirstOrThrow({ where: { reporterId: owner.id } });
    expect(report).toMatchObject({ reportedId: member.id, source: 'groups', groupId: group.id });

    // Moderation shows which group the report came from.
    const token = await admin(SUPER, 'Grace', 'Hopper');
    const caseDetail = await dash('GET', `/admin/moderation/cases/${report.caseId ?? ''}`, token);
    expect(caseDetail.statusCode).toBe(200);
    expect(data<{ reports: { group: unknown }[] }>(caseDetail).reports).toEqual([
      expect.objectContaining({ source: 'groups', group: { id: group.id, name: group.name } }),
    ]);
  });

  it('lets people who share a group write under "Partners and study group members"', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const stranger = await candidate('Amara', 'Nwosu');
    await t.prisma.user.updateMany({
      where: { id: { in: [member.id] } },
      data: { whoCanMessage: 'PARTNERS_GROUPS' },
    });
    const group = await createGroup(owner);

    const before = await call('POST', '/messages/conversations', owner.token, {
      partnerId: member.id,
    });
    expect(before.statusCode).toBe(403);
    await join(member, group.id);
    const after = await call('POST', '/messages/conversations', owner.token, {
      partnerId: member.id,
    });
    expect(after.statusCode).toBe(200);
    expect(data<Conversation>(after)).toMatchObject({ kind: 'direct', group: null });
    const strangerTries = await call('POST', '/messages/conversations', stranger.token, {
      partnerId: member.id,
    });
    expect(strangerTries.statusCode).toBe(403);
  });
});

/** People who exist only to fill a group. */
async function fillers(count: number, prefix: string): Promise<string[]> {
  await t.prisma.user.createMany({
    data: Array.from({ length: count }, (_, i) => ({
      email: `${prefix}${i}@example.com`,
      firstName: 'Filler',
      lastName: `${prefix}${i}`,
      emailVerifiedAt: new Date(),
    })),
  });
  const rows = await t.prisma.user.findMany({
    where: { email: { startsWith: prefix } },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

describe('Groups: privacy, removals, caps and races', () => {
  it('shows non-members the owner and member count, never the member list', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const visitor = await candidate('Amara', 'Nwosu');
    const invitee = await candidate('Tunde', 'Bakare');
    await partners(owner, invitee);
    const group = await createGroup(owner);
    await join(member, group.id);
    await call('POST', `/groups/${group.id}/invitations`, owner.token, { userIds: [invitee.id] });

    for (const person of [visitor, invitee]) {
      const seen = data<GroupDetail>(await call('GET', `/groups/${group.id}`, person.token));
      expect(seen).toMatchObject({
        memberCount: 2,
        myRole: null,
        owner: { id: owner.id, fullName: 'Chiamaka Eze' },
        members: [],
        pendingInvitations: [],
      });
    }
    const mine = data<GroupDetail>(await call('GET', `/groups/${group.id}`, member.token));
    expect(mine.members.map((m) => m.id).sort()).toEqual([owner.id, member.id].sort());
    expect(mine.pendingInvitations).toEqual([]);
  });

  it('hides a group from someone blocked either way with its owner', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const blocker = await candidate('Chidi', 'Okafor');
    const blocked = await candidate('Amara', 'Nwosu');
    const group = await createGroup(owner);
    await t.prisma.userBlock.create({
      data: { blockerId: blocker.id, blockedId: owner.id, source: 'MESSAGES' },
    });
    await t.prisma.userBlock.create({
      data: { blockerId: owner.id, blockedId: blocked.id, source: 'MESSAGES' },
    });
    for (const person of [blocker, blocked]) {
      expect((await call('GET', `/groups/${group.id}`, person.token)).statusCode).toBe(404);
      expect((await join(person, group.id)).statusCode).toBe(404);
    }
  });

  it('keeps a removed member out of an open group until a lead invites them again', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const moderator = await candidate('Chidi', 'Okafor');
    const removed = await candidate('Amara', 'Nwosu');
    const invitee = await candidate('Tunde', 'Bakare');
    await partners(owner, removed);
    await partners(moderator, invitee);
    const group = await createGroup(owner);
    await join(moderator, group.id);
    await join(removed, group.id);
    await call('PATCH', `/groups/${group.id}/members/${moderator.id}`, owner.token, {
      role: 'moderator',
    });
    const sent = data<{ invited: { invitationId: string }[] }>(
      await call('POST', `/groups/${group.id}/invitations`, moderator.token, {
        userIds: [invitee.id],
      }),
    );

    expect(
      (await call('DELETE', `/groups/${group.id}/members/${removed.id}`, moderator.token))
        .statusCode,
    ).toBe(204);
    const again = await join(removed, group.id);
    expect(again.statusCode).toBe(403);
    expect(errorOf(again).code).toBe('groups.removed');
    expect(
      data<GroupDetail>(await call('GET', `/groups/${group.id}`, removed.token)).can.join,
    ).toBe(false);

    // Demoting the moderator withdraws the invitations they sent.
    await call('PATCH', `/groups/${group.id}/members/${moderator.id}`, owner.token, {
      role: 'member',
    });
    const withdrawn = await t.prisma.groupInvitation.findUniqueOrThrow({
      where: { id: sent.invited[0]?.invitationId ?? '' },
    });
    expect(withdrawn.status).toBe('CANCELLED');

    const invited = data<{ invited: { invitationId: string }[] }>(
      await call('POST', `/groups/${group.id}/invitations`, owner.token, {
        userIds: [removed.id],
      }),
    );
    const accepted = await call(
      'POST',
      `/groups/invitations/${invited.invited[0]?.invitationId}/accept`,
      removed.token,
    );
    expect(accepted.statusCode).toBe(200);
    expect(data<GroupDetail>(accepted).myRole).toBe('member');
    expect(await t.prisma.groupRemoval.count({ where: { groupId: group.id } })).toBe(0);
  });

  it('lets a candidate be in at most 50 groups', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const busy = await candidate('Chidi', 'Okafor', { plan: 'PLUS' });
    const group = await createGroup(owner);
    for (let i = 0; i < 50; i += 1) {
      await t.prisma.studyGroup.create({
        data: {
          name: `Seeded group ${i}`,
          visibility: 'INVITE_ONLY',
          members: { create: { userId: busy.id, role: 'MEMBER' } },
        },
      });
    }
    expect(data<GroupDetail>(await call('GET', `/groups/${group.id}`, busy.token)).can.join).toBe(
      false,
    );
    const full = await join(busy, group.id);
    expect(full.statusCode).toBe(409);
    expect(errorOf(full)).toMatchObject({ code: 'groups.membership_limit', meta: { limit: 50 } });
    const create = await call('POST', '/groups', busy.token, {
      name: 'One more group',
      visibility: 'inviteOnly',
    });
    expect(errorOf(create).code).toBe('groups.membership_limit');
  });

  it('never lets parallel joins pass the member limit', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const group = await createGroup(owner);
    const ids = await fillers(48, 'filler-limit-');
    await t.prisma.groupMember.createMany({
      data: ids.map((userId) => ({ groupId: group.id, userId, role: 'MEMBER' as const })),
    });
    const first = await candidate('Chidi', 'Okafor');
    const second = await candidate('Amara', 'Nwosu');
    const third = await candidate('Tunde', 'Bakare');

    const results = await Promise.all([first, second, third].map((p) => join(p, group.id)));
    const codes = results.map((r) => r.statusCode).sort();
    expect(codes).toEqual([200, 409, 409]);
    expect(await t.prisma.groupMember.count({ where: { groupId: group.id } })).toBe(50);
    const losers = results.filter((r) => r.statusCode === 409);
    for (const loser of losers) expect(errorOf(loser).code).toBe('groups.full');
  });

  it('never demotes the owner and always keeps exactly one owner', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const moderator = await candidate('Chidi', 'Okafor');
    const group = await createGroup(owner);
    await join(moderator, group.id);
    await call('PATCH', `/groups/${group.id}/members/${moderator.id}`, owner.token, {
      role: 'moderator',
    });

    const self = await call('PATCH', `/groups/${group.id}/members/${owner.id}`, owner.token, {
      role: 'member',
    });
    expect(self.statusCode).toBe(403);
    const byModerator = await call(
      'PATCH',
      `/groups/${group.id}/members/${owner.id}`,
      moderator.token,
      { role: 'member' },
    );
    expect(byModerator.statusCode).toBe(403);

    // Handing on and demoting the new owner at the same time: one owner either way.
    await Promise.all([
      call('POST', `/groups/${group.id}/transfer`, owner.token, { userId: moderator.id }),
      call('PATCH', `/groups/${group.id}/members/${moderator.id}`, owner.token, {
        role: 'member',
      }),
    ]);
    expect(await t.prisma.groupMember.count({ where: { groupId: group.id, role: 'OWNER' } })).toBe(
      1,
    );
  });

  it('decides the last leave under the lock: the group never stays active and empty', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const group = await createGroup(owner);
    await join(member, group.id);
    await call('POST', `/groups/${group.id}/transfer`, owner.token, { userId: member.id });
    await call('POST', `/groups/${group.id}/leave`, owner.token);
    await Promise.all([
      call('POST', `/groups/${group.id}/leave`, member.token),
      call('POST', `/groups/${group.id}/leave`, member.token),
    ]);
    const after = await t.prisma.studyGroup.findUniqueOrThrow({ where: { id: group.id } });
    expect(after.status).toBe('DELETED');
  });

  it('drops a removed member’s unread group notices', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const group = await createGroup(owner);
    await join(member, group.id);
    await send(owner, group.conversationId ?? '', 'Welcome to the group.');
    expect(
      await t.prisma.notification.count({ where: { userId: member.id, type: 'group.message' } }),
    ).toBe(1);
    await call('DELETE', `/groups/${group.id}/members/${member.id}`, owner.token);
    expect(
      await t.prisma.notification.count({ where: { userId: member.id, type: 'group.message' } }),
    ).toBe(0);
  });
});

describe('Groups: reporting a group', () => {
  const report = (person: Person, groupId: string, body: object) =>
    call('POST', `/groups/${groupId}/report`, person.token, body);

  it('lets members and Discover visitors report once, never the owner', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const visitor = await candidate('Amara', 'Nwosu');
    const group = await createGroup(owner);
    await join(member, group.id);
    // The owner hears that Chidi joined; reports must add nothing to that.
    const ownerNotices = () => t.prisma.notification.count({ where: { userId: owner.id } });
    const beforeReports = await ownerNotices();

    expect((await call('POST', `/groups/${group.id}/report`, undefined, {})).statusCode).toBe(401);
    const byOwner = await report(owner, group.id, { reason: 'spam' });
    expect(byOwner.statusCode).toBe(409);
    expect(errorOf(byOwner).code).toBe('groups.owner_cannot_report');

    const notForGroups = await report(member, group.id, { reason: 'fake' });
    expect(notForGroups.statusCode).toBe(400);
    expect(errorOf(notForGroups).details?.[0]?.field).toBe('reason');
    const noDetails = await report(member, group.id, { reason: 'other', details: '  ' });
    expect(noDetails.statusCode).toBe(400);
    expect(errorOf(noDetails).details?.[0]?.field).toBe('details');
    const tooLong = await report(member, group.id, { reason: 'spam', details: 'x'.repeat(501) });
    expect(tooLong.statusCode).toBe(400);

    const sent = await report(member, group.id, {
      reason: 'other',
      details: '  The group only advertises paid courses.  ',
    });
    expect(sent.statusCode).toBe(204);
    const again = await report(member, group.id, { reason: 'spam' });
    expect(again.statusCode).toBe(409);
    expect(errorOf(again).code).toBe('groups.already_reported');
    expect(
      await t.prisma.groupReport.findFirstOrThrow({ where: { reporterId: member.id } }),
    ).toMatchObject({
      groupId: group.id,
      reason: 'OTHER',
      details: 'The group only advertises paid courses.',
      status: 'OPEN',
    });
    // Still a member: reporting alone doesn't leave.
    expect(data<GroupDetail>(await call('GET', `/groups/${group.id}`, member.token)).myRole).toBe(
      'member',
    );

    // Someone who found it in Discover.
    expect((await report(visitor, group.id, { reason: 'offensive' })).statusCode).toBe(204);
    // Confidential: nobody in the group is told.
    expect(await ownerNotices()).toBe(beforeReports);
    expect(
      JSON.stringify(data<GroupDetail>(await call('GET', `/groups/${group.id}`, owner.token))),
    ).not.toContain(visitor.id);
  });

  it('gives a 404 when the candidate can’t see the group', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const outsider = await candidate('Chidi', 'Okafor');
    const blocked = await candidate('Amara', 'Nwosu');
    const blocker = await candidate('Tunde', 'Bakare');
    const open = await createGroup(owner);
    const closed = await createGroup(owner, {
      name: 'Anatomy crew',
      visibility: 'inviteOnly',
      examId: undefined,
    });
    await t.prisma.userBlock.create({
      data: { blockerId: owner.id, blockedId: blocked.id, source: 'MESSAGES' },
    });
    await t.prisma.userBlock.create({
      data: { blockerId: blocker.id, blockedId: owner.id, source: 'MESSAGES' },
    });

    const inviteOnly = await report(outsider, closed.id, { reason: 'spam' });
    expect(inviteOnly.statusCode).toBe(404);
    expect(errorOf(inviteOnly).code).toBe('groups.not_found');
    for (const person of [blocked, blocker]) {
      expect((await report(person, open.id, { reason: 'spam' })).statusCode).toBe(404);
    }
    const unknown = await report(outsider, '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e', {
      reason: 'spam',
    });
    expect(unknown.statusCode).toBe(404);
    expect((await report(outsider, 'not-a-uuid', { reason: 'spam' })).statusCode).toBe(400);

    // Suspended: no longer in Discover.
    await t.prisma.studyGroup.update({ where: { id: open.id }, data: { status: 'SUSPENDED' } });
    expect((await report(outsider, open.id, { reason: 'spam' })).statusCode).toBe(404);
    expect(await t.prisma.groupReport.count()).toBe(0);
  });

  it('leaves the group in the same request with alsoLeave, and reports again once resolved', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const group = await createGroup(owner);
    await join(member, group.id);

    const left = await report(member, group.id, { reason: 'harassment', alsoLeave: true });
    expect(left.statusCode).toBe(204);
    expect(await t.prisma.groupMember.count({ where: { groupId: group.id } })).toBe(1);
    expect(await conversations(member)).toEqual([]);
    // Still visible in Discover, but the open report stands.
    const again = await report(member, group.id, { reason: 'spam', alsoLeave: true });
    expect(errorOf(again).code).toBe('groups.already_reported');

    await t.prisma.groupReport.updateMany({
      data: { status: 'RESOLVED', resolvedAt: new Date(), resolutionNote: 'Checked.' },
    });
    expect((await report(member, group.id, { reason: 'spam' })).statusCode).toBe(204);
    expect(await t.prisma.groupReport.count({ where: { reporterId: member.id } })).toBe(2);
  });
});

describe('Groups: messages from someone you blocked', () => {
  it('marks only the messages of senders the reader blocked, in the thread and the list', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const other = await candidate('Amara', 'Nwosu');
    const group = await createGroup(owner);
    await join(member, group.id);
    await join(other, group.id);
    const conversationId = group.conversationId ?? '';
    await send(owner, conversationId, 'Mock exam on Saturday.');
    await send(other, conversationId, 'Count me in.');
    await send(member, conversationId, 'Buy my notes.');
    await t.prisma.userBlock.create({
      data: { blockerId: owner.id, blockedId: member.id, source: 'MESSAGES' },
    });

    type Flagged = Message & { senderBlockedByYou: boolean };
    const thread = async (person: Person) =>
      data<{ items: Flagged[] }>(
        await call('GET', `/messages/conversations/${conversationId}/messages`, person.token),
      ).items.map((m) => [m.sender?.id, m.senderBlockedByYou]);
    expect(await thread(owner)).toEqual([
      [owner.id, false],
      [other.id, false],
      [member.id, true],
    ]);
    // The blocked person never learns of the block.
    expect(await thread(member)).toEqual([
      [owner.id, false],
      [other.id, false],
      [member.id, false],
    ]);
    expect((await thread(other)).every(([, flagged]) => flagged === false)).toBe(true);

    const lastOf = async (person: Person) =>
      (await conversations(person))[0]?.lastMessage as { senderBlockedByYou: boolean } | null;
    expect(await lastOf(owner)).toMatchObject({ senderBlockedByYou: true });
    expect(await lastOf(member)).toMatchObject({ senderBlockedByYou: false });
    expect(await lastOf(other)).toMatchObject({ senderBlockedByYou: false });

    const sent = await call(
      'POST',
      `/messages/conversations/${conversationId}/messages`,
      member.token,
      { text: 'Last chance.' },
    );
    expect(data<Flagged>(sent).senderBlockedByYou).toBe(false);
  });
});

describe('Admin groups', () => {
  it('lists, filters and shows groups without message contents', async () => {
    const token = await admin(SUPER, 'Grace', 'Hopper');
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const group = await createGroup(owner);
    await createGroup(owner, { name: 'Anatomy crew', visibility: 'inviteOnly', examId: undefined });
    await join(member, group.id);
    const spam = await send(member, group.conversationId ?? '', 'Secret text never shown');
    await call('POST', '/messages/reports', owner.token, {
      conversationId: group.conversationId,
      reason: 'spam',
      alsoBlock: false,
      messageIds: [spam.id],
    });
    const ownerPhoto = `users/${owner.id}/photo.webp`;
    await t.prisma.user.update({ where: { id: owner.id }, data: { photoKey: ownerPhoto } });

    const all = data<{
      items: {
        id: string;
        owner: { fullName: string; reference: string; photoUrl: string | null };
        openReportCount: number;
        memberCount: number;
      }[];
      total: number;
      counts: Record<string, number>;
    }>(await dash('GET', '/admin/groups', token));
    expect(all.total).toBe(2);
    expect(all.counts).toEqual({ all: 2, active: 2, suspended: 0, deleted: 0 });
    const row = all.items.find((item) => item.id === group.id);
    expect(row).toMatchObject({
      memberCount: 2,
      openReportCount: 1,
      owner: { fullName: 'Chiamaka Eze', photoUrl: `${TEST_MEDIA_URL}/${ownerPhoto}` },
    });

    const filtered = data<{ total: number }>(
      await dash('GET', `/admin/groups?visibility=open&examId=${FRCA}&search=final`, token),
    );
    expect(filtered.total).toBe(1);
    const byOwner = data<{ total: number }>(
      await dash('GET', '/admin/groups?search=Chiamaka', token),
    );
    expect(byOwner.total).toBe(2);

    const detail = await dash('GET', `/admin/groups/${group.id}`, token);
    expect(detail.statusCode).toBe(200);
    expect(detail.body).not.toContain('Secret text never shown');
    const shown = data<{
      members: { role: string; photoUrl: string | null }[];
      reports: { number: string; status: string; reason: string }[];
      history: { kind: string }[];
    }>(detail);
    expect(shown).toMatchObject({
      members: [
        { role: 'owner', photoUrl: `${TEST_MEDIA_URL}/${ownerPhoto}` },
        { role: 'member', photoUrl: null },
      ],
      history: [{ kind: 'created' }],
      pendingInvitationsCount: 0,
    });
    expect(shown.reports).toHaveLength(1);
    expect(shown.reports[0]?.number).toMatch(/^RPT-\d+$/);
    expect(shown.reports[0]).toMatchObject({ status: 'submitted', reason: 'spam' });
    expect((await dash('GET', '/admin/groups/not-a-uuid', token)).statusCode).toBe(404);
  });

  it('suspends and restores with a reason, telling members, and the chat is read-only', async () => {
    const token = await admin(SUPER, 'Grace', 'Hopper');
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const group = await createGroup(owner);
    await join(member, group.id);
    const conversationId = group.conversationId ?? '';

    const noReason = await dash('POST', `/admin/groups/${group.id}/suspend`, token, {});
    expect(noReason.statusCode).toBe(400);
    const suspended = await dash('POST', `/admin/groups/${group.id}/suspend`, token, {
      reason: REASON,
    });
    expect(suspended.statusCode).toBe(200);
    expect(data<{ status: string; suspension: { reason: string } }>(suspended)).toMatchObject({
      status: 'suspended',
      suspension: { reason: REASON },
    });
    expect(
      await t.prisma.notification.count({ where: { type: 'group.suspended', userId: member.id } }),
    ).toBe(1);

    const writes = await call(
      'POST',
      `/messages/conversations/${conversationId}/messages`,
      member.token,
      {
        text: 'Hello?',
      },
    );
    expect(writes.statusCode).toBe(403);
    expect(errorOf(writes).code).toBe('messages.not_allowed');
    expect((await conversations(member))[0]).toMatchObject({
      canMessage: false,
      cantMessageReason: 'groupSuspended',
      group: { status: 'suspended' },
    });
    const edit = await call('PATCH', `/groups/${group.id}`, owner.token, { name: 'New name here' });
    expect(errorOf(edit).code).toBe('groups.suspended');
    const again = await dash('POST', `/admin/groups/${group.id}/suspend`, token, {
      reason: REASON,
    });
    expect(again.statusCode).toBe(409);

    const restored = await dash('POST', `/admin/groups/${group.id}/restore`, token, {
      reason: 'Reviewed and cleared.',
    });
    expect(data<{ status: string }>(restored).status).toBe('active');
    expect(
      await t.prisma.notification.count({ where: { type: 'group.restored', userId: owner.id } }),
    ).toBe(1);
    await send(member, conversationId, 'Back again.');

    const audits = await t.prisma.auditLog.findMany({
      where: { action: { startsWith: 'admin.groups.' } },
      orderBy: { createdAt: 'asc' },
    });
    expect(audits.map((a) => a.action)).toEqual([
      'admin.groups.suspended',
      'admin.groups.restored',
    ]);
  });

  it('removes members, changes the owner and deletes, with groups.manage only', async () => {
    const token = await admin(SUPER, 'Grace', 'Hopper');
    const viewerRole = await roleWith('groups-viewer', ['groups.view']);
    const viewer = await admin(VIEWER, 'Dorothy', 'Vaughan', [viewerRole]);
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const other = await candidate('Amara', 'Nwosu');
    const group = await createGroup(owner);
    await join(member, group.id);
    await join(other, group.id);

    expect((await dash('GET', `/admin/groups/${group.id}`, viewer)).statusCode).toBe(200);
    const forbidden = await dash('POST', `/admin/groups/${group.id}/delete`, viewer, {
      reason: REASON,
    });
    expect(forbidden.statusCode).toBe(403);

    const removeOwner = await dash(
      'POST',
      `/admin/groups/${group.id}/members/${owner.id}/remove`,
      token,
      { reason: REASON },
    );
    expect(removeOwner.statusCode).toBe(409);
    const removed = await dash(
      'POST',
      `/admin/groups/${group.id}/members/${other.id}/remove`,
      token,
      {
        reason: REASON,
      },
    );
    expect(data<{ memberCount: number }>(removed).memberCount).toBe(2);

    const transferred = await dash('POST', `/admin/groups/${group.id}/transfer`, token, {
      userId: member.id,
      reason: 'The owner asked us to.',
    });
    expect(data<{ owner: { id: string } }>(transferred).owner.id).toBe(member.id);

    const deleted = await dash('POST', `/admin/groups/${group.id}/delete`, token, {
      reason: REASON,
    });
    expect(data<{ status: string }>(deleted).status).toBe('deleted');
    expect(await conversations(member)).toEqual([]);
    const counts = data<{ counts: Record<string, number> }>(
      await dash('GET', '/admin/groups?status=deleted', token),
    ).counts;
    expect(counts).toMatchObject({ all: 1, deleted: 1 });
    const audits = await t.prisma.auditLog.findMany({
      where: { action: { startsWith: 'admin.groups.' } },
      orderBy: { createdAt: 'asc' },
    });
    expect(audits.map((a) => a.action)).toEqual([
      'admin.groups.member_removed',
      'admin.groups.ownership_transferred',
      'admin.groups.deleted',
    ]);
  });

  it('counts study groups on the dashboard overview', async () => {
    const token = await admin(SUPER, 'Grace', 'Hopper');
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    await createGroup(owner);
    const overview = data<{ kpis: { studyGroups: unknown } }>(
      await dash('GET', '/admin/dashboard', token),
    );
    expect(overview.kpis.studyGroups).toEqual({ tracked: true, value: 1, suspended: 0 });
  });
});

describe('Admin groups: group reports', () => {
  interface GroupReportItem {
    id: string;
    reason: string;
    details: string | null;
    status: string;
    reporter: { id: string; fullName: string; reference: string };
    resolvedAt: string | null;
    resolvedBy: { id: string; fullName: string } | null;
    resolutionNote: string | null;
  }

  it('lists reports about the group, counts the open ones and resolves them once', async () => {
    const token = await admin(SUPER, 'Grace', 'Hopper');
    const viewerRole = await roleWith('groups-viewer', ['groups.view']);
    const viewer = await admin(VIEWER, 'Dorothy', 'Vaughan', [viewerRole]);
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const visitor = await candidate('Amara', 'Nwosu');
    const group = await createGroup(owner);
    await join(member, group.id);
    const summary = jest.spyOn(t.app.get(RealtimePublisher), 'groupsSummary');
    await call('POST', `/groups/${group.id}/report`, member.token, { reason: 'spam' });
    expect(summary).toHaveBeenLastCalledWith(1);
    await call('POST', `/groups/${group.id}/report`, visitor.token, {
      reason: 'other',
      details: 'Advertises paid courses.',
    });
    expect(summary).toHaveBeenLastCalledWith(2);
    const badge = await dash('GET', '/admin/groups/summary', viewer);
    expect(badge.statusCode).toBe(200);
    expect(data(badge)).toEqual({ openReports: 2 });

    const row = data<{ items: { id: string; openReportCount: number }[] }>(
      await dash('GET', '/admin/groups', token),
    ).items.find((item) => item.id === group.id);
    expect(row?.openReportCount).toBe(2);
    const detail = data<{ openReportCount: number; groupReports: GroupReportItem[] }>(
      await dash('GET', `/admin/groups/${group.id}`, viewer),
    );
    expect(detail.openReportCount).toBe(2);
    expect(detail.groupReports).toHaveLength(2);
    expect(detail.groupReports[0]).toMatchObject({
      reason: 'other',
      details: 'Advertises paid courses.',
      status: 'open',
      reporter: { id: visitor.id, fullName: 'Amara Nwosu' },
      resolvedAt: null,
      resolvedBy: null,
      resolutionNote: null,
    });
    expect(detail.groupReports[0]?.reporter.reference).toMatch(/^usr_/);
    expect(detail.groupReports[1]).toMatchObject({ reason: 'spam', details: null });
    const reportId = detail.groupReports[1]?.id ?? '';
    const resolve = (by: string, body: object, id = reportId) =>
      dash('POST', `/admin/groups/${group.id}/reports/${id}/resolve`, by, body);

    expect((await resolve(viewer, { note: 'Looked into it.' })).statusCode).toBe(403);
    expect((await resolve(token, { note: '   ' })).statusCode).toBe(400);
    expect((await resolve(token, { note: 'x'.repeat(501) })).statusCode).toBe(400);
    expect(
      (await resolve(token, { note: 'Fine.' }, '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e')).statusCode,
    ).toBe(404);
    expect((await resolve(token, { note: 'Fine.' }, 'not-a-uuid')).statusCode).toBe(404);
    const otherGroup = await createGroup(owner, { name: 'Anatomy crew' });
    const elsewhere = await dash(
      'POST',
      `/admin/groups/${otherGroup.id}/reports/${reportId}/resolve`,
      token,
      { note: 'Fine.' },
    );
    expect(elsewhere.statusCode).toBe(404);

    const resolved = await resolve(token, { note: '  Spoke to the owner; the name changed.  ' });
    expect(resolved.statusCode).toBe(200);
    const after = data<{ openReportCount: number; groupReports: GroupReportItem[] }>(resolved);
    expect(after.openReportCount).toBe(1);
    const item = after.groupReports.find((r) => r.id === reportId);
    expect(item).toMatchObject({
      status: 'resolved',
      resolvedBy: { fullName: 'Grace Hopper' },
      resolutionNote: 'Spoke to the owner; the name changed.',
    });
    expect(typeof item?.resolvedAt).toBe('string');
    expect(summary).toHaveBeenLastCalledWith(1);
    expect(data(await dash('GET', '/admin/groups/summary', token))).toEqual({ openReports: 1 });
    summary.mockRestore();

    const twice = await resolve(token, { note: 'Again.' });
    expect(twice.statusCode).toBe(409);
    expect(errorOf(twice).code).toBe('admin_groups.already_resolved');
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'admin.groups.report_resolved' },
    });
    expect(audit.metadata).toMatchObject({
      groupId: group.id,
      reportId,
      note: 'Spoke to the owner; the name changed.',
    });
    // The reporter can report the group again now that their report is resolved.
    const again = await call('POST', `/groups/${group.id}/report`, member.token, {
      reason: 'spam',
    });
    expect(again.statusCode).toBe(204);
  });
});

describe('Account plan', () => {
  it('lets administrators set Free or Plus with a reason, and filters by plan', async () => {
    const token = await admin(SUPER, 'Grace', 'Hopper');
    const person = await candidate('Chiamaka', 'Eze');
    await candidate('Chidi', 'Okafor');

    const noReason = await dash('PATCH', `/admin/users/${person.id}/plan`, token, { plan: 'plus' });
    expect(noReason.statusCode).toBe(400);
    const changed = await dash('PATCH', `/admin/users/${person.id}/plan`, token, {
      plan: 'plus',
      reason: 'Early access to study groups.',
    });
    expect(changed.statusCode).toBe(200);
    expect(data<{ plan: string; planUpdatedAt: string }>(changed)).toMatchObject({
      userId: person.id,
      plan: 'plus',
    });
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'admin.users.plan_changed' },
    });
    expect(audit.metadata).toMatchObject({ userId: person.id, from: 'free', to: 'plus' });

    const plus = data<{ items: { id: string; plan: string }[]; total: number }>(
      await dash('GET', '/admin/users?plan=plus', token),
    );
    expect(plus.items.map((item) => item.id)).toEqual([person.id]);
    expect(plus.items[0]?.plan).toBe('plus');
    const free = data<{ items: { plan: string }[] }>(
      await dash('GET', '/admin/users?plan=free', token),
    );
    expect(free.items.every((item) => item.plan === 'free')).toBe(true);
    expect(free.items).toHaveLength(1);

    const group = await call('POST', '/groups', person.token, {
      name: 'Anatomy crew',
      visibility: 'inviteOnly',
    });
    expect(group.statusCode).toBe(201);
  });
});

describe('Account erasure and groups', () => {
  it('passes an erased owner’s group to the longest-standing moderator', async () => {
    const owner = await candidate('Chiamaka', 'Eze', { plan: 'PLUS' });
    const member = await candidate('Chidi', 'Okafor');
    const moderator = await candidate('Amara', 'Nwosu');
    const group = await createGroup(owner);
    const alone = await createGroup(owner, { name: 'Only me here' });
    await join(member, group.id);
    await join(moderator, group.id);
    await call('PATCH', `/groups/${group.id}/members/${moderator.id}`, owner.token, {
      role: 'moderator',
    });
    // Their reports go with the account; reports about their groups stay.
    await givePlus(t.prisma, moderator.id);
    const elsewhere = await createGroup(moderator, { name: 'Pharmacology nights' });
    expect(
      (await call('POST', `/groups/${elsewhere.id}/report`, owner.token, { reason: 'spam' }))
        .statusCode,
    ).toBe(204);
    expect(
      (await call('POST', `/groups/${group.id}/report`, member.token, { reason: 'spam' }))
        .statusCode,
    ).toBe(204);

    const now = new Date();
    await t.prisma.user.update({ where: { id: owner.id }, data: { status: 'DEACTIVATED' } });
    await t.prisma.userDeactivationRequest.create({
      data: {
        userId: owner.id,
        reason: 'other',
        status: 'APPROVED',
        requestedAt: new Date(now.getTime() - 31 * 86_400_000),
        dueAt: now,
        eraseAt: new Date(now.getTime() - 1000),
      },
    });
    expect(await t.app.get(AccountErasureService).eraseDueAccounts(now)).toBe(1);

    const detail = data<GroupDetail>(await call('GET', `/groups/${group.id}`, member.token));
    expect(detail.owner?.id).toBe(moderator.id);
    expect(detail.memberCount).toBe(2);
    const deleted = await t.prisma.studyGroup.findUniqueOrThrow({ where: { id: alone.id } });
    expect(deleted.status).toBe('DELETED');
    expect(await t.prisma.groupReport.count({ where: { reporterId: owner.id } })).toBe(0);
    expect(await t.prisma.groupReport.count({ where: { groupId: group.id } })).toBe(1);
  });
});

describe('Groups documentation', () => {
  it('documents every endpoint under the Groups tag', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const expected: Record<string, string[]> = {
      '/api/v1/groups': ['get', 'post'],
      '/api/v1/groups/discover': ['get'],
      '/api/v1/groups/invitations': ['get'],
      '/api/v1/groups/invitations/{id}/accept': ['post'],
      '/api/v1/groups/invitations/{id}/decline': ['post'],
      '/api/v1/groups/{id}': ['get', 'patch', 'delete'],
      '/api/v1/groups/{id}/join': ['post'],
      '/api/v1/groups/{id}/leave': ['post'],
      '/api/v1/groups/{id}/invitations': ['post'],
      '/api/v1/groups/{id}/invitations/{invitationId}': ['delete'],
      '/api/v1/groups/{id}/members/{userId}': ['patch', 'delete'],
      '/api/v1/groups/{id}/transfer': ['post'],
      '/api/v1/groups/{id}/report': ['post'],
    };
    for (const [path, methods] of Object.entries(expected)) {
      const item = document.paths[path] as Record<string, { tags?: string[] }> | undefined;
      expect(item).toBeDefined();
      for (const method of methods) expect(item?.[method]?.tags).toEqual(['Groups']);
    }
    const discover = document.paths['/api/v1/groups/discover']?.get;
    const includeJoined = discover?.parameters?.find(
      (parameter) => 'name' in parameter && parameter.name === 'includeJoined',
    );
    expect(includeJoined).toMatchObject({ in: 'query', required: false });
    expect(discover?.description).toContain('includeJoined=true');
  });

  it('documents every endpoint under the Admin groups tag, and the plan change', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const expected: Record<string, string[]> = {
      '/api/v1/admin/groups': ['get'],
      '/api/v1/admin/groups/summary': ['get'],
      '/api/v1/admin/groups/{id}': ['get'],
      '/api/v1/admin/groups/{id}/suspend': ['post'],
      '/api/v1/admin/groups/{id}/restore': ['post'],
      '/api/v1/admin/groups/{id}/delete': ['post'],
      '/api/v1/admin/groups/{id}/members/{userId}/remove': ['post'],
      '/api/v1/admin/groups/{id}/transfer': ['post'],
      '/api/v1/admin/groups/{id}/reports/{reportId}/resolve': ['post'],
    };
    for (const [path, methods] of Object.entries(expected)) {
      const item = document.paths[path] as Record<string, { tags?: string[] }> | undefined;
      expect(item).toBeDefined();
      for (const method of methods) expect(item?.[method]?.tags).toEqual(['Admin groups']);
    }
    const plan = document.paths['/api/v1/admin/users/{id}/plan'] as Record<
      string,
      { tags?: string[] }
    >;
    expect(plan.patch?.tags).toEqual(['Admin users']);
  });
});
