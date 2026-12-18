import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

// Feed activity notices against the database: likes (grouped per post, each person once),
// comments and replies (one notice per person per comment), likes on comments (grouped per
// comment, each person once), links that open at the comment, blocks and the "feed" group.

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const FRCA = 'gb-final-frca';

jest.setTimeout(120_000);

let t: TestApp;
let sessions: CandidateSessionService;

interface Person {
  id: string;
  token: string;
}

interface Notice {
  type: string;
  title: string;
  body: string;
  href: string;
  isUnread: boolean;
  actor: { id: string; name: string } | null;
}

interface Comment {
  id: string;
}

interface Preferences {
  groups: { group: string; email: boolean; push: boolean; canChange: boolean }[];
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
function call(
  method: Method,
  path: string,
  token?: string,
  body?: object,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin: WEBAPP_ORIGIN,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;

/** Feed activity notices in the person's inbox, newest first. */
async function feedInbox(person: Person): Promise<Notice[]> {
  const response = await call('GET', '/notifications', person.token);
  expect(response.statusCode).toBe(200);
  return data<{ items: Notice[] }>(response).items.filter((item) =>
    ['feed.like', 'feed.comment', 'feed.reply', 'feed.comment-like'].includes(item.type),
  );
}

/** A verified candidate preparing for Final FRCA. */
async function candidate(firstName: string, lastName: string): Promise<Person> {
  const user = await t.prisma.user.create({
    data: {
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
      firstName,
      lastName,
      emailVerifiedAt: new Date(),
      onboarding: {
        create: {
          answers: { exam: { exams: [{ examId: FRCA, month: null }] } },
          completedSteps: ['exam'],
          answeredSteps: ['exam'],
          finishedAt: new Date(),
        },
      },
    },
  });
  const token = (await sessions.start(user, CONTEXT, { persistent: true })).view.accessToken;
  return { id: user.id, token };
}

/** A live post or reel shared with everyone. */
async function livePost(
  author: Person,
  text = 'My oxygen cascade notes',
  kind: 'POST' | 'REEL' = 'POST',
): Promise<string> {
  const post = await t.prisma.feedPost.create({
    data: {
      kind,
      authorId: author.id,
      text,
      audience: 'EVERYONE',
      status: 'LIVE',
      publishedAt: new Date(),
      ...(kind === 'REEL'
        ? { videoKey: 'feed/reels/clip.mp4', durationSeconds: 30, videoContentType: 'video/mp4' }
        : {}),
    },
  });
  return post.id;
}

async function comment(
  person: Person,
  postId: string,
  text: string,
  parentId?: string,
): Promise<Comment> {
  const response = await call('POST', `/feed/posts/${postId}/comments`, person.token, {
    text,
    ...(parentId ? { parentId } : {}),
  });
  expect(response.statusCode).toBe(201);
  return data<Comment>(response);
}

async function likeComment(person: Person, commentId: string, isLiked = true): Promise<void> {
  const response = await call(
    isLiked ? 'PUT' : 'DELETE',
    `/feed/comments/${commentId}/like`,
    person.token,
  );
  expect(response.statusCode).toBe(200);
}

async function like(person: Person, postId: string, isLiked = true): Promise<void> {
  const response = await call(
    isLiked ? 'PUT' : 'DELETE',
    `/feed/posts/${postId}/like`,
    person.token,
  );
  expect(response.statusCode).toBe(200);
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

describe('Feed notifications: likes', () => {
  it('tells the author once per person, grouped per post, opening the post', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const tunde = await candidate('Tunde', 'Bello');
    const postId = await livePost(amara);

    await like(chidi, postId);
    expect(await feedInbox(amara)).toEqual([
      expect.objectContaining({
        type: 'feed.like',
        title: 'Chidi Okafor liked your post',
        body: 'My oxygen cascade notes',
        href: `/feed/posts/${postId}`,
        isUnread: true,
      }),
    ]);
    expect((await feedInbox(amara))[0]?.actor).toMatchObject({
      id: chidi.id,
      name: 'Chidi Okafor',
    });

    // Liking, unliking and liking again never adds a second notice.
    await like(chidi, postId, false);
    await like(chidi, postId);
    await call('POST', '/notifications/read', amara.token, {});
    await like(chidi, postId, false);
    await like(chidi, postId);
    expect(await feedInbox(amara)).toHaveLength(1);

    // A read notice stays as it was: the next person starts a new one.
    await like(tunde, postId);
    const notices = await feedInbox(amara);
    expect(notices).toHaveLength(2);
    expect(notices[0]).toMatchObject({ title: 'Tunde Bello liked your post', isUnread: true });

    const ifeoma = await candidate('Ifeoma', 'Eze');
    await like(ifeoma, postId);
    const grouped = await feedInbox(amara);
    expect(grouped).toHaveLength(2);
    expect(grouped[0]).toMatchObject({ title: 'Ifeoma Eze and 1 other liked your post' });
  });

  it('opens a liked reel in Reels and never tells you about your own like', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const reelId = await livePost(amara, '', 'REEL');

    await like(amara, reelId);
    expect(await feedInbox(amara)).toEqual([]);

    await like(chidi, reelId);
    expect(await feedInbox(amara)).toEqual([
      expect.objectContaining({
        type: 'feed.like',
        title: 'Chidi Okafor liked your reel',
        body: 'Open it to see who liked it.',
        href: `/feed/reels?reel=${reelId}`,
      }),
    ]);
  });
});

describe('Feed notifications: comments and replies', () => {
  it('tells the post’s author and the person replied to, one notice each', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const tunde = await candidate('Tunde', 'Bello');
    const postId = await livePost(amara);

    const top = await comment(chidi, postId, 'Brilliant, saving this for Thursday.');
    expect(await feedInbox(amara)).toEqual([
      expect.objectContaining({
        type: 'feed.comment',
        title: 'Chidi Okafor commented on your post',
        body: 'Brilliant, saving this for Thursday.',
        href: `/feed/posts/${postId}?comment=${top.id}`,
      }),
    ]);

    const reply = await comment(tunde, postId, 'Same, the diagram helped me too.', top.id);
    expect(await feedInbox(chidi)).toEqual([
      expect.objectContaining({
        type: 'feed.reply',
        title: 'Tunde Bello replied to your comment',
        body: 'Same, the diagram helped me too.',
        href: `/feed/posts/${postId}?comment=${reply.id}`,
      }),
    ]);
    const forAmara = await feedInbox(amara);
    expect(forAmara.map((item) => item.type)).toEqual(['feed.comment', 'feed.comment']);
    expect(forAmara[0]).toMatchObject({ title: 'Tunde Bello commented on your post' });

    // The post's author replying: the person replied to hears it, the author nothing.
    await comment(amara, postId, 'Thanks both', reply.id);
    expect((await feedInbox(tunde)).map((item) => item.title)).toEqual([
      'Amara Nwosu replied to your comment',
    ]);
    expect(await feedInbox(amara)).toHaveLength(2);
  });

  it('sends only the reply notice when the post’s author wrote the comment replied to', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const postId = await livePost(amara, 'Ultrasound physics', 'REEL');

    const own = await comment(amara, postId, 'Ask me anything');
    expect(await feedInbox(amara)).toEqual([]);

    const asked = await comment(chidi, postId, 'How long did it take?', own.id);
    expect(await feedInbox(amara)).toEqual([
      expect.objectContaining({
        type: 'feed.reply',
        title: 'Chidi Okafor replied to your comment',
        href: `/feed/reels?reel=${postId}&comment=${asked.id}`,
      }),
    ]);
  });

  it('never tells someone who blocked the person replying', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const tunde = await candidate('Tunde', 'Bello');
    const postId = await livePost(amara);
    const top = await comment(tunde, postId, 'Good summary');
    await t.prisma.userBlock.create({
      data: { blockerId: tunde.id, blockedId: chidi.id, source: 'PROFILE' },
    });

    await comment(chidi, postId, 'I disagree', top.id);
    expect(await feedInbox(tunde)).toEqual([]);
    const forAmara = await feedInbox(amara);
    expect(forAmara[0]).toMatchObject({ title: 'Chidi Okafor commented on your post' });
  });

  it('shows no comment words once the comment is deleted', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const postId = await livePost(amara);
    const top = await comment(chidi, postId, 'Wrong answer here');
    expect((await call('DELETE', `/feed/comments/${top.id}`, chidi.token)).statusCode).toBe(204);

    expect(await feedInbox(amara)).toEqual([
      expect.objectContaining({
        type: 'feed.comment',
        body: 'Open it to read the comments.',
      }),
    ]);
  });
});

describe('Feed notifications: likes on comments', () => {
  it('tells the comment’s author once per person, grouped per comment, opening at it', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const tunde = await candidate('Tunde', 'Bello');
    const postId = await livePost(tunde);
    const mine = await comment(amara, postId, 'The diagram on slide 3 is the key one.');

    await likeComment(chidi, mine.id);
    expect(await feedInbox(amara)).toEqual([
      expect.objectContaining({
        type: 'feed.comment-like',
        title: 'Chidi Okafor liked your comment',
        body: 'The diagram on slide 3 is the key one.',
        href: `/feed/posts/${postId}?comment=${mine.id}`,
        isUnread: true,
      }),
    ]);
    expect((await feedInbox(amara))[0]?.actor).toMatchObject({ id: chidi.id });

    // Liking, unliking and liking again never adds a second notice.
    await likeComment(chidi, mine.id, false);
    await likeComment(chidi, mine.id);
    expect(await feedInbox(amara)).toHaveLength(1);

    // Another person joins the same notice while it is unread.
    await likeComment(tunde, mine.id);
    const grouped = await feedInbox(amara);
    expect(grouped).toHaveLength(1);
    expect(grouped[0]).toMatchObject({ title: 'Tunde Bello and 1 other liked your comment' });
  });

  it('opens a liked reply in Reels at the reply, never for your own like', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const reelId = await livePost(chidi, 'Ultrasound physics', 'REEL');
    const top = await comment(chidi, reelId, 'Questions welcome');
    const reply = await comment(amara, reelId, 'Which probe did you use?', top.id);

    await likeComment(amara, reply.id);
    expect((await feedInbox(amara)).filter((n) => n.type === 'feed.comment-like')).toEqual([]);

    await likeComment(chidi, reply.id);
    expect((await feedInbox(amara)).filter((n) => n.type === 'feed.comment-like')).toEqual([
      expect.objectContaining({
        title: 'Chidi Okafor liked your comment',
        body: 'Which probe did you use?',
        href: `/feed/reels?reel=${reelId}&comment=${reply.id}`,
      }),
    ]);
  });

  it('never tells across a block, and shows no words once the comment is deleted', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const tunde = await candidate('Tunde', 'Bello');
    const postId = await livePost(tunde);
    const mine = await comment(amara, postId, 'Check the oxygen cascade first.');
    await t.prisma.userBlock.create({
      data: { blockerId: chidi.id, blockedId: amara.id, source: 'PROFILE' },
    });

    // Chidi blocked Amara: the like is saved, but Amara never hears about it.
    await likeComment(chidi, mine.id);
    expect(await feedInbox(amara)).toEqual([]);

    await likeComment(tunde, mine.id);
    expect(await feedInbox(amara)).toHaveLength(1);
    expect((await call('DELETE', `/feed/comments/${mine.id}`, amara.token)).statusCode).toBe(204);
    expect(await feedInbox(amara)).toEqual([
      expect.objectContaining({
        type: 'feed.comment-like',
        title: 'Tunde Bello liked your comment',
        body: 'Open the post to see your comment.',
      }),
    ]);
  });
});

describe('Feed notifications: preferences', () => {
  it('has its own group that can be switched off for push and email', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const changed = await call('PATCH', '/notifications/preferences', amara.token, {
      groups: [{ group: 'feed', push: false }],
    });
    expect(changed.statusCode).toBe(200);
    expect(data<Preferences>(changed).groups.find((item) => item.group === 'feed')).toEqual({
      group: 'feed',
      email: true,
      push: false,
      canChange: true,
    });
  });
});
