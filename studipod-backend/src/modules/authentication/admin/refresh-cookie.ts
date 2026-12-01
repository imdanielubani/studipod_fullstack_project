import type { FastifyReply, FastifyRequest } from 'fastify';

export const ADMIN_REFRESH_COOKIE = 'studipod_admin_refresh';

export interface RefreshCookieOptions {
  /** Path the cookie is scoped to, for example "/api/v1/admin/auth". */
  readonly path: string;
  readonly maxAgeMs: number;
  /** False only for plain-HTTP local development. */
  readonly secure: boolean;
}

/**
 * The refresh token travels only in this HttpOnly, SameSite=Strict cookie,
 * scoped to the admin auth routes so no other request carries it.
 */
export function setRefreshCookie(
  reply: FastifyReply,
  token: string,
  options: RefreshCookieOptions,
): void {
  void reply.setCookie(ADMIN_REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: options.secure,
    sameSite: 'strict',
    path: options.path,
    maxAge: Math.floor(options.maxAgeMs / 1000),
  });
}

export function clearRefreshCookie(reply: FastifyReply, options: RefreshCookieOptions): void {
  void reply.clearCookie(ADMIN_REFRESH_COOKIE, {
    httpOnly: true,
    secure: options.secure,
    sameSite: 'strict',
    path: options.path,
  });
}

export function readRefreshCookie(request: FastifyRequest): string | undefined {
  const value = request.cookies[ADMIN_REFRESH_COOKIE];
  return value ? value : undefined;
}

export function readBearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  const match = header ? /^Bearer\s+(\S+)$/i.exec(header) : null;
  return match?.[1] ?? null;
}
