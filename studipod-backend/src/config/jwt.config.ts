import { registerAs } from '@nestjs/config';
import { readDuration, readString } from './config.helpers';

// Candidate and administrator tokens use separate secrets and audiences so a
// candidate token can never be replayed against admin routes.
export const jwtConfig = registerAs('jwt', () => ({
  issuer: readString('JWT_ISSUER', 'studipod-api'),
  candidate: {
    audience: readString('JWT_CANDIDATE_AUDIENCE', 'studipod-webapp'),
    /** Signs candidate access tokens (HS512). */
    accessSecret: readString('JWT_ACCESS_SECRET'),
    accessTtlMs: readDuration('JWT_ACCESS_TTL', '15m'),
    /** HMAC key for candidate refresh tokens at rest. Only digests are stored. */
    refreshSecret: readString('JWT_REFRESH_SECRET'),
    /** A session ends after this long without a refresh. */
    sessionIdleTimeoutMs: readDuration('JWT_REFRESH_TTL', '30d'),
  },
  admin: {
    audience: readString('JWT_ADMIN_AUDIENCE', 'studipod-admin'),
    /** Signs admin access tokens (HS512) and access-request tokens. */
    accessSecret: readString('JWT_ADMIN_ACCESS_SECRET'),
    accessTtlMs: readDuration('JWT_ADMIN_ACCESS_TTL', '10m'),
    /**
     * HMAC key for every admin secret stored at rest: refresh tokens, emailed
     * sign-in codes and password reset tokens. Only digests are stored.
     */
    refreshSecret: readString('JWT_ADMIN_REFRESH_SECRET'),
    /** A session ends after this long without a refresh (no absolute maximum). */
    sessionIdleTimeoutMs: readDuration('JWT_ADMIN_REFRESH_TTL', '24h'),
  },
  cookieSecret: readString('COOKIE_SECRET'),
}));
