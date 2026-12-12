import { render, renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dispatchRealtime, subscribeRealtime, useRealtimeStatusStore } from '@/lib/realtime';
import {
  createRealtimeConnection,
  MAX_RENEWALS_IN_A_ROW,
  type RealtimeStatus,
} from '@/lib/realtime/realtime-client';
import { realtimeUrl, RealtimeConnector } from '@/lib/realtime/realtime-connector';
import { sendRealtime, startRealtime } from '@/lib/realtime/realtime-hub';
import { useRealtime, useRealtimeRestored } from '@/lib/realtime/use-realtime';
import { useSessionStore } from '@/stores/session-store';

import { fakeSockets } from './fake-socket';

const ioMock = vi.hoisted(() => vi.fn());
vi.mock('socket.io-client', () => ({ io: ioMock }));

const renewSession = vi.hoisted(() => vi.fn());
vi.mock('@/features/authentication/api/session-request', () => ({ renewSession }));

const flush = () => act(async () => await Promise.resolve());

function signIn(accessToken = 'token-1') {
  useSessionStore.setState({
    session: {
      accessToken,
      accessTokenExpiresAt: '2099-01-01T00:00:00Z',
      candidate: {
        id: 'c1',
        email: 'daniel.ubani@nhs.net',
        firstName: 'Daniel',
        lastName: 'Ubani',
        emailVerified: true,
        onboardingCompleted: true,
        homeIntroSeen: true,
      },
    },
  });
}

beforeEach(() => {
  ioMock.mockReset();
  renewSession.mockReset();
  useRealtimeStatusStore.setState({ statuses: { '/chat': 'off', '/notifications': 'off' } });
  useSessionStore.setState({ session: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('realtime connection', () => {
  function connect(overrides: { renewToken?: () => Promise<string | null> } = {}) {
    const { sockets, createSocket } = fakeSockets();
    let token = 'token-1';
    const statuses: RealtimeStatus[] = [];
    const onEvent = vi.fn();
    const renewToken =
      overrides.renewToken ??
      vi.fn(async () => {
        token = 'token-2';
        return token;
      });
    const connection = createRealtimeConnection({
      url: 'ws://localhost:3001',
      namespace: '/chat',
      getToken: () => token,
      renewToken,
      onStatus: (status) => statuses.push(status),
      onEvent,
      createSocket,
    });
    const socket = sockets[0];
    if (!socket) throw new Error('no socket');
    return { socket, connection, statuses, onEvent, renewToken };
  }

  it('connects to the namespace with the access token from memory', () => {
    const { socket, statuses } = connect();
    expect(socket.url).toBe('ws://localhost:3001/chat');
    expect(socket.options.transports).toEqual(['websocket', 'polling']);
    expect(socket.handshakeToken()).toBe('token-1');
    expect(socket.connect).toHaveBeenCalledTimes(1);
    socket.fire('connect');
    expect(statuses).toEqual(['connecting', 'connected']);
  });

  it('renews the session when the gateway says unauthorized, then reconnects with the new token', async () => {
    const { socket, renewToken, statuses } = connect();
    socket.fire('connect_error', new Error('unauthorized'));
    await flush();
    expect(renewToken).toHaveBeenCalledTimes(1);
    expect(socket.connect).toHaveBeenCalledTimes(2);
    expect(socket.handshakeToken()).toBe('token-2');
    expect(statuses.at(-1)).toBe('disconnected');
  });

  it('renews when the gateway closes the socket as the token expires', async () => {
    const { socket, renewToken } = connect();
    socket.fire('connect');
    socket.fire('disconnect', 'io server disconnect');
    await flush();
    expect(renewToken).toHaveBeenCalledTimes(1);
    expect(socket.connect).toHaveBeenCalledTimes(2);
  });

  it('does not renew for other connection errors (Socket.IO retries on its own)', async () => {
    const { socket, renewToken } = connect();
    socket.fire('connect_error', new Error('xhr poll error'));
    await flush();
    expect(renewToken).not.toHaveBeenCalled();
  });

  it(`gives up after ${MAX_RENEWALS_IN_A_ROW} refused renewals in a row`, async () => {
    const renewToken = vi.fn(async () => 'still-refused');
    const { socket } = connect({ renewToken });
    for (let attempt = 0; attempt < MAX_RENEWALS_IN_A_ROW + 2; attempt += 1) {
      socket.fire('connect_error', new Error('unauthorized'));
      await flush();
    }
    expect(renewToken).toHaveBeenCalledTimes(MAX_RENEWALS_IN_A_ROW);
  });

  it('stays disconnected when renewing fails (signed out or offline)', async () => {
    const renewToken = vi.fn(() => Promise.reject(new Error('refused')));
    const { socket } = connect({ renewToken });
    socket.fire('connect_error', new Error('unauthorized'));
    await flush();
    expect(socket.connect).toHaveBeenCalledTimes(1);
  });

  it('passes events on until it is closed', () => {
    const { socket, connection, onEvent, statuses } = connect();
    socket.receive('message:created', { conversationId: 'c-1', messageId: 'm-1' });
    expect(onEvent).toHaveBeenCalledWith('message:created', {
      conversationId: 'c-1',
      messageId: 'm-1',
    });
    connection.close();
    socket.receive('message:created', { conversationId: 'c-1', messageId: 'm-2' });
    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(socket.disconnect).toHaveBeenCalled();
    expect(statuses.at(-1)).toBe('off');
  });

  it('waits for the browser to come back online, then connects', () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const { socket, statuses } = connect();
    expect(socket.connect).not.toHaveBeenCalled();
    expect(statuses).toEqual(['disconnected']);
    online.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    expect(socket.connect).toHaveBeenCalledTimes(1);
  });
});

describe('realtime hub', () => {
  it('hands checked payloads to subscribers and ignores the rest', () => {
    const handler = vi.fn();
    const unsubscribe = subscribeRealtime('notification:created', handler);
    dispatchRealtime('notification:created', { id: 'n-1', unreadCount: 4 });
    dispatchRealtime('notification:created', { id: 'n-2' });
    dispatchRealtime('something:else', { id: 'n-3', unreadCount: 1 });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'n-1', unreadCount: 4 });
    unsubscribe();
    dispatchRealtime('notification:created', { id: 'n-4', unreadCount: 5 });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('sends typing on /chat only while it is connected, and nothing once closed', () => {
    const { sockets, createSocket } = fakeSockets();
    const stop = startRealtime({
      url: 'ws://localhost:3001',
      getToken: () => 't',
      renewToken: async () => 't',
      createSocket,
    });
    const chat = sockets[0];
    sendRealtime('/chat', 'typing', { conversationId: 'c-1' });
    expect(chat?.emit).not.toHaveBeenCalled();
    act(() => chat?.fire('connect'));
    sendRealtime('/chat', 'typing', { conversationId: 'c-1' });
    expect(chat?.emit).toHaveBeenCalledWith('typing', { conversationId: 'c-1' });
    expect(sockets[1]?.emit).not.toHaveBeenCalled();
    stop();
    sendRealtime('/chat', 'typing', { conversationId: 'c-1' });
    expect(chat?.emit).toHaveBeenCalledTimes(1);
  });

  it('opens one socket per namespace and keeps their statuses', () => {
    const { sockets, createSocket } = fakeSockets();
    const stop = startRealtime({
      url: 'ws://localhost:3001',
      getToken: () => 't',
      renewToken: async () => 't',
      createSocket,
    });
    expect(sockets.map((socket) => socket.url)).toEqual([
      'ws://localhost:3001/chat',
      'ws://localhost:3001/notifications',
    ]);
    act(() => sockets[0]?.fire('connect'));
    expect(useRealtimeStatusStore.getState().statuses).toEqual({
      '/chat': 'connected',
      '/notifications': 'connecting',
    });
    stop();
    expect(useRealtimeStatusStore.getState().statuses['/chat']).toBe('off');
  });

  it('useRealtime calls the latest handler; useRealtimeRestored runs after a lost connection', () => {
    const restored = vi.fn();
    const seen: string[] = [];
    renderHook(() => {
      useRealtime('session:updated', ({ sessionId }) => seen.push(sessionId));
      useRealtimeRestored('/notifications', restored);
    });
    act(() => dispatchRealtime('session:updated', { sessionId: 's-1' }));
    expect(seen).toEqual(['s-1']);

    const set = (status: RealtimeStatus) =>
      act(() =>
        useRealtimeStatusStore.setState((state) => ({
          statuses: { ...state.statuses, '/notifications': status },
        })),
      );
    set('connecting');
    set('connected');
    expect(restored).not.toHaveBeenCalled();
    set('disconnected');
    set('connected');
    expect(restored).toHaveBeenCalledTimes(1);
  });
});

describe('realtime connector', () => {
  it('has no socket when NEXT_PUBLIC_WS_URL is empty', () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://localhost:3000/api/v1');
    vi.stubEnv('NEXT_PUBLIC_WS_URL', '');
    signIn();
    expect(realtimeUrl()).toBeNull();
    render(<RealtimeConnector />);
    expect(ioMock).not.toHaveBeenCalled();
  });

  it('has no socket with the mock API or without an API', () => {
    vi.stubEnv('NEXT_PUBLIC_WS_URL', 'ws://localhost:3001');
    vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    expect(realtimeUrl()).toBeNull();
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://localhost:3000/api/v1');
    vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', 'true');
    expect(realtimeUrl()).toBeNull();
  });

  it('connects while someone is signed in and refreshes the token over REST when refused', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://localhost:3000/api/v1');
    vi.stubEnv('NEXT_PUBLIC_WS_URL', 'ws://localhost:3001/');
    vi.stubEnv('NEXT_PUBLIC_AUTH_MOCK', '');
    const { sockets, spy } = fakeSockets();
    ioMock.mockImplementation(spy);
    renewSession.mockImplementation(async () => {
      signIn('token-2');
      return { accessToken: 'token-2' };
    });

    const { unmount } = render(<RealtimeConnector />);
    expect(ioMock).not.toHaveBeenCalled();

    act(() => signIn('token-1'));
    expect(sockets.map((socket) => socket.url)).toEqual([
      'ws://localhost:3001/chat',
      'ws://localhost:3001/notifications',
    ]);
    const chat = sockets[0];
    expect(chat?.handshakeToken()).toBe('token-1');

    act(() => chat?.fire('connect_error', new Error('unauthorized')));
    await flush();
    expect(renewSession).toHaveBeenCalledWith('http://localhost:3000/api/v1');
    expect(chat?.handshakeToken()).toBe('token-2');
    expect(chat?.connect).toHaveBeenCalledTimes(2);

    act(() => useSessionStore.setState({ session: null }));
    expect(chat?.disconnect).toHaveBeenCalled();
    unmount();
  });
});
