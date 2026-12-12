import { afterEach, describe, expect, it, vi } from 'vitest';

import { MESSAGES_ERROR_CODES } from '@/features/messaging/api';
import {
  conversationsPageSchema,
  createHttpMessagesApi,
  messagesPageSchema,
  messagesSearch,
} from '@/features/messaging/api/http-messages-api';
import { createMockMessagesApi } from '@/features/messaging/api/mock-messages-api';
import { messagesProblemOf } from '@/features/messaging/hooks/use-messages';
import { ApiError } from '@/lib/api/api-error';

import { conversationView, messageView } from './message-fixtures';

const BASE = 'http://api.test/api/v1';

function serve(status: number, body: unknown) {
  const fetch = vi.fn(() =>
    Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const call = (fetch: ReturnType<typeof serve>, index = 0) =>
  fetch.mock.calls[index] as unknown as [string, RequestInit];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('messages contract', () => {
  it('reads the list with the unread total and a restriction', () => {
    const parsed = conversationsPageSchema.parse({
      items: [conversationView()],
      unreadTotal: 1,
      restriction: { until: '2026-12-19T10:00:00.000Z' },
    });
    expect(parsed.items[0]?.partner.fullName).toBe('Sarah Kingsley');
    expect(parsed.restriction?.until).toBe('2026-12-19T10:00:00.000Z');
  });

  it('accepts a message StudiPod removed (no text)', () => {
    const parsed = messagesPageSchema.parse({
      items: [messageView({ text: null, isRemoved: true, fromMe: false, status: null })],
      hasMore: false,
    });
    expect(parsed.items[0]?.isRemoved).toBe(true);
  });

  it('rejects an unknown reason for not messaging', () => {
    const bad = {
      items: [{ ...conversationView(), cantMessageReason: 'busy' }],
      unreadTotal: 0,
      restriction: null,
    };
    expect(conversationsPageSchema.safeParse(bad).success).toBe(false);
  });

  it('asks for older messages with before and limit', () => {
    expect(messagesSearch({ before: 'm-9', limit: 50 })).toBe('?before=m-9&limit=50');
    expect(messagesSearch()).toBe('');
  });
});

describe('createHttpMessagesApi', () => {
  it('loads the list for a filter', async () => {
    const fetch = serve(200, {
      data: { items: [conversationView()], unreadTotal: 1, restriction: null },
    });
    const page = await createHttpMessagesApi(BASE).conversations('archived');
    expect(page.unreadTotal).toBe(1);
    expect(call(fetch)[0]).toBe(`${BASE}/messages/conversations?filter=archived`);
  });

  it('reads the unread count for the badge', async () => {
    const fetch = serve(200, { data: { count: 4 } });
    expect(await createHttpMessagesApi(BASE).unread()).toBe(4);
    expect(call(fetch)[0]).toBe(`${BASE}/messages/unread`);
  });

  it('sends a message', async () => {
    const fetch = serve(201, { data: messageView({ id: 'm-new', status: 'sent' }) });
    const sent = await createHttpMessagesApi(BASE).send('c-1', 'Hello');
    const [url, init] = call(fetch);
    expect(sent.id).toBe('m-new');
    expect(url).toBe(`${BASE}/messages/conversations/c-1/messages`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ text: 'Hello' });
  });

  it('marks read with POST …/read (no content)', async () => {
    const fetch = serve(204, undefined);
    await createHttpMessagesApi(BASE).read('c-1');
    expect(call(fetch)[0]).toBe(`${BASE}/messages/conversations/c-1/read`);
  });

  it('mutes, archives and marks unread with PATCH', async () => {
    const fetch = serve(200, { data: conversationView({ isMuted: true }) });
    await createHttpMessagesApi(BASE).update('c-1', { isMuted: true });
    const [url, init] = call(fetch);
    expect(url).toBe(`${BASE}/messages/conversations/c-1`);
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(String(init.body))).toEqual({ isMuted: true });
  });

  it('deletes a message for you only', async () => {
    const fetch = serve(204, undefined);
    await createHttpMessagesApi(BASE).deleteForMe('c-1', 'm-1');
    const [url, init] = call(fetch);
    expect(url).toBe(`${BASE}/messages/conversations/c-1/messages/m-1`);
    expect(init.method).toBe('DELETE');
  });

  it('reports messages with the reason and block choice', async () => {
    const fetch = serve(204, undefined);
    await createHttpMessagesApi(BASE).report({
      conversationId: 'c-1',
      messageIds: ['m-2'],
      reason: 'harassment',
      alsoBlock: true,
    });
    const [url, init] = call(fetch);
    expect(url).toBe(`${BASE}/messages/reports`);
    expect(JSON.parse(String(init.body))).toEqual({
      conversationId: 'c-1',
      messageIds: ['m-2'],
      reason: 'harassment',
      alsoBlock: true,
    });
  });

  it('turns a restriction error into its end date', async () => {
    serve(403, {
      error: {
        code: MESSAGES_ERROR_CODES.restricted,
        message: 'Paused',
        meta: { until: '2026-12-19T10:00:00.000Z' },
      },
    });
    const error = await createHttpMessagesApi(BASE)
      .send('c-1', 'Hello')
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(messagesProblemOf(error)).toEqual({
      kind: 'restricted',
      until: '2026-12-19T10:00:00.000Z',
    });
  });
});

describe('messagesProblemOf', () => {
  it('names rate limits, people you cannot message and anything else', () => {
    const of = (code: string) =>
      messagesProblemOf(new ApiError({ status: 400, code, message: '' }));
    expect(of(MESSAGES_ERROR_CODES.rateLimited)).toEqual({ kind: 'rateLimited', retryAt: null });
    expect(
      messagesProblemOf(
        new ApiError({
          status: 429,
          code: MESSAGES_ERROR_CODES.rateLimited,
          message: '',
          meta: { retryAt: '2026-12-12T15:01:00.000Z' },
        }),
      ),
    ).toEqual({ kind: 'rateLimited', retryAt: '2026-12-12T15:01:00.000Z' });
    expect(of(MESSAGES_ERROR_CODES.notAllowed)).toEqual({ kind: 'notAllowed' });
    expect(of('common.oops')).toEqual({ kind: 'other' });
    expect(messagesProblemOf(new Error('offline'))).toEqual({ kind: 'other' });
  });
});

describe('createMockMessagesApi', () => {
  it('sends, lists and reads in memory', async () => {
    vi.useFakeTimers();
    const api = createMockMessagesApi();
    const run = async <T>(promise: Promise<T>) => {
      await vi.runAllTimersAsync();
      return promise;
    };
    const page = await run(api.conversations());
    const first = page.items[0];
    expect(first).toBeDefined();
    if (!first) return;
    const sent = await run(api.send(first.id, 'Hello there'));
    expect(sent.fromMe).toBe(true);
    const thread = await run(api.messages(first.id));
    expect(thread.items.at(-1)?.text).toBe('Hello there');
    await run(api.read(first.id));
    const after = await run(api.conversations());
    expect(after.items.find((entry) => entry.id === first.id)?.unreadCount).toBe(0);
  });
});
