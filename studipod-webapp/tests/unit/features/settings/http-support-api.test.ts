import { afterEach, describe, expect, it, vi } from 'vitest';

import { isApiError } from '@/lib/api/api-error';

import { createHttpSupportApi } from '@/features/settings/api/http-support-api';

const BASE = 'http://api.test/api/v1';
const TICKET = {
  id: '01937a1e-0000-7000-8000-000000001042',
  number: 1042,
  topic: 'video',
  subject: 'My call paused',
  status: 'open',
  hasScreenshot: false,
  createdAt: '2026-12-05T10:00:00.000Z',
  unread: true,
  lastActivityAt: '2026-12-06T09:30:00.000Z',
};

const DETAIL = {
  ...TICKET,
  status: 'awaiting-candidate',
  relatedSession: 'Mock OSCE with Sarah Okafor',
  canReply: true,
  canClose: true,
  reopenUntil: null,
  thread: [
    {
      id: TICKET.id,
      from: 'candidate',
      authorName: 'Daniel Ubani',
      body: 'It paused at 19:18.',
      hasScreenshot: true,
      createdAt: '2026-12-05T10:00:00.000Z',
    },
    {
      id: 'reply-1',
      from: 'support',
      authorName: 'Grace Hopper',
      body: 'Thanks, we are looking into it.',
      hasScreenshot: false,
      createdAt: '2026-12-06T09:30:00.000Z',
    },
  ],
};

function serve(...bodies: unknown[]) {
  const fetch = vi.fn(() =>
    Promise.resolve(new Response(JSON.stringify({ data: bodies.shift() }), { status: 200 })),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe('createHttpSupportApi', () => {
  it('sends a ticket as JSON and reads it back', async () => {
    const fetch = serve(TICKET);
    const ticket = await createHttpSupportApi(BASE).createTicket({
      topic: 'video',
      subject: 'My call paused',
      message: 'It paused at 19:18.',
      includeDeviceDetails: false,
    });
    expect(ticket.number).toBe(1042);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/support/tickets`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toMatchObject({
      topic: 'video',
      includeDeviceDetails: false,
    });
  });

  it('uploads the screenshot as multipart', async () => {
    const fetch = serve({ ...TICKET, hasScreenshot: true });
    const file = new File([new Uint8Array([0x89, 0x50])], 'shot.png', { type: 'image/png' });
    const ticket = await createHttpSupportApi(BASE).attachScreenshot(TICKET.id, file);
    expect(ticket.hasScreenshot).toBe(true);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/support/tickets/${TICKET.id}/screenshot`);
    expect(init.method).toBe('PUT');
    expect((init.body as FormData).get('screenshot')).toBe(file);
  });

  it('lists the candidate’s tickets with their unread flag and last activity', async () => {
    serve([TICKET]);
    const [ticket] = await createHttpSupportApi(BASE).listTickets();
    expect(ticket?.unread).toBe(true);
    expect(ticket?.lastActivityAt).toBe('2026-12-06T09:30:00.000Z');
  });

  it('refuses a list item without the unread flag', async () => {
    const { unread: _unread, ...old } = TICKET;
    serve([old]);
    const error: unknown = await createHttpSupportApi(BASE)
      .listTickets()
      .catch((caught: unknown) => caught);
    expect(isApiError(error) && error.code).toBe('INVALID_RESPONSE');
  });

  it('reads the unread summary', async () => {
    const fetch = serve({ unread: 2 });
    expect(await createHttpSupportApi(BASE).summary()).toEqual({ unread: 2 });
    expect((fetch.mock.calls[0] as unknown as [string])[0]).toBe(`${BASE}/support/tickets/summary`);
  });

  it('opens a ticket with its conversation', async () => {
    const fetch = serve(DETAIL);
    const ticket = await createHttpSupportApi(BASE).getTicket(TICKET.id);
    expect(ticket.thread.map((message) => message.from)).toEqual(['candidate', 'support']);
    expect(ticket.thread[1]?.authorName).toBe('Grace Hopper');
    expect(ticket.canReply).toBe(true);
    expect(ticket.relatedSession).toBe('Mock OSCE with Sarah Okafor');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/support/tickets/${TICKET.id}`);
    expect(init.method).toBe('GET');
  });

  it('posts a reply as JSON', async () => {
    const fetch = serve({ ...DETAIL, status: 'open' });
    const ticket = await createHttpSupportApi(BASE).reply(TICKET.id, 'Still paused today.');
    expect(ticket.status).toBe('open');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/support/tickets/${TICKET.id}/replies`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ message: 'Still paused today.' });
  });

  it('adds a screenshot to a reply as multipart', async () => {
    const fetch = serve(DETAIL);
    const file = new File([new Uint8Array([0xff, 0xd8])], 'shot.jpg', { type: 'image/jpeg' });
    await createHttpSupportApi(BASE).attachReplyScreenshot(TICKET.id, 'reply-2', file);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/support/tickets/${TICKET.id}/messages/reply-2/screenshot`);
    expect(init.method).toBe('PUT');
    expect((init.body as FormData).get('screenshot')).toBe(file);
  });

  it('closes a ticket', async () => {
    const fetch = serve({
      ...DETAIL,
      status: 'closed',
      canClose: false,
      reopenUntil: '2026-12-13T10:00:00.000Z',
    });
    const ticket = await createHttpSupportApi(BASE).closeTicket(TICKET.id);
    expect(ticket.reopenUntil).toBe('2026-12-13T10:00:00.000Z');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/support/tickets/${TICKET.id}/close`);
    expect(init.method).toBe('POST');
  });

  it('downloads a screenshot as a blob', async () => {
    const fetch = vi.fn(() =>
      Promise.resolve(
        new Response(new Uint8Array([0x89, 0x50]), {
          status: 200,
          headers: { 'Content-Type': 'image/png' },
        }),
      ),
    );
    vi.stubGlobal('fetch', fetch);
    const blob = await createHttpSupportApi(BASE).screenshot(TICKET.id, TICKET.id);
    expect(blob.size).toBe(2);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/support/tickets/${TICKET.id}/messages/${TICKET.id}/screenshot`);
    expect(init.credentials).toBe('include');
  });

  it('turns a failed screenshot download into an ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found.' } }), {
            status: 404,
          }),
        ),
      ),
    );
    const error: unknown = await createHttpSupportApi(BASE)
      .screenshot(TICKET.id, 'reply-1')
      .catch((caught: unknown) => caught);
    expect(isApiError(error) && error.code).toBe('NOT_FOUND');
  });
});
