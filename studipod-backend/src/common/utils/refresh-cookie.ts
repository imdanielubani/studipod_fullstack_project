import type { FastifyReply, FastifyRequest } from 'fastify';

/** The administrator refresh cookie (admin dashboard). */
export const ADMIN_REFRESH_COOKIE = 'studipod_admin_refresh';
/** The candidate refresh cookie (webapp). */
export const CANDIDATE_REFRESH_COOKIE = 'studipod_refresh';

export interface RefreshCookieOptions {
  readonly name: string;
  /** Path the cookie is scoped to, for example "/api/v1/admin/auth". */
  readonly path: string;
  readonly maxAgeMs: number;
  /** False only for plain-HTTP local development. */
  readonly secure: boolean;
}

/**
 * The refresh token travels only in an HttpOnly, SameSite=Strict cookie,
 * scoped to its auth routes so no other request carries it. A session-only
 * cookie (no Max-Age) is dropped when the browser closes.
 */
export function setRefreshCookie(
  reply: FastifyReply,
  token: string,
  options: RefreshCookieOptions,
  { sessionOnly = false }: { readonly sessionOnly?: boolean } = {},
): void {
  void reply.setCookie(options.name, token, {
    httpOnly: true,
    secure: options.secure,
    sameSite: 'strict',
    path: options.path,
    ...(sessionOnly ? {} : { maxAge: Math.floor(options.maxAgeMs / 1000) }),
  });
}

export function clearRefreshCookie(reply: FastifyReply, options: RefreshCookieOptions): void {
  void reply.clearCookie(options.name, {
    httpOnly: true,
    secure: options.secure,
    sameSite: 'strict',
    path: options.path,
  });
}

export function readRefreshCookie(
  request: FastifyRequest,
  options: RefreshCookieOptions,
): string | undefined {
  const value = request.cookies[options.name];
  return value ? value : undefined;
}

export function readBearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  const match = header ? /^Bearer\s+(\S+)$/i.exec(header) : null;
  return match?.[1] ?? null;
}
