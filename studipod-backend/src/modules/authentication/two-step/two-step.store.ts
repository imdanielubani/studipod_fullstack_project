import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { authConfig } from '../../../config/auth.config';
import { PrismaService } from '../../../database/prisma.service';
import { generateRecoveryCodes, recoveryCodeDigest } from './recovery-codes';
import { generateTotpSecret, matchTotp, otpauthUri } from './totp';
import { TwoStepCipher } from './two-step-cipher';

const MINUTE_MS = 60_000;

export const TWO_STEP_RULES = {
  /** A set-up must be confirmed with a code within 15 minutes. */
  setupTtlMs: 15 * MINUTE_MS,
  issuer: 'StudiPod',
} as const;

export interface TwoStepStatus {
  readonly enabled: boolean;
  readonly enabledAt: Date | null;
  readonly recoveryCodesLeft: number;
}

export interface TwoStepSetup {
  /** Base32, for typing into the app by hand. */
  readonly secret: string;
  /** otpauth:// link; the webapp draws it as a QR code. */
  readonly otpauthUri: string;
  readonly expiresAt: Date;
}

export type ConfirmSetupResult =
  | { readonly ok: true; readonly enabledAt: Date; readonly recoveryCodes: readonly string[] }
  | { readonly ok: false; readonly reason: 'NO_SETUP' | 'INCORRECT' };

/**
 * Two-step verification state of candidate accounts: the encrypted authenticator secret,
 * the last accepted time step (a code works once) and the recovery codes. Knows nothing about
 * requests, lockouts or emails; the gateway and the admin dashboard build on it.
 */
@Injectable()
export class TwoStepStore {
  private cipherInstance: TwoStepCipher | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(authConfig.KEY) private readonly auth: ConfigType<typeof authConfig>,
  ) {}

  /** Created on first use; AuthSecretsCheck has refused to start with a bad key. */
  private get cipher(): TwoStepCipher {
    this.cipherInstance ??= new TwoStepCipher(this.auth.twoStepEncryptionKey);
    return this.cipherInstance;
  }

  async status(userId: string): Promise<TwoStepStatus> {
    const [row, left] = await Promise.all([
      this.prisma.userTwoStep.findUnique({ where: { userId }, select: { enabledAt: true } }),
      this.prisma.userRecoveryCode.count({ where: { userId, usedAt: null } }),
    ]);
    const enabledAt = row?.enabledAt ?? null;
    return { enabled: enabledAt !== null, enabledAt, recoveryCodesLeft: enabledAt ? left : 0 };
  }

  async isEnabled(userId: string): Promise<boolean> {
    const row = await this.prisma.userTwoStep.findUnique({
      where: { userId },
      select: { enabledAt: true },
    });
    return Boolean(row?.enabledAt);
  }

  /** True while a set-up is waiting for its first code. */
  async hasPendingSetup(userId: string, now: Date): Promise<boolean> {
    const row = await this.prisma.userTwoStep.findUnique({
      where: { userId },
      select: { pendingSecret: true, pendingExpiresAt: true },
    });
    return Boolean(row?.pendingSecret && row.pendingExpiresAt && row.pendingExpiresAt > now);
  }

  /** A new secret waiting for its first code. Replaces any set-up in progress. */
  async beginSetup(userId: string, email: string, now: Date): Promise<TwoStepSetup> {
    const secret = generateTotpSecret();
    const expiresAt = new Date(now.getTime() + TWO_STEP_RULES.setupTtlMs);
    const pendingSecret = this.cipher.encrypt(secret, userId);
    await this.prisma.userTwoStep.upsert({
      where: { userId },
      create: { userId, pendingSecret, pendingExpiresAt: expiresAt },
      update: { pendingSecret, pendingExpiresAt: expiresAt },
    });
    return {
      secret,
      otpauthUri: otpauthUri(secret, email, TWO_STEP_RULES.issuer),
      expiresAt,
    };
  }

  /** The first code from the app turns two-step on and makes the recovery codes. */
  async confirmSetup(userId: string, code: string, now: Date): Promise<ConfirmSetupResult> {
    const row = await this.prisma.userTwoStep.findUnique({ where: { userId } });
    if (!row?.pendingSecret || !row.pendingExpiresAt || row.pendingExpiresAt <= now) {
      return { ok: false, reason: 'NO_SETUP' };
    }
    const secret = this.cipher.decrypt(row.pendingSecret, userId);
    const step = matchTotp(secret, code, now);
    if (step === null) return { ok: false, reason: 'INCORRECT' };

    const recoveryCodes = generateRecoveryCodes();
    const done = await this.prisma.$transaction(async (tx) => {
      // Only the set-up that was checked is confirmed (two confirms can't both win).
      const { count } = await tx.userTwoStep.updateMany({
        where: { userId, pendingSecret: row.pendingSecret },
        data: {
          secret: this.cipher.encrypt(secret, userId),
          enabledAt: now,
          lastUsedStep: step,
          pendingSecret: null,
          pendingExpiresAt: null,
        },
      });
      if (count === 0) return false;
      await this.replaceCodes(tx, userId, recoveryCodes);
      return true;
    });
    return done ? { ok: true, enabledAt: now, recoveryCodes } : { ok: false, reason: 'NO_SETUP' };
  }

  /**
   * True when the code is from the app, within ±1 step and newer than the last one accepted.
   * Accepting it records its step, atomically, so the same code can't be used twice.
   */
  async checkCode(userId: string, code: string, now: Date): Promise<boolean> {
    const row = await this.prisma.userTwoStep.findUnique({ where: { userId } });
    if (!row?.secret || !row.enabledAt) return false;
    const step = matchTotp(this.cipher.decrypt(row.secret, userId), code, now);
    if (step === null) return false;
    const { count } = await this.prisma.userTwoStep.updateMany({
      where: {
        userId,
        enabledAt: { not: null },
        OR: [{ lastUsedStep: null }, { lastUsedStep: { lt: step } }],
      },
      data: { lastUsedStep: step },
    });
    return count === 1;
  }

  /** Spends a recovery code. Returns how many are left, or null when it doesn't work. */
  async useRecoveryCode(userId: string, code: string, now: Date): Promise<number | null> {
    if (!(await this.isEnabled(userId))) return null;
    const codeDigest = recoveryCodeDigest(this.cipher.digestKey, userId, code);
    if (!codeDigest) return null;
    const { count } = await this.prisma.userRecoveryCode.updateMany({
      where: { userId, codeDigest, usedAt: null },
      data: { usedAt: now },
    });
    if (count === 0) return null;
    return this.prisma.userRecoveryCode.count({ where: { userId, usedAt: null } });
  }

  /** A new set of recovery codes; the old ones stop working. */
  async regenerateCodes(userId: string): Promise<readonly string[]> {
    const codes = generateRecoveryCodes();
    await this.prisma.$transaction((tx) => this.replaceCodes(tx, userId, codes));
    return codes;
  }

  /** Turns two-step off: the secret and every recovery code go. False if it wasn't on. */
  async turnOff(userId: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.userTwoStep.deleteMany({
        where: { userId, enabledAt: { not: null } },
      });
      await tx.userRecoveryCode.deleteMany({ where: { userId } });
      return count > 0;
    });
  }

  private async replaceCodes(
    tx: Pick<PrismaService, 'userRecoveryCode'>,
    userId: string,
    codes: readonly string[],
  ): Promise<void> {
    await tx.userRecoveryCode.deleteMany({ where: { userId } });
    await tx.userRecoveryCode.createMany({
      data: codes.map((code) => ({
        userId,
        codeDigest: recoveryCodeDigest(this.cipher.digestKey, userId, code) ?? '',
      })),
    });
  }
}
