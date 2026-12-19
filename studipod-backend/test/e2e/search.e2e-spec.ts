import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  TEST_PRIVATE_URL,
  type TestApp,
} from './support/test-app';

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
  thumbnailUrl?: string | null;
  createdAt?: string;
  authorId?: string;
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

/** A Feed post or reel, shared `ageHours` ago (live and for everyone unless told otherwise). */
async function feedPost(
  author: Person,
  text: string,
  options: {
    kind?: 'POST' | 'REEL';
    audience?: 'EVERYONE' | 'EXAM' | 'PARTNERS';
    examId?: string;
    status?: 'LIVE' | 'HIDDEN' | 'REMOVED';
    ageHours?: number;
    photoKey?: string;
    posterKey?: string;
  } = {},
) {
  const at = new Date(Date.now() - (options.ageHours ?? 1) * HOUR);
  const kind = options.kind ?? 'POST';
  return t.prisma.feedPost.create({
    data: {
      kind,
      authorId: author.id,
      text,
      audience: options.audience ?? 'EVERYONE',
      status: options.status ?? 'LIVE',
      publishedAt: at,
      createdAt: at,
      ...(kind === 'REEL'
        ? {
            videoKey: `feed/${author.id}/reel.mp4`,
            videoContentType: 'video/mp4',
            durationSeconds: 20,
            posterKey: options.posterKey ?? null,
          }
        : {}),
      ...(options.examId ? { exams: { create: { examId: options.examId } } } : {}),
      ...(options.photoKey
        ? {
            photos: {
              create: {
                position: 1,
                fileKey: options.photoKey,
                fileName: 'photo.jpg',
                sizeBytes: 1000,
                contentType: 'image/jpeg',
              },
            },
          }
        : {}),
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
      'posts',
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
  it('finds posts and reels by caption or author, with the author, a preview and the time', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const chloe = await candidate('Chloé', 'Martin', { photoKey: 'photos/chloe.webp' });
    const post = await feedPost(chloe, 'Pharmacology flashcards for tonight', {
      photoKey: `feed/${chloe.id}/one.jpg`,
    });
    const reel = await feedPost(chloe, 'Quick pharmacology recap', {
      kind: 'REEL',
      posterKey: `feed/${chloe.id}/reel-cover.png`,
      ageHours: 2,
    });
    await feedPost(chloe, 'Nothing to see here');

    const found = await section(daniel, 'posts', 'pharmacology');
    expect(found.map((item) => [item.id, item.kind])).toEqual([
      [post.id, 'post'],
      [reel.id, 'reel'],
    ]);
    expect(found[0]).toMatchObject({
      title: 'Pharmacology flashcards for tonight',
      subtitle: 'Chloé Martin',
      initials: 'CM',
      authorId: chloe.id,
      createdAt: post.publishedAt?.toISOString(),
    });
    expect(found[0]?.photoUrl).toContain('photos/chloe.webp');
    expect(found[0]?.thumbnailUrl).toContain(`${TEST_PRIVATE_URL}/feed/${chloe.id}/one.jpg`);
    expect(found[1]?.thumbnailUrl).toContain(`feed/${chloe.id}/reel-cover.png`);
    // By the author's name, accents ignored, words split between name and caption.
    expect(await section(daniel, 'posts', 'chloe')).toHaveLength(3);
    expect((await section(daniel, 'posts', 'recap martin')).map((item) => item.id)).toEqual([
      reel.id,
    ]);
  });

  it('ranks captions by match, then newest first, and finds older posts profiles keep', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const amara = await candidate('Amara', 'Obi');
    const old = await feedPost(amara, 'Anatomy', { ageHours: 72 });
    const newer = await feedPost(amara, 'My anatomy notes', { ageHours: 1 });
    const older = await feedPost(amara, 'Anatomy notes', { ageHours: 5 });
    const newest = await feedPost(amara, 'Neuroanatomy tips', { ageHours: 0.5 });
    expect((await section(daniel, 'posts', 'anatomy')).map((item) => item.id)).toEqual([
      old.id,
      older.id,
      newer.id,
      newest.id,
    ]);
  });

  it('keeps out what the Feed hides: muted, unfollowed, hidden, blocked either way, removed and inactive', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const muted = await candidate('Muted', 'Person');
    const unfollowed = await candidate('Unfollowed', 'Partner');
    const blocked = await candidate('Blocked', 'Person');
    const blocker = await candidate('Blocker', 'Person');
    const gone = await candidate('Deactivated', 'Person');
    const friend = await candidate('Friendly', 'Person');
    await partners(daniel, unfollowed);
    await feedPost(muted, 'Cardiology muted');
    await feedPost(unfollowed, 'Cardiology unfollowed');
    await feedPost(blocked, 'Cardiology blocked');
    await feedPost(blocker, 'Cardiology blocker');
    await feedPost(gone, 'Cardiology deactivated');
    await feedPost(friend, 'Cardiology removed', { status: 'REMOVED' });
    await feedPost(friend, 'Cardiology hidden', { status: 'HIDDEN' });
    const dismissed = await feedPost(friend, 'Cardiology dismissed');
    const shown = await feedPost(friend, 'Cardiology shown');
    await t.prisma.feedMute.create({ data: { userId: daniel.id, mutedId: muted.id } });
    await t.prisma.feedUnfollow.create({ data: { userId: daniel.id, partnerId: unfollowed.id } });
    await t.prisma.userBlock.create({
      data: { blockerId: daniel.id, blockedId: blocked.id, source: 'PROFILE' },
    });
    await t.prisma.userBlock.create({
      data: { blockerId: blocker.id, blockedId: daniel.id, source: 'PROFILE' },
    });
    await t.prisma.user.update({ where: { id: gone.id }, data: { status: 'SUSPENDED' } });
    await t.prisma.feedDismissal.create({
      data: { postId: dismissed.id, userId: daniel.id, kind: 'HIDE' },
    });

    expect(titles(await section(daniel, 'posts', 'cardiology'))).toEqual(['Cardiology shown']);
    expect((await section(daniel, 'posts', 'cardiology'))[0]?.id).toBe(shown.id);
    // Blocks work both ways: neither side finds the other's posts, only their own.
    await feedPost(daniel, 'Oncology by Daniel');
    await feedPost(blocked, 'Oncology by the blocked');
    await feedPost(blocker, 'Oncology by the blocker');
    expect(titles(await section(daniel, 'posts', 'oncology'))).toEqual(['Oncology by Daniel']);
    for (const person of [blocked, blocker]) {
      expect(titles(await section(person, 'posts', 'oncology'))).not.toContain(
        'Oncology by Daniel',
      );
    }
    // Muting is the searcher's own choice: others still find the muted person's posts.
    expect(titles(await section(friend, 'posts', 'cardiology muted'))).toEqual([
      'Cardiology muted',
    ]);
  });

  it('follows the audience: partners only for partners, exam posts for that exam', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const partner = await candidate('Tunde', 'Bello');
    const stranger = await candidate('Ngozi', 'Eze', { exam: OTHER_EXAM });
    await partners(daniel, partner);
    await feedPost(partner, 'Revision partners only', { audience: 'PARTNERS' });
    await feedPost(stranger, 'Revision partners stranger', { audience: 'PARTNERS' });
    await feedPost(stranger, 'Revision for my exam', { audience: 'EXAM', examId: OTHER_EXAM });
    await feedPost(stranger, 'Revision for your exam', { audience: 'EXAM', examId: EXAM });
    expect(titles(await section(daniel, 'posts', 'revision')).sort()).toEqual([
      'Revision for your exam',
      'Revision partners only',
    ]);
  });

  it('finds the candidate’s own live posts, never their removed or hidden ones', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    await feedPost(daniel, 'Surgery checklist', { audience: 'PARTNERS' });
    await feedPost(daniel, 'Surgery removed', { status: 'REMOVED' });
    await feedPost(daniel, 'Surgery hidden', { status: 'HIDDEN' });
    expect(titles(await section(daniel, 'posts', 'surgery'))).toEqual(['Surgery checklist']);
  });

  it('takes % and _ in post searches as typed, and cuts long captions around the match', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const amara = await candidate('Amara', 'Obi');
    await feedPost(amara, 'Scored 100% on the mock');
    await feedPost(amara, 'Scored 1000 on the mock');
    await feedPost(amara, 'file_name for notes');
    await feedPost(amara, 'filename for notes');
    expect(titles(await section(daniel, 'posts', '100%'))).toEqual(['Scored 100% on the mock']);
    expect(titles(await section(daniel, 'posts', 'file_name'))).toEqual(['file_name for notes']);
    const long = `${'Plenty of words before it. '.repeat(10)}Endocrinology is the topic ${'with lots after. '.repeat(10)}`;
    await feedPost(amara, long);
    const [cut] = await section(daniel, 'posts', 'endocrinology');
    expect(cut?.title).toContain('Endocrinology is the topic');
    expect(cut?.title.startsWith('…')).toBe(true);
    expect(cut?.title.length).toBeLessThanOrEqual(122);
  });

  it('pages posts with the cursor', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const amara = await candidate('Amara', 'Obi');
    for (let index = 0; index < 7; index += 1) {
      await feedPost(amara, `Histology slide ${index}`, { ageHours: index + 1 });
    }
    const first = await search(daniel, 'q=histology&types=posts&limit=5');
    expect(first.sections[0]?.items).toHaveLength(5);
    expect(first.sections[0]?.nextCursor).toBe('5');
    const next = await search(daniel, 'q=histology&types=posts&limit=5&cursor=5');
    expect(titles(next.sections[0]?.items ?? [])).toEqual([
      'Histology slide 5',
      'Histology slide 6',
    ]);
    expect(next.sections[0]?.nextCursor).toBeNull();
  });
});
