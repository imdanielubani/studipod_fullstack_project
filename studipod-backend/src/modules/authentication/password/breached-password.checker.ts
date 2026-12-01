import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { authConfig } from '../../../config/auth.config';

const RANGE_API = 'https://api.pwnedpasswords.com/range/';
const PREFIX_LENGTH = 5;
const TIMEOUT_MS = 3000;

/**
 * Have I Been Pwned "range" check. Only the first 5 hex characters of the
 * password's SHA-1 leave the server (k-anonymity), padded responses hide the
 * match count. If the service is unreachable the check is skipped (logged):
 * an outage must not stop administrators resetting their passwords.
 */
@Injectable()
export class BreachedPasswordChecker {
  private readonly logger = new Logger(BreachedPasswordChecker.name);

  constructor(@Inject(authConfig.KEY) private readonly auth: ConfigType<typeof authConfig>) {}

  async isBreached(password: string): Promise<boolean> {
    if (!this.auth.breachedPasswordCheckEnabled) return false;

    const digest = createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
    const prefix = digest.slice(0, PREFIX_LENGTH);
    const suffix = digest.slice(PREFIX_LENGTH);
    try {
      const response = await fetch(`${RANGE_API}${prefix}`, {
        headers: { 'Add-Padding': 'true', 'User-Agent': 'studipod-api' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        this.logger.warn(`Breached-password check skipped: HTTP ${response.status}`);
        return false;
      }
      return containsSuffix(await response.text(), suffix);
    } catch (error: unknown) {
      this.logger.warn(
        `Breached-password check skipped: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}

/** Parses "SUFFIX:COUNT" lines; padding entries have a count of 0. */
export function containsSuffix(body: string, suffix: string): boolean {
  return body.split(/\r?\n/).some((line) => {
    const [candidate, count] = line.trim().split(':');
    return candidate === suffix && Number.parseInt(count ?? '0', 10) > 0;
  });
}
