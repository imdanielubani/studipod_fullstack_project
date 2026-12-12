import { io, type ManagerOptions, type Socket, type SocketOptions } from 'socket.io-client';

import type { RealtimeNamespace } from './events';

/**
 * - `off`: no socket (no gateway in this build, signed out, or closed),
 * - `connecting`: the first attempt is running,
 * - `connected`: events arrive, so the screens poll less often,
 * - `disconnected`: lost or refused; Socket.IO retries, and the screens poll as before.
 */
export type RealtimeStatus = 'off' | 'connecting' | 'connected' | 'disconnected';

/** The gateway refuses a missing, invalid or expired access token with this message. */
export const UNAUTHORIZED_MESSAGE = 'unauthorized';

/**
 * Renewals in a row without a successful connection before the client gives up until the
 * browser comes back online (a refused renewal ends the session anyway).
 */
export const MAX_RENEWALS_IN_A_ROW = 3;

/** Waits between automatic reconnection attempts grow from 1 to 30 seconds. */
const RECONNECT_DELAY_MS = 1_000;
const RECONNECT_DELAY_MAX_MS = 30_000;

export type CreateSocket = (
  url: string,
  options: Partial<ManagerOptions & SocketOptions>,
) => Pick<Socket, 'connect' | 'disconnect' | 'on' | 'onAny' | 'emit' | 'connected' | 'active'>;

export type RealtimeConnectionOptions = {
  /** The gateway, e.g. `ws://localhost:3001` (from NEXT_PUBLIC_WS_URL). */
  url: string;
  namespace: RealtimeNamespace;
  /** The current access token, read from memory on every attempt. */
  getToken: () => string | null;
  /** Renews the session over REST; resolves to the new access token. */
  renewToken: () => Promise<string | null>;
  onStatus: (status: RealtimeStatus) => void;
  onEvent: (event: string, payload: unknown) => void;
  /** For tests. */
  createSocket?: CreateSocket;
};

export type RealtimeConnection = {
  /** Sends an event while connected; dropped otherwise (never queued for later). */
  send: (event: string, payload: object) => void;
  close: () => void;
};

/**
 * One Socket.IO connection to one namespace. The access token is sent in the handshake
 * (`auth.token`), read fresh from memory each time, never stored. When the gateway refuses it
 * ("unauthorized") or drops the socket as the token expires, the session is renewed over REST
 * and the socket connects again with the new token. Offline, it waits for the browser to come
 * back online.
 */
export function createRealtimeConnection(options: RealtimeConnectionOptions): RealtimeConnection {
  const { url, namespace, getToken, renewToken, onStatus, onEvent } = options;
  const createSocket: CreateSocket = options.createSocket ?? io;
  let isClosed = false;
  let isRenewing = false;
  let renewals = 0;

  const socket = createSocket(`${url}${namespace}`, {
    auth: (send: (data: object) => void) => send({ token: getToken() ?? '' }),
    transports: ['websocket', 'polling'],
    autoConnect: false,
    reconnectionDelay: RECONNECT_DELAY_MS,
    reconnectionDelayMax: RECONNECT_DELAY_MAX_MS,
  });

  const setStatus = (status: RealtimeStatus) => {
    if (!isClosed) onStatus(status);
  };

  const renewAndConnect = async () => {
    if (isClosed || isRenewing || renewals >= MAX_RENEWALS_IN_A_ROW) return;
    renewals += 1;
    isRenewing = true;
    try {
      const token = await renewToken();
      if (token && !isClosed) socket.connect();
    } catch {
      // Signed out (the session store says so) or offline: stay disconnected and poll.
    } finally {
      isRenewing = false;
    }
  };

  socket.on('connect', () => {
    renewals = 0;
    setStatus('connected');
  });
  socket.on('disconnect', (reason) => {
    setStatus('disconnected');
    // The gateway closes a socket once its token has expired: renew, then connect again.
    if (reason === 'io server disconnect') void renewAndConnect();
  });
  socket.on('connect_error', (error) => {
    setStatus('disconnected');
    if (error.message === UNAUTHORIZED_MESSAGE) void renewAndConnect();
  });
  socket.onAny((event: string, payload: unknown) => {
    if (!isClosed) onEvent(event, payload);
  });

  const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
  const onOnline = () => {
    renewals = 0;
    if (!socket.connected && !socket.active) socket.connect();
  };
  const onOffline = () => setStatus('disconnected');
  if (typeof window !== 'undefined') {
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
  }

  if (isOffline()) {
    setStatus('disconnected');
  } else {
    setStatus('connecting');
    socket.connect();
  }

  return {
    send: (event, payload) => {
      if (!isClosed && socket.connected) socket.emit(event, payload);
    },
    close: () => {
      onStatus('off');
      isClosed = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      }
      socket.disconnect();
    },
  };
}
