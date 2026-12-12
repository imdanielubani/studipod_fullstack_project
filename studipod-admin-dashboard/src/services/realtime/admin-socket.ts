import { io, type Socket } from 'socket.io-client';

import { ADMIN_EVENT_NAMES, emitAdminEvent } from './admin-events';

export type AdminSocketOptions = {
  /** Gateway address from NEXT_PUBLIC_WS_URL, without the namespace. */
  url: string;
  /** The in-memory admin access token (never stored in localStorage). */
  getToken: () => string | null;
  /** Renews the access token over REST; null when the session can't be renewed. */
  refreshToken: () => Promise<string | null>;
  /** Swappable for tests. */
  connect?: typeof io;
};

const UNAUTHORIZED = 'unauthorized';
/** Waits before trying again after the server closed the socket (token expiry). */
const RECONNECT_DELAY_MS = 1000;

/**
 * Connects to the /admin namespace. The token is read on every connection attempt, so a
 * refreshed token is used straight away. A rejected or expired token refreshes the
 * session over REST and connects again; when the session can't be renewed the socket
 * stays closed. Returns the function that disconnects for good.
 */
export function connectAdminSocket({
  url,
  getToken,
  refreshToken,
  connect = io,
}: AdminSocketOptions): () => void {
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const socket: Socket = connect(`${url}/admin`, {
    auth: (send) => send({ token: getToken() ?? '' }),
    transports: ['websocket', 'polling'],
  });

  const renewAndReconnect = async () => {
    const token = await refreshToken().catch(() => null);
    if (closed || !token) return;
    socket.connect();
  };

  socket.on('connect_error', (error: Error) => {
    if (error.message === UNAUTHORIZED) void renewAndReconnect();
  });
  socket.on('disconnect', (reason: string) => {
    // The server closes the socket after the token expires; the client must reconnect.
    if (closed || reason !== 'io server disconnect') return;
    timer = setTimeout(() => void renewAndReconnect(), RECONNECT_DELAY_MS);
  });
  for (const name of ADMIN_EVENT_NAMES) {
    socket.on(name, (payload: unknown) => emitAdminEvent(name, payload));
  }

  return () => {
    closed = true;
    if (timer) clearTimeout(timer);
    socket.removeAllListeners();
    socket.disconnect();
  };
}
