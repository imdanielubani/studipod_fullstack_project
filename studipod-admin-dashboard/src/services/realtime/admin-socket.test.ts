import { describe, expect, it, vi } from 'vitest';

import { emitAdminEvent, subscribeAdminEvent } from './admin-events';
import { connectAdminSocket } from './admin-socket';

type Handler = (...args: unknown[]) => void;

function fakeSocket() {
  const handlers = new Map<string, Handler>();
  const socket = {
    on: vi.fn((event: string, handler: Handler) => {
      handlers.set(event, handler);
      return socket;
    }),
    connect: vi.fn(),
    disconnect: vi.fn(),
    removeAllListeners: vi.fn(),
  };
  const fire = (event: string, ...args: unknown[]) => handlers.get(event)?.(...args);
  return { socket, fire };
}

function setup(token: string | null = 'tok_1', refreshed: string | null = 'tok_2') {
  const { socket, fire } = fakeSocket();
  const connect = vi.fn().mockReturnValue(socket);
  const refreshToken = vi.fn().mockResolvedValue(refreshed);
  let current = token;
  const stop = connectAdminSocket({
    url: 'http://localhost:3001',
    getToken: () => current,
    refreshToken: async () => {
      current = await refreshToken();
      return current;
    },
    connect: connect as never,
  });
  return { socket, fire, connect, refreshToken, stop };
}

describe('admin events', () => {
  it('passes valid payloads to listeners and ignores the rest', () => {
    const listener = vi.fn();
    const stop = subscribeAdminEvent('moderation:summary', listener);
    expect(emitAdminEvent('moderation:summary', { open: 4 })).toBe(true);
    expect(emitAdminEvent('moderation:summary', { open: 'many' })).toBe(false);
    stop();
    emitAdminEvent('moderation:summary', { open: 5 });
    expect(listener.mock.calls).toEqual([[{ open: 4 }]]);
  });
});

describe('connectAdminSocket', () => {
  it('connects to the /admin namespace with the in-memory token', () => {
    const { connect } = setup();
    const [url, options] = connect.mock.calls[0]!;
    expect(url).toBe('http://localhost:3001/admin');
    expect(options.transports).toEqual(['websocket', 'polling']);
    const send = vi.fn();
    options.auth(send);
    expect(send).toHaveBeenCalledWith({ token: 'tok_1' });
  });

  it('refreshes the session and reconnects when the token is refused', async () => {
    const { fire, socket, refreshToken } = setup();
    fire('connect_error', new Error('unauthorized'));
    await vi.waitFor(() => expect(socket.connect).toHaveBeenCalled());
    expect(refreshToken).toHaveBeenCalledTimes(1);

    fire('connect_error', new Error('xhr poll error'));
    expect(refreshToken).toHaveBeenCalledTimes(1);
  });

  it('stays closed when the session can’t be renewed', async () => {
    const { fire, socket, refreshToken } = setup('tok_1', null);
    fire('connect_error', new Error('unauthorized'));
    await vi.waitFor(() => expect(refreshToken).toHaveBeenCalled());
    expect(socket.connect).not.toHaveBeenCalled();
  });

  it('reconnects after the server closes the socket at token expiry', async () => {
    vi.useFakeTimers();
    const { fire, socket } = setup();
    fire('disconnect', 'io server disconnect');
    await vi.advanceTimersByTimeAsync(1000);
    expect(socket.connect).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('passes events on and disconnects for good when stopped', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAdminEvent('notifications:failed', listener);
    const { fire, socket, stop } = setup();
    fire('notifications:failed', { deliveryId: 'd1' });
    expect(listener).toHaveBeenCalledWith({ deliveryId: 'd1' });
    stop();
    expect(socket.disconnect).toHaveBeenCalled();
    unsubscribe();
  });
});
