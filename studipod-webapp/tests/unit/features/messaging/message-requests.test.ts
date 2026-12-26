import { afterEach, describe, expect, it, vi } from 'vitest';

import { MESSAGES_ERROR_CODES, type Attachment } from '@/features/messaging/api';
import {
  conversationsPageSchema,
  createHttpMessagesApi,
  messagesPageSchema,
} from '@/features/messaging/api/http-messages-api';
import { createMockMessagesApi } from '../../../support/mocks/messaging/mock-messages-api';
import { messagesProblemOf } from '@/features/messaging/hooks/use-messages';
import { mapConversations, mapMessages } from '@/features/messaging/lib/message-mapper';
import { filterConversations, previewOf } from '@/features/messaging/lib/message-model';
import { ApiError } from '@/lib/api/api-error';

import { conversationView, messageView, NOW, SARAH_PERSON } from './message-fixtures';

const BASE = 'http://api.test/api/v1';
const WORDS = { today: 'Today', yesterday: 'Yesterday' };
const now = NOW.getTime();

const PHOTO: Attachment = {
  kind: 'image',
  name: 'notes.jpg',
  contentType: 'image/jpeg',
  sizeBytes: 48_000,
  width: 800,
  height: 600,
  url: 'https://files.test/notes.jpg?sig=1',
  downloadUrl: null,
  urlExpiresAt: '2026-12-12T16:00:00.000Z',
};

function serve(status: number, body: unknown) {
  const fetch = vi.fn(() =>
    Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const call = (fetch: ReturnType<typeof serve>, index = 0) =>
  fetch.mock.calls[index] as unknown as [string, RequestInit];

/** The sample API answers after a short wait: fake timers run it straight away. */
function sampleApi() {
  vi.useFakeTimers();
  const api = createMockMessagesApi();
  const run = async <T>(promise: Promise<T>) => {
    const settled = promise.then(
      (value) => ({ value }),
      (error: unknown) => ({ error }),
    );
    await vi.runAllTimersAsync();
    const result = await settled;
    if ('error' in result) throw result.error;
    return result.value;
  };
  return { api, run };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('message requests and files › contract', () => {
  it('reads requests, files and the requests count, with defaults for an older API', () => {
    const parsed = conversationsPageSchema.parse({
      items: [
        conversationView({ request: { fromMe: false } }),
        { ...conversationView({ id: 'c-2' }), request: undefined },
      ],
      unreadTotal: 0,
      restriction: null,
    });
    expect(parsed.items[0]?.request).toEqual({ fromMe: false });
    expect(parsed.items[1]?.request).toBeNull();
    expect(parsed.requestsCount).toBe(0);

    const { attachment: _a, ...older } = messageView();
    const page = messagesPageSchema.parse({
      items: [older, messageView({ id: 'm-2', text: null, attachment: PHOTO })],
      hasMore: false,
    });
    expect(page.items[0]?.attachment).toBeNull();
    expect(page.items[1]?.attachment).toMatchObject({ kind: 'image', width: 800 });
  });

  it('names the request and file problems', () => {
    const of = (code: string, meta?: Record<string, unknown>) =>
      messagesProblemOf(
        new ApiError({ status: 400, code, message: '', ...(meta ? { meta } : {}) }),
      );
    expect(
      of(MESSAGES_ERROR_CODES.requestLimited, { retryAt: '2026-12-13T15:00:00.000Z' }),
    ).toEqual({ kind: 'requestLimited', retryAt: '2026-12-13T15:00:00.000Z' });
    expect(of(MESSAGES_ERROR_CODES.noRequest)).toEqual({ kind: 'noRequest' });
    expect(of(MESSAGES_ERROR_CODES.fileTooLarge)).toEqual({ kind: 'fileTooLarge' });
    expect(of(MESSAGES_ERROR_CODES.fileUnsupported)).toEqual({ kind: 'fileUnsupported' });
    expect(of(MESSAGES_ERROR_CODES.fileNotAllowed)).toEqual({ kind: 'fileNotAllowed' });
    expect(of(MESSAGES_ERROR_CODES.filesUnavailable)).toEqual({ kind: 'filesUnavailable' });
  });
});

describe('message requests and files › createHttpMessagesApi', () => {
  it('sends a file as multipart with its caption and the message it replies to', async () => {
    const fetch = serve(201, { data: messageView({ id: 'm-file', attachment: PHOTO }) });
    const file = new File(['jpeg'], 'notes.jpg', { type: 'image/jpeg' });
    const sent = await createHttpMessagesApi(BASE).sendFile('c-1', file, {
      text: 'My notes',
      replyToId: 'm-2',
    });
    const [url, init] = call(fetch);
    expect(sent.attachment?.name).toBe('notes.jpg');
    expect(url).toBe(`${BASE}/messages/conversations/c-1/messages/file`);
    expect(init.method).toBe('POST');
    const body = init.body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('text')).toBe('My notes');
    expect(body.get('replyToId')).toBe('m-2');
    expect((body.get('file') as File).name).toBe('notes.jpg');
  });

  it('accepts with POST …/accept and deletes, optionally blocking, with POST …/decline', async () => {
    let fetch = serve(200, { data: conversationView() });
    await createHttpMessagesApi(BASE).accept('c-1');
    expect(call(fetch)[0]).toBe(`${BASE}/messages/conversations/c-1/accept`);
    expect(call(fetch)[1].method).toBe('POST');

    fetch = serve(204, undefined);
    await createHttpMessagesApi(BASE).decline('c-1', { alsoBlock: true });
    expect(call(fetch)[0]).toBe(`${BASE}/messages/conversations/c-1/decline`);
    expect(JSON.parse(String(call(fetch)[1].body))).toEqual({ alsoBlock: true });
  });

  it('reads and saves who can message you and read receipts with the online setting', async () => {
    // An older API without read receipts: they count as on.
    let fetch = serve(200, { data: { showOnline: true, whoCanMessage: 'partnersGroups' } });
    expect(await createHttpMessagesApi(BASE).presenceSettings()).toEqual({
      showOnline: true,
      readReceipts: true,
      whoCanMessage: 'partnersGroups',
    });
    fetch = serve(200, {
      data: { showOnline: true, readReceipts: false, whoCanMessage: 'partnersGroups' },
    });
    await createHttpMessagesApi(BASE).setPresenceSettings({ readReceipts: false });
    expect(JSON.parse(String(call(fetch)[1].body))).toEqual({ readReceipts: false });
    fetch = serve(200, { data: { showOnline: true, whoCanMessage: 'partners' } });
    await createHttpMessagesApi(BASE).setPresenceSettings({ whoCanMessage: 'partners' });
    expect(call(fetch)[1].method).toBe('PATCH');
    expect(JSON.parse(String(call(fetch)[1].body))).toEqual({ whoCanMessage: 'partners' });
  });
});

describe('message requests and files › sample API', () => {
  it('lists a received request only under Requests, then moves it to All once accepted', async () => {
    const { api, run } = sampleApi();
    const all = await run(api.conversations());
    expect(all.items.some((entry) => entry.id === 'c-tunde')).toBe(false);
    expect(all.requestsCount).toBe(1);
    const requests = await run(api.conversations('requests'));
    expect(requests.items.map((entry) => entry.id)).toEqual(['c-tunde']);

    await expect(run(api.send('c-tunde', 'Hello'))).rejects.toMatchObject({
      code: MESSAGES_ERROR_CODES.notAllowed,
    });
    await run(api.accept('c-tunde'));
    expect((await run(api.conversations())).items.some((entry) => entry.id === 'c-tunde')).toBe(
      true,
    );
    expect((await run(api.send('c-tunde', 'Happy to'))).text).toBe('Happy to');
  });

  it('deletes a request without telling the sender, and answers once only', async () => {
    const { api, run } = sampleApi();
    await run(api.decline('c-tunde'));
    expect((await run(api.conversations('requests'))).items).toEqual([]);
    await expect(run(api.accept('c-tunde'))).rejects.toMatchObject({
      code: MESSAGES_ERROR_CODES.noRequest,
    });
  });

  it('sends one message to someone in a group who isn’t a partner, words only, then waits', async () => {
    const { api, run } = sampleApi();
    const started = await run(api.start('kwame'));
    expect(started.request).toEqual({ fromMe: true });
    const file = new File(['%PDF-'], 'plan.pdf', { type: 'application/pdf' });
    await expect(run(api.sendFile(started.id, file))).rejects.toMatchObject({
      code: MESSAGES_ERROR_CODES.fileNotAllowed,
    });
    await run(api.send(started.id, 'Hi Kwame, shall we revise together?'));
    await expect(run(api.send(started.id, 'Are you there?'))).rejects.toMatchObject({
      code: MESSAGES_ERROR_CODES.notAllowed,
    });
    const view = await run(api.conversation(started.id));
    expect(view.cantMessageReason).toBe('requestPending');
  });

  it('sends a photo to a partner and refuses other files', async () => {
    const { api, run } = sampleApi();
    const photo = new File(['png'], 'chart.png', { type: 'image/png' });
    const sent = await run(api.sendFile('c-rahul', photo, { text: 'The chart' }));
    expect(sent).toMatchObject({
      text: 'The chart',
      attachment: { kind: 'image', name: 'chart.png' },
    });
    const doc = new File(['doc'], 'notes.docx', { type: 'application/msword' });
    await expect(run(api.sendFile('c-rahul', doc))).rejects.toMatchObject({
      code: MESSAGES_ERROR_CODES.fileUnsupported,
    });
  });

  it('saves who can message you', async () => {
    const { api, run } = sampleApi();
    expect((await run(api.presenceSettings())).whoCanMessage).toBe('everyone');
    await run(api.setPresenceSettings({ whoCanMessage: 'partners' }));
    expect(await run(api.presenceSettings())).toEqual({
      showOnline: true,
      readReceipts: true,
      whoCanMessage: 'partners',
    });
    // Read receipts off: what you send stops at Delivered.
    await run(api.setPresenceSettings({ readReceipts: false }));
    const thread = await run(api.messages('c-rahul'));
    expect(thread.items.filter((item) => item.fromMe).map((item) => item.status)).not.toContain(
      'seen',
    );
  });
});

describe('message requests and files › mapping', () => {
  it('keeps received requests out of All and words a caption-less file and a draft', () => {
    const conversations = mapConversations(
      [
        conversationView({ id: 'c-req', request: { fromMe: false }, updatedAt: NOW.toISOString() }),
        conversationView({
          id: 'c-photo',
          lastMessage: {
            id: 'm-9',
            text: '',
            at: '2026-12-12T14:30:00.000Z',
            fromMe: true,
            status: 'sent',
            isDeleted: false,
            attachment: { kind: 'image', name: 'notes.jpg' },
          },
        }),
        conversationView({
          id: 'c-draft',
          partner: { ...SARAH_PERSON, id: 'u-tom', fullName: 'Tom Walker' },
          lastMessage: null,
          request: { fromMe: true },
        }),
      ],
      [],
      new Set(),
      now,
      WORDS,
    );
    expect(filterConversations(conversations, 'all').map((entry) => entry.id)).not.toContain(
      'c-req',
    );
    expect(filterConversations(conversations, 'requests').map((entry) => entry.id)).toEqual([
      'c-req',
    ]);
    const byId = (id: string) => conversations.find((entry) => entry.id === id)!;
    expect(previewOf(byId('c-photo'))).toEqual({
      kind: 'file',
      by: 'me',
      file: { kind: 'image', name: 'notes.jpg' },
    });
    expect(previewOf(byId('c-draft'))).toEqual({ kind: 'requestDraft' });
  });

  it('maps a message’s file and the file a reply quotes', () => {
    const items = mapMessages(
      [
        messageView({ id: 'm-1', text: '', attachment: PHOTO }),
        messageView({
          id: 'm-2',
          fromMe: false,
          text: 'Nice',
          status: null,
          replyTo: {
            id: 'm-1',
            fromMe: true,
            text: '',
            isRemoved: false,
            isDeleted: false,
            attachment: { kind: 'image', name: 'notes.jpg' },
          },
        }),
      ],
      [],
      'u-sarah',
    );
    const [photo, reply] = items;
    expect(photo).toMatchObject({ kind: 'text', attachment: { url: PHOTO.url } });
    expect(reply).toMatchObject({ replyTo: { attachment: { kind: 'image', name: 'notes.jpg' } } });
  });
});
