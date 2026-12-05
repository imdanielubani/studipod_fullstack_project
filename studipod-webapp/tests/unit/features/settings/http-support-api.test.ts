import { afterEach, describe, expect, it, vi } from 'vitest';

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

  it('lists the candidate’s tickets', async () => {
    serve([TICKET]);
    expect(await createHttpSupportApi(BASE).listTickets()).toHaveLength(1);
  });
});
