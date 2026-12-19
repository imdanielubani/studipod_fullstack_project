import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  AuditOutcome,
  IdentityProvider,
  Prisma,
  type UserIdentity,
} from '../../database/prisma/generated/client';
import { FirebaseAuthVerifier } from '../../integrations/firebase/firebase-auth';
import { GoogleSignInVerifier } from '../../integrations/google/google-sign-in';
import type { SignInProvider, SignInVerification } from '../../integrations/sign-in-identity';
import { AuditLogService } from '../../modules/admin/audit-logs/audit-log.service';
import { isUuid } from '../../modules/authentication/admin/account/uuid';
import { normaliseEmail } from '../candidate-auth/normalise-email';
import {
  candidateUnauthenticated,
  ssoFailed,
  ssoUnavailable,
} from '../candidate-auth/candidate-auth.errors';
import { AccountSettingsEmails } from './account-settings.emails';
import { ACCOUNT_AUDIT } from './account.constants';
import {
  identityInUse,
  identityNotFound,
  lastSignInMethod,
  otherProviderLinked,
  providerAlreadyLinked,
} from './account.errors';

const UNIQUE_VIOLATION = 'P2002';

const TO_DB: Readonly<Record<SignInProvider, IdentityProvider>> = {
  google: IdentityProvider.GOOGLE,
  apple: IdentityProvider.APPLE,
};
const FROM_DB: Readonly<Record<IdentityProvider, SignInProvider>> = {
  [IdentityProvider.GOOGLE]: 'google',
  [IdentityProvider.APPLE]: 'apple',
};

export interface LinkedAccountView {
  readonly id: string;
  readonly provider: SignInProvider;
  /** The email the provider reported when it was connected. */
  readonly email: string;
  readonly linkedAt: string;
  readonly lastUsedAt: string;
}

/** Settings › Connected accounts › Log-in methods. */
export interface SignInMethodsView {
  readonly email: string;
  readonly hasPassword: boolean;
  readonly linked: readonly LinkedAccountView[];
  /** The Google and Apple rows Settings shows (see {@link shownProviders}). */
  readonly providers: readonly SignInProvider[];
}

const PROVIDER_ORDER: readonly SignInProvider[] = ['apple', 'google'];

/**
 * Which of Google and Apple an account sees in Connected accounts. Nothing linked (an email
 * and password account): both, to connect one. Otherwise only what is linked, so someone who
 * signs in with Google never sees Apple and the other way round. An older account with both
 * linked sees both, so it can still disconnect one.
 */
export function shownProviders(
  linked: readonly { readonly provider: SignInProvider }[],
): SignInProvider[] {
  if (linked.length === 0) return [...PROVIDER_ORDER];
  return PROVIDER_ORDER.filter((provider) => linked.some((entry) => entry.provider === provider));
}

export function linkedAccountView(identity: UserIdentity): LinkedAccountView {
  return {
    id: identity.id,
    provider: FROM_DB[identity.provider],
    email: identity.email,
    linkedAt: identity.createdAt.toISOString(),
    lastUsedAt: identity.lastUsedAt.toISOString(),
  };
}

/** True when the account can still log in without the identity being removed. */
export function canUnlink(hasPassword: boolean, otherIdentities: number): boolean {
  return hasPassword || otherIdentities > 0;
}

/**
 * Google and Apple logins linked to the account. Connecting uses the same pop-ups as log in
 * (Google's code, Apple's Firebase ID token), verified the same way, and attaches the identity
 * to the signed-in account; one that belongs to another account is refused, and so is the
 * other provider once one is connected (one of Google or Apple). The owner is emailed about
 * every new connection. Disconnecting is allowed only while another way to log
 * in remains.
 */
@Injectable()
export class SignInMethodsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly google: GoogleSignInVerifier,
    private readonly firebase: FirebaseAuthVerifier,
    private readonly emails: AccountSettingsEmails,
    private readonly audit: AuditLogService,
  ) {}

  async list(userId: string): Promise<SignInMethodsView> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { identities: { orderBy: { createdAt: 'asc' } } },
    });
    if (!user) throw candidateUnauthenticated();
    const linked = user.identities.map(linkedAccountView);
    return {
      email: user.email,
      hasPassword: user.passwordHash !== null,
      linked,
      providers: shownProviders(linked),
    };
  }

  async linkGoogle(userId: string, code: string): Promise<SignInMethodsView> {
    if (!this.google.isConfigured()) throw ssoUnavailable();
    return this.link(userId, 'google', await this.google.verify(code));
  }

  async linkApple(userId: string, idToken: string): Promise<SignInMethodsView> {
    if (!this.firebase.isConfigured()) throw ssoUnavailable();
    return this.link(userId, 'apple', await this.firebase.verify(idToken));
  }

  async unlink(userId: string, identityId: string): Promise<SignInMethodsView> {
    if (!isUuid(identityId)) throw identityNotFound();
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { identities: true },
    });
    if (!user) throw candidateUnauthenticated();
    const identity = user.identities.find((entry) => entry.id === identityId);
    if (!identity) throw identityNotFound();
    if (!canUnlink(user.passwordHash !== null, user.identities.length - 1)) {
      throw lastSignInMethod();
    }
    await this.prisma.userIdentity.deleteMany({ where: { id: identityId, userId } });
    await this.audit.recordSafely({
      action: ACCOUNT_AUDIT.identityUnlinked,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId, provider: FROM_DB[identity.provider] },
    });
    return this.list(userId);
  }

  private async link(
    userId: string,
    provider: SignInProvider,
    verification: SignInVerification,
  ): Promise<SignInMethodsView> {
    if (!verification.ok) {
      if (verification.reason === 'UNREACHABLE') throw ssoUnavailable();
      throw ssoFailed(verification.reason);
    }
    const { identity } = verification;
    if (identity.provider !== provider) throw ssoFailed('UNSUPPORTED_PROVIDER');
    if (!identity.emailVerified) throw ssoFailed('EMAIL_NOT_VERIFIED');

    const dbProvider = TO_DB[provider];
    const existing = await this.prisma.userIdentity.findUnique({
      where: {
        provider_providerSubject: { provider: dbProvider, providerSubject: identity.subject },
      },
    });
    // Connecting the same account again changes nothing.
    if (existing?.userId === userId) return this.list(userId);
    if (existing) throw identityInUse();
    const current = await this.prisma.userIdentity.findMany({
      where: { userId },
      select: { provider: true },
    });
    if (current.some((entry) => entry.provider === dbProvider)) throw providerAlreadyLinked();
    // One of Google or Apple: once one is connected the other isn't offered (or accepted).
    if (current.length > 0) throw otherProviderLinked();

    const now = new Date();
    try {
      await this.prisma.userIdentity.create({
        data: {
          userId,
          provider: dbProvider,
          providerSubject: identity.subject,
          email: normaliseEmail(identity.email),
          lastUsedAt: now,
        },
      });
    } catch (error: unknown) {
      if (isUniqueViolation(error)) throw identityInUse();
      throw error;
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user) this.emails.signInMethodAdded(user, provider, now);
    await this.audit.recordSafely({
      action: ACCOUNT_AUDIT.identityLinked,
      outcome: AuditOutcome.SUCCESS,
      metadata: { userId, provider },
    });
    return this.list(userId);
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION;
}
