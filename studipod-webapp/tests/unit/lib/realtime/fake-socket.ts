import { vi } from 'vitest';

import type { CreateSocket } from '@/lib/realtime/realtime-client';

type Listener = (...args: unknown[]) => void;

/** A stand-in for a Socket.IO client socket that tests drive by hand. */
export class FakeSocket {
  readonly url: string;
  readonly options: Record<string, unknown>;
  connected = false;
  active = false;
  readonly connect = vi.fn(() => {
    this.active = true;
    return this;
  });
  readonly emit = vi.fn(() => true);
  readonly disconnect = vi.fn(() => {
    this.active = false;
    this.connected = false;
    return this;
  });
  private readonly listeners = new Map<string, Listener[]>();
  private readonly anyListeners: Listener[] = [];

  constructor(url: string, options: Record<string, unknown>) {
    this.url = url;
    this.options = options;
  }

  on(event: string, listener: Listener) {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }

  onAny(listener: Listener) {
    this.anyListeners.push(listener);
    return this;
  }

  /** The token the handshake would send now. */
  handshakeToken(): string | undefined {
    let token: string | undefined;
    const auth = this.options.auth as (send: (data: { token?: string }) => void) => void;
    auth((data) => {
      token = data.token;
    });
    return token;
  }

  /** Something the server or the transport did. */
  fire(event: 'connect' | 'disconnect' | 'connect_error', ...args: unknown[]) {
    if (event === 'connect') this.connected = true;
    if (event === 'disconnect') this.connected = false;
    if (event === 'connect_error') this.active = false;
    for (const listener of this.listeners.get(event) ?? []) listener(...args);
  }

  /** An event from the gateway. */
  receive(event: string, payload: unknown) {
    for (const listener of this.anyListeners) listener(event, payload);
  }
}

/** A socket factory that remembers every socket it made. */
export function fakeSockets() {
  const sockets: FakeSocket[] = [];
  const createSocket = vi.fn((url: string, options: Record<string, unknown>) => {
    const socket = new FakeSocket(url, options);
    sockets.push(socket);
    return socket;
  });
  return { sockets, createSocket: createSocket as unknown as CreateSocket, spy: createSocket };
}
