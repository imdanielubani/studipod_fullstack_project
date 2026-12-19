import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { authConfig } from '../../config/auth.config';
import { jwtConfig } from '../../config/jwt.config';
import { twoStepKeyProblems } from './two-step/two-step-cipher';

const MIN_DEPLOYED_SECRET_LENGTH = 32;
const PLACEHOLDER_MARKERS = ['change-me', '<generated>'];

/** Returns a description of every problem with the authentication secrets. */
export function findSecretProblems(
  secrets: Readonly<Record<string, string>>,
  strict: boolean,
): string[] {
  return Object.entries(secrets).flatMap(([name, value]) => {
    if (!value) return [`${name} is not set`];
    if (!strict) return [];
    if (PLACEHOLDER_MARKERS.some((marker) => value.includes(marker))) {
      return [`${name} still contains a placeholder`];
    }
    if (value.length < MIN_DEPLOYED_SECRET_LENGTH) {
      return [`${name} must be at least ${MIN_DEPLOYED_SECRET_LENGTH} characters`];
    }
    return [];
  });
}

/**
 * Each token secret must be unique: a shared secret would let one kind of
 * token (for example a candidate's) be accepted as another (an admin's).
 */
export function findReusedSecrets(jwt: {
  readonly admin: { readonly accessSecret: string; readonly refreshSecret: string };
  readonly candidate: { readonly accessSecret: string; readonly refreshSecret: string };
}): string[] {
  const secrets: ReadonlyArray<readonly [string, string]> = [
    ['JWT_ADMIN_ACCESS_SECRET', jwt.admin.accessSecret],
    ['JWT_ADMIN_REFRESH_SECRET', jwt.admin.refreshSecret],
    ['JWT_ACCESS_SECRET', jwt.candidate.accessSecret],
    ['JWT_REFRESH_SECRET', jwt.candidate.refreshSecret],
  ];
  const problems: string[] = [];
  secrets.forEach(([name, value], index) => {
    for (const [otherName, otherValue] of secrets.slice(index + 1)) {
      if (value && value === otherValue) problems.push(`${name} and ${otherName} must differ`);
    }
  });
  return problems;
}

/**
 * Refuses to start without usable authentication secrets. Staging and
 * production also reject placeholders and short values.
 */
@Injectable()
export class AuthSecretsCheck implements OnModuleInit {
  constructor(
    @Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>,
    @Inject(jwtConfig.KEY) private readonly jwt: ConfigType<typeof jwtConfig>,
    @Inject(authConfig.KEY) private readonly auth: ConfigType<typeof authConfig>,
  ) {}

  onModuleInit(): void {
    const strict = !['development', 'test'].includes(this.app.environment);
    const problems = findSecretProblems(
      {
        JWT_ADMIN_ACCESS_SECRET: this.jwt.admin.accessSecret,
        JWT_ADMIN_REFRESH_SECRET: this.jwt.admin.refreshSecret,
        JWT_ACCESS_SECRET: this.jwt.candidate.accessSecret,
        JWT_REFRESH_SECRET: this.jwt.candidate.refreshSecret,
        COOKIE_SECRET: this.jwt.cookieSecret,
      },
      strict,
    );
    problems.push(...findReusedSecrets(this.jwt));
    problems.push(...twoStepKeyProblems(this.auth.twoStepEncryptionKey, strict));
    if (strict && this.app.trustProxyHops < 1) {
      // Behind Cloudflare and Traefik, 0 hops makes every client share the proxy's IP:
      // one rate-limit bucket for everyone and wrong IPs in the audit log.
      problems.push('TRUST_PROXY_HOPS must be at least 1 behind the reverse proxy');
    }
    if (problems.length > 0) {
      throw new Error(`Invalid authentication configuration: ${problems.join('; ')}`);
    }
  }
}
