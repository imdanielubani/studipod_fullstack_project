import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { generateOpaqueToken, hmacDigest } from '../../common/utils/secure-token';
import { jwtConfig } from '../../config/jwt.config';

/**
 * One-time appeal links for suspended or blocked people, who can't sign in. Only a keyed
 * digest of the token is stored.
 */
@Injectable()
export class AppealTokens {
  constructor(@Inject(jwtConfig.KEY) private readonly config: ConfigType<typeof jwtConfig>) {}

  issue(): { token: string; digest: string } {
    const token = generateOpaqueToken();
    return { token, digest: this.digest(token) };
  }

  digest(token: string): string {
    return hmacDigest(this.config.candidate.refreshSecret, `appeal:${token}`);
  }
}
