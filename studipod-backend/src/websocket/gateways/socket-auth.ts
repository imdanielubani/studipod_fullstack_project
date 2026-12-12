import type { Socket } from 'socket.io';
import { TOKEN_GRACE_MS, UNAUTHORIZED } from '../events/realtime-events';

/** Who a socket belongs to, stored in socket.data after the handshake. */
export interface SocketIdentity {
  readonly userId: string;
  /** When the access token expires (ms since the epoch), or null when it has no expiry. */
  readonly expiresAt: number | null;
}

const BEARER = /^Bearer\s+(.+)$/i;
const MAX_TOKEN_LENGTH = 4096;
/** setTimeout can wait at most about 24 days. */
const MAX_TIMER_MS = 2_147_483_647;

/** The access token from `auth.token` (or an Authorization header for non-browser clients). */
export function tokenOf(socket: Socket): string | null {
  const auth: unknown = socket.handshake.auth;
  const fromAuth =
    auth && typeof auth === 'object' ? (auth as { token?: unknown }).token : undefined;
  const header = socket.handshake.headers.authorization;
  const fromHeader = typeof header === 'string' ? BEARER.exec(header)?.[1] : undefined;
  const raw = typeof fromAuth === 'string' ? fromAuth : fromHeader;
  const token = raw?.replace(/^Bearer\s+/i, '').trim();
  return token && token.length <= MAX_TOKEN_LENGTH ? token : null;
}

/** The connect_error every refused handshake gets; never says why. */
export function unauthorized(): Error {
  return new Error(UNAUTHORIZED);
}

/**
 * Disconnects the socket a minute after its token expires. The client then reconnects
 * with a refreshed token.
 */
export function watchExpiry(socket: Socket, expiresAt: number | null, now = Date.now()): void {
  if (expiresAt === null) return;
  const delay = Math.min(MAX_TIMER_MS, Math.max(0, expiresAt + TOKEN_GRACE_MS - now));
  const timer = setTimeout(() => socket.disconnect(true), delay);
  timer.unref();
  socket.once('disconnect', () => clearTimeout(timer));
}
