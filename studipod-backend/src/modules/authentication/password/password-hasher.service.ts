import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import * as argon2 from 'argon2';
import { appConfig } from '../../../config/app.config';

/** Argon2id hashing with parameters from ARGON2_* (stored inside each hash). */
@Injectable()
export class PasswordHasher {
  private readonly options: argon2.HashOptions;
  private dummyHash: Promise<string> | null = null;

  constructor(@Inject(appConfig.KEY) app: ConfigType<typeof appConfig>) {
    this.options = {
      type: argon2.argon2id,
      memoryCost: app.passwordHashing.memoryKib,
      timeCost: app.passwordHashing.timeCost,
      parallelism: app.passwordHashing.parallelism,
    };
  }

  hash(password: string): Promise<string> {
    return argon2.hash(password, { ...this.options, raw: false });
  }

  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      // A malformed stored hash never authenticates.
      return false;
    }
  }

  /**
   * Spends the same time as a real check when no account (or no password)
   * exists, so response time does not reveal which emails are registered.
   */
  async verifyAgainstDummy(password: string): Promise<false> {
    this.dummyHash ??= this.hash('studipod-timing-equaliser');
    await this.verify(await this.dummyHash, password);
    return false;
  }

  needsRehash(hash: string): boolean {
    try {
      const { memoryCost, timeCost, parallelism } = this.options;
      return argon2.needsRehash(hash, { memoryCost, timeCost, parallelism });
    } catch {
      return false;
    }
  }
}
