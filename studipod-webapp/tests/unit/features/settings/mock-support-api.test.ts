import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createMockSupportApi } from '../../../support/mocks/settings/mock-support-api';
import { isApiError } from '@/lib/api/api-error';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

/** Runs a mock call past its pretend network delay. */
async function settle<T>(promise: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return promise;
}

describe('createMockSupportApi', () => {
  it('starts with one answered ticket that is unread until opened', async () => {
    const api = createMockSupportApi();
    expect(await settle(api.summary())).toEqual({ unread: 1 });
    const [ticket] = await settle(api.listTickets());
    expect(ticket?.unread).toBe(true);
    const detail = await settle(api.getTicket(ticket!.id));
    expect(detail.unread).toBe(false);
    expect(detail.thread.at(-1)?.from).toBe('support');
    expect(await settle(api.summary())).toEqual({ unread: 0 });
  });

  it('numbers new tickets from 1001 and lists the latest activity first', async () => {
    const api = createMockSupportApi();
    const ticket = await settle(
      api.createTicket({
        topic: 'billing',
        subject: ' Charged twice ',
        message: 'I was charged twice.',
        includeDeviceDetails: false,
      }),
    );
    expect(ticket.number).toBe(1001);
    expect(ticket.subject).toBe('Charged twice');
    const list = await settle(api.listTickets());
    expect(list[0]?.id).toBe(ticket.id);
  });

  it('reopens a closed ticket with a reply and keeps a reply screenshot', async () => {
    const api = createMockSupportApi();
    const [first] = await settle(api.listTickets());
    const closed = await settle(api.closeTicket(first!.id));
    expect(closed.status).toBe('closed');
    expect(closed.canClose).toBe(false);
    expect(closed.reopenUntil).not.toBeNull();

    const reopened = await settle(api.reply(first!.id, 'It happened again.'));
    expect(reopened.status).toBe('open');
    expect(reopened.reopenUntil).toBeNull();
    const reply = reopened.thread.at(-1)!;
    expect(reply.body).toBe('It happened again.');

    const file = new File([new Uint8Array([1, 2, 3])], 'shot.png', { type: 'image/png' });
    const withShot = await settle(api.attachReplyScreenshot(first!.id, reply.id, file));
    expect(withShot.thread.at(-1)?.hasScreenshot).toBe(true);
    expect((await settle(api.screenshot(first!.id, reply.id))).size).toBe(3);
  });

  it('answers 404 for an unknown ticket or a missing screenshot', async () => {
    const api = createMockSupportApi();
    const error = await settle(api.getTicket('nope').catch((caught: unknown) => caught));
    expect(isApiError(error) && error.status).toBe(404);
    const [first] = await settle(api.listTickets());
    const noShot = await settle(
      api.screenshot(first!.id, first!.id).catch((caught: unknown) => caught),
    );
    expect(isApiError(noShot) && noShot.code).toBe('NOT_FOUND');
  });
});
