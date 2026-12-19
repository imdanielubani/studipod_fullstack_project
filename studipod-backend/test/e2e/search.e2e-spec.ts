import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { createTestApp, DASHBOARD_ORIGIN, resetState, type TestApp } from './support/test-app';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const EXAM = 'gb-final-frca';
const OTHER_EXAM = 'gb-primary-frca';
const HOUR = 3_600_000;

jest.setTimeout(90_000);

let t: TestApp;
let sessions: CandidateSessionService;

interface Person {
  id: string;
  token: string;
}

interface Item {
  id: string;
  title: string;
  subtitle: string | null;
  initials: string | null;
  photoUrl: string | null;
  relation?: string;
  isMine?: boolean;
  memberCount?: number;
  startsAt?: string;
  status?: string;
  kind?: string;
}

interface Section {
  type: string;
  items: Item[];
  nextCursor: string | null;
}

interface SearchResult {
  query: string;
  sections: Section[];
}

function call(method: 'GET' | 'PUT' | 'POST', path: string, token?: string, body?: object) {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin: DASHBOARD_ORIGIN,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{ error: { code: string; details?: { field: string; issue: string }[] } }>().error;

async function search(person: Person, query: string): Promise<SearchResult> {
  const response = await call('GET', `/search?${query}`, person.token);
  expect(response.statusCode).toBe(200);
  return data<SearchResult>(response);
}

async function section(person: Person, type: string, q: string): Promise<Item[]> {
  const result = await search(person, `q=${encodeURIComponent(q)}&types=${type}&limit=20`);
  return result.sections.find((entry) => entry.type === type)?.items ?? [];
}

const titles = (items: readonly Item[]) => items.map((item) => item.title);

/** A verified candidate who finished onboarding (Final FRCA unless told otherwise). */
async function candidate(
  firstName: string,
  lastName: string,
  options: { exam?: string; visibility?: string; onboarded?: boolean; photoKey?: string } = {},
): Promise<Person> {
  const user = await t.prisma.user.create({
    data: {
      email: `${firstName}.${lastName}.${Math.random().toString(36).slice(2, 6)}@example.com`
        .toLowerCase()
        .normalize('NFKD')
        .replace(/\p{Diacritic}/gu, ''),
      firstName,
      lastName,
      emailVerifiedAt: new Date(),
      photoKey: options.photoKey ?? null,
    },
  });
  const token = (await sessions.start(user, CONTEXT, { persistent: true })).view.accessToken;
  if (options.onboarded === false) return { id: user.id, token };
  await t.prisma.candidateOnboarding.create({
    data: {
      userId: user.id,
      finishedAt: new Date(),
      answers: {
        exam: { exams: [{ examId: options.exam ?? EXAM, month: '2027-09' }] },
        visibility: {
          visibility: options.visibility ?? 'same-exam',
          showProfession: true,
          showEducationLevel: true,
          showExamDate: true,
        },
      },
    },
  });
  return { id: user.id, token };
}

async function partners(first: Person, second: Person): Promise<void> {
  const [userAId, userBId] = first.id < second.id ? [first.id, second.id] : [second.id, first.id];
  await t.prisma.partnership.create({ data: { userAId, userBId } });
}

async function group(
  owner: Person,
  name: string,
  visibility: 'OPEN' | 'INVITE_ONLY',
  examId: string | null = EXAM,
) {
  return t.prisma.studyGroup.create({
    data: {
      name,
      visibility,
      examId,
      members: { create: { userId: owner.id, role: 'OWNER' } },
      conversation: { create: { members: { create: { userId: owner.id } } } },
    },
  });
}

async function studySession(organiser: Person, invitee: Person, title: string, subject: string) {
  const startsAt = new Date(Date.now() + 24 * HOUR);
  return t.prisma.studySession.create({
    data: {
      organiserId: organiser.id,
      title,
      subject,
      examId: EXAM,
      status: 'CONFIRMED',
      startsAt,
      endsAt: new Date(startsAt.getTime() + HOUR),
      minutes: 60,
      participants: {
        create: [
          { userId: organiser.id, role: 'ORGANISER', response: 'ACCEPTED' },
          { userId: invitee.id, role: 'INVITEE', response: 'ACCEPTED' },
        ],
      },
    },
  });
}

beforeAll(async () => {
  t = await createTestApp();
  sessions = t.app.get(CandidateSessionService);
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
});

describe('Global search (candidates)', () => {
  it('needs a candidate access token', async () => {
    expect((await call('GET', '/search?q=sarah')).statusCode).toBe(401);
  });

  it('checks the search, the sections, the limit and the cursor', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const cases: [string, string][] = [
      ['q=a', 'q'],
      ['q=%20%20a%20%20', 'q'],
      [`q=${'a'.repeat(101)}`, 'q'],
      ['', 'q'],
      ['q=sarah&types=people,secrets', 'types'],
      ['q=sarah&limit=0', 'limit'],
      ['q=sarah&limit=21', 'limit'],
      ['q=sarah&cursor=abc', 'cursor'],
      ['q=sarah&cursor=5', 'cursor'],
      ['q=sarah&types=people,groups&cursor=5', 'cursor'],
    ];
    for (const [query, field] of cases) {
      const response = await call('GET', `/search?${query}`, daniel.token);
      expect(response.statusCode).toBe(400);
      expect(errorOf(response).code).toBe('VALIDATION_FAILED');
      expect(errorOf(response).details?.[0]?.field).toBe(field);
    }
    const trimmed = await search(daniel, 'q=%20%20sarah%20%20');
    expect(trimmed.query).toBe('sarah');
    expect(trimmed.sections.map((entry) => entry.type)).toEqual([
      'people',
      'exams',
      'groups',
      'sessions',
      'chats',
    ]);
    const some = await search(daniel, 'q=sarah&types=chats,people');
    expect(some.sections.map((entry) => entry.type)).toEqual(['people', 'chats']);
  });

  it('is rate limited like every other read', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const first = await call('GET', '/search?q=sarah', daniel.token);
    const second = await call('GET', '/search?q=sarah', daniel.token);
    expect(first.statusCode).toBe(200);
    expect(Number(first.headers['x-ratelimit-limit'])).toBe(10_000);
    expect(Number(second.headers['x-ratelimit-remaining'])).toBeLessThan(
      Number(first.headers['x-ratelimit-remaining']),
    );
  });

  it('finds people the candidate may see, ranked, with their photo', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const exact = await candidate('Sarah', 'Kelly', { photoKey: 'photos/sarah.webp' });
    await candidate('Sarahbeth', 'Moore');
    await candidate('Ama', 'Sarahson');
    await candidate('Chloé', 'Martin');

    // Both names start with "sarah"; a later word starting with it comes after them.
    const found = titles(await section(daniel, 'people', 'sarah'));
    expect(found.slice(0, 2).sort()).toEqual(['Sarah Kelly', 'Sarahbeth Moore']);
    expect(found.slice(2)).toEqual(['Ama Sarahson']);
    const kelly = await section(daniel, 'people', 'sarah kelly');
    expect(kelly[0]).toMatchObject({
      id: exact.id,
      title: 'Sarah Kelly',
      subtitle: 'Final FRCA',
      initials: 'SK',
      relation: 'none',
    });
    expect(kelly[0]?.photoUrl).toContain('photos/sarah.webp');
    // Any case, accents ignored, both ways.
    expect(titles(await section(daniel, 'people', 'CHLOE'))).toEqual(['Chloé Martin']);
    expect(titles(await section(daniel, 'people', 'chloé mar'))).toEqual(['Chloé Martin']);
    // Every word must appear.
    expect(await section(daniel, 'people', 'sarah zzz')).toEqual([]);
    // Never themselves.
    expect(await section(daniel, 'people', 'daniel')).toEqual([]);
  });

  it('ranks exact names, then names starting with the search, then words, then the rest', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    await candidate('Ama', 'Annabel');
    await candidate('Anna', 'Bell');
    await candidate('Annabel', 'Lee');
    await candidate('Zara', 'Anna');
    const found = titles(await section(daniel, 'people', 'anna'));
    // "Anna Bell" starts with it; "Annabel Lee" too; "Zara Anna" and "Ama Annabel" have a word starting with it.
    expect(found.slice(0, 2).sort()).toEqual(['Anna Bell', 'Annabel Lee']);
    expect(found.slice(2).sort()).toEqual(['Ama Annabel', 'Zara Anna']);
    const exact = titles(await section(daniel, 'people', 'anna bell'));
    expect(exact[0]).toBe('Anna Bell');
  });

  it('keeps hidden, blocked, inactive and unfinished people out', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    await candidate('Hidden', 'Person', { visibility: 'invite-only' });
    await candidate('Other', 'Person', { exam: OTHER_EXAM });
    await candidate('Unfinished', 'Person', { onboarded: false });
    const blocker = await candidate('Blocker', 'Person');
    const blockedOne = await candidate('Blocked', 'Person');
    const gone = await candidate('Deactivated', 'Person');
    const suspended = await candidate('Suspended', 'Person');
    const unverified = await candidate('Unverified', 'Person');
    const visible = await candidate('Visible', 'Person');
    await t.prisma.userBlock.create({
      data: { blockerId: blocker.id, blockedId: daniel.id, source: 'MESSAGES' },
    });
    await t.prisma.userBlock.create({
      data: { blockerId: daniel.id, blockedId: blockedOne.id, source: 'MESSAGES' },
    });
    await t.prisma.user.update({ where: { id: gone.id }, data: { status: 'DEACTIVATED' } });
    await t.prisma.user.update({ where: { id: suspended.id }, data: { status: 'SUSPENDED' } });
    await t.prisma.user.update({ where: { id: unverified.id }, data: { emailVerifiedAt: null } });

    const found = await section(daniel, 'people', 'person');
    expect(found.map((item) => item.id)).toEqual([visible.id]);
  });

  it('finds partners and requests, even invite only, partners first', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const partner = await candidate('Grace', 'Hidden', {
      visibility: 'invite-only',
      exam: OTHER_EXAM,
    });
    const asker = await candidate('Grace', 'Asking', { visibility: 'invite-only' });
    await candidate('Grace', 'Stranger', { visibility: 'invite-only' });
    await partners(daniel, partner);
    await t.prisma.connectionRequest.create({
      data: {
        senderId: asker.id,
        recipientId: daniel.id,
        examId: EXAM,
        matchPercent: 80,
        expiresAt: new Date(Date.now() + 24 * HOUR),
      },
    });
    const found = await section(daniel, 'people', 'grace');
    expect(found.map((item) => [item.title, item.relation])).toEqual([
      ['Grace Hidden', 'connected'],
      ['Grace Asking', 'received'],
    ]);
    // A partner blocked either way disappears.
    await t.prisma.userBlock.create({
      data: { blockerId: partner.id, blockedId: daniel.id, source: 'MESSAGES' },
    });
    expect(titles(await section(daniel, 'people', 'grace'))).toEqual(['Grace Asking']);
  });

  it('takes % and _ as typed', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    await candidate('Percy', 'Lowe');
    const owner = await candidate('Owner', 'Person');
    await group(owner, '100% pass rate', 'OPEN');
    await group(owner, '1000 pass rate', 'OPEN');
    await group(owner, 'Snake_case club', 'OPEN');
    await group(owner, 'Snakexcase club', 'OPEN');
    expect(await section(daniel, 'people', '%%')).toEqual([]);
    expect(await section(daniel, 'people', '__')).toEqual([]);
    expect(titles(await section(daniel, 'groups', '0%'))).toEqual(['100% pass rate']);
    expect(titles(await section(daniel, 'groups', 'e_c'))).toEqual(['Snake_case club']);
  });

  it('finds exams the directory lists, the candidate’s own first', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const found = await section(daniel, 'exams', 'frca');
    expect(found.length).toBeGreaterThanOrEqual(2);
    expect(found[0]).toMatchObject({ id: EXAM, isMine: true });
    expect(found.find((item) => item.id === OTHER_EXAM)?.isMine).toBe(false);
    expect(found[0]?.subtitle).toContain('United Kingdom');
    const exact = await section(daniel, 'exams', 'final frca');
    expect(exact[0]?.id).toBe(EXAM);
  });

  it('finds the candidate’s groups and open ones for their exams, never others’ invite-only groups', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const owner = await candidate('Owner', 'Person');
    const blocker = await candidate('Blocker', 'Person');
    await group(owner, 'Pharmacology open circle', 'OPEN');
    await group(owner, 'Pharmacology secret circle', 'INVITE_ONLY');
    await group(owner, 'Pharmacology other exam', 'OPEN', OTHER_EXAM);
    const mine = await group(owner, 'Pharmacology inner circle', 'INVITE_ONLY');
    await t.prisma.groupMember.create({
      data: { groupId: mine.id, userId: daniel.id, role: 'MEMBER' },
    });
    await group(blocker, 'Pharmacology blocked circle', 'OPEN');
    await t.prisma.userBlock.create({
      data: { blockerId: daniel.id, blockedId: blocker.id, source: 'MESSAGES' },
    });
    const deleted = await group(owner, 'Pharmacology deleted circle', 'OPEN');
    await t.prisma.studyGroup.update({
      where: { id: deleted.id },
      data: { status: 'DELETED', deletedAt: new Date() },
    });

    const found = await section(daniel, 'groups', 'pharmacology');
    expect(titles(found)).toEqual(['Pharmacology inner circle', 'Pharmacology open circle']);
    expect(found[0]).toMatchObject({ isMine: true, memberCount: 2, subtitle: 'Final FRCA' });
    expect(found[1]).toMatchObject({ isMine: false, memberCount: 1 });
  });

  it('finds only the candidate’s own sessions, by title or subject', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const sarah = await candidate('Sarah', 'Kelly');
    const others = await candidate('Other', 'Person');
    const mine = await studySession(daniel, sarah, 'Pharmacology viva practice', 'Pharmacology');
    await studySession(sarah, daniel, 'Mock exam', 'Physiology');
    await studySession(sarah, others, 'Pharmacology for others', 'Pharmacology');

    const found = await section(daniel, 'sessions', 'pharmacology');
    expect(found.map((item) => item.id)).toEqual([mine.id]);
    expect(found[0]).toMatchObject({ status: 'confirmed', subtitle: 'Pharmacology' });
    expect(titles(await section(daniel, 'sessions', 'physio'))).toEqual(['Mock exam']);
  });

  it('finds only the candidate’s own chats, never a request waiting for them', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const chiamaka = await candidate('Chiamaka', 'Eze', { photoKey: 'photos/chiamaka.webp' });
    const asker = await candidate('Chiamaka', 'Asker');
    const outsider = await candidate('Chiamaka', 'Outsider');
    const stranger = await candidate('Stranger', 'Person');
    await partners(daniel, chiamaka);
    const opened = await call('POST', '/messages/conversations', daniel.token, {
      partnerId: chiamaka.id,
    });
    const conversationId = data<{ id: string }>(opened).id;
    // A request from Chiamaka Asker waits for Daniel's answer.
    const request = await call('POST', '/messages/conversations', asker.token, {
      partnerId: daniel.id,
    });
    const requestId = data<{ id: string }>(request).id;
    await call('POST', `/messages/conversations/${requestId}/messages`, asker.token, {
      text: 'Hello Daniel',
    });
    // Someone else's chat.
    await partners(outsider, stranger);
    await call('POST', '/messages/conversations', stranger.token, { partnerId: outsider.id });
    const studyGroup = await group(chiamaka, 'Chiamaka study club', 'INVITE_ONLY');
    await t.prisma.groupMember.create({
      data: { groupId: studyGroup.id, userId: daniel.id, role: 'MEMBER' },
    });
    const groupChat = await t.prisma.conversation.findUniqueOrThrow({
      where: { groupId: studyGroup.id },
    });
    await t.prisma.conversationMember.create({
      data: { conversationId: groupChat.id, userId: daniel.id },
    });

    const found = await section(daniel, 'chats', 'chiamaka');
    expect(found.map((item) => [item.id, item.title, item.kind])).toEqual(
      expect.arrayContaining([
        [conversationId, 'Chiamaka Eze', 'direct'],
        [groupChat.id, 'Chiamaka study club', 'group'],
      ]),
    );
    expect(found).toHaveLength(2);
    expect(found.find((item) => item.kind === 'direct')?.photoUrl).toContain(
      'photos/chiamaka.webp',
    );
    // The asker finds the request they sent.
    expect(titles(await section(asker, 'chats', 'daniel'))).toEqual(['Daniel Ubani']);
  });

  it('pages one section with the cursor', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    for (const last of ['Adams', 'Brown', 'Clark', 'Davis', 'Evans', 'Fox', 'Green']) {
      await candidate('Tola', last);
    }
    const first = await search(daniel, 'q=tola&types=people&limit=5');
    const page = first.sections[0];
    expect(page?.items).toHaveLength(5);
    expect(page?.nextCursor).toBe('5');
    const next = await search(daniel, `q=tola&types=people&limit=5&cursor=${page?.nextCursor}`);
    expect(next.sections[0]?.items).toHaveLength(2);
    expect(next.sections[0]?.nextCursor).toBeNull();
    const all = [...(page?.items ?? []), ...(next.sections[0]?.items ?? [])].map((i) => i.id);
    expect(new Set(all).size).toBe(7);
    // The pop-up's default: 5 per section.
    const popup = await search(daniel, 'q=tola');
    expect(popup.sections[0]?.items).toHaveLength(5);
  });
});
