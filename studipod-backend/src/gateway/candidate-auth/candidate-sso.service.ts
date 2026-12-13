import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../common/utils/request-context';
import { PrismaService } from '../../database/prisma.service';
import {
  IdentityProvider,
  Prisma,
  UserStatus,
  type User,
} from '../../database/prisma/generated/client';
import { FirebaseAuthVerifier } from '../../integrations/firebase/firebase-auth';
import { GoogleSignInVerifier } from '../../integrations/google/google-sign-in';
import type { SignInIdentity, SignInVerification } from '../../integrations/sign-in-identity';
import { AccountReopenService } from '../../modules/users/account-reopen.service';
import { normaliseEmail } from './candidate-accounts.service';
import { CandidateAuthEmails } from './candidate-auth.emails';
import {
  accountUnavailable,
  ssoEmailHasPassword,
  ssoFailed,
  ssoUnavailable,
} from './candidate-auth.errors';
import { CandidateSessionService, type IssuedCandidateSession } from './candidate-session.service';

const PROVIDERS: Readonly<Record<SignInIdentity['provider'], IdentityProvider>> = {
  google: IdentityProvider.GOOGLE,
  apple: IdentityProvider.APPLE,
};
const UNIQUE_VIOLATION = 'P2002';
const MAX_NAME_LENGTH = 100;

interface FoundAccount {
  readonly user: User;
  /** This log in verified the email for the first time (a new account, or an unverified one). */
  readonly newlyVerified: boolean;
}

/** "Amara Ngozi Okafor" → Amara / Ngozi Okafor; no name → the email's local part. */
export function namesFrom(name: string | null, email: string): { first: string; last: string } {
  const parts = (name ?? '').split(/\s+/).filter(Boolean);
  const first = parts[0] ?? email.split('@')[0] ?? '';
  const last = parts.slice(1).join(' ');
  return { first: first.slice(0, MAX_NAME_LENGTH), last: last.slice(0, MAX_NAME_LENGTH) };
}

/**
 * Google / Apple log in. Google: the webapp opens Google's own pop-up and sends the one-time
 * code, which is exchanged and verified with Google directly. Apple: the webapp signs in with
 * Firebase Authentication and sends the Firebase ID token. Either way this applies StudiPod's
 * own account rules, then starts a normal StudiPod session (the provider never holds it).
 *
 * - A linked Google / Apple login: logs in.
 * - A new email: creates an account, already verified (the provider confirmed the email).
 * - An email with a password account: SSO_EMAIL_HAS_PASSWORD, as designed (log in with the
 *   password instead), so a provider account can never take over a password account.
 * - An account created through the other provider (no password): links this one too.
 *
 * The first time an account's email becomes verified here, the "email verified" email is
 * sent once (only the request that made the change sends it).
 */
@Injectable()
export class CandidateSsoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly google: GoogleSignInVerifier,
    private readonly firebase: FirebaseAuthVerifier,
    private readonly sessions: CandidateSessionService,
    private readonly reopen: AccountReopenService,
    private readonly emails: CandidateAuthEmails,
  ) {}

  /** Google: the one-time code from Google's pop-up. */
  async logInWithGoogle(code: string, context: RequestContext): Promise<IssuedCandidateSession> {
    if (!this.google.isConfigured()) throw ssoUnavailable();
    return this.complete(await this.google.verify(code), context);
  }

  /** Apple (through Firebase): the Firebase ID token. */
  async logInWithFirebase(
    idToken: string,
    context: RequestContext,
  ): Promise<IssuedCandidateSession> {
    if (!this.firebase.isConfigured()) throw ssoUnavailable();
    return this.complete(await this.firebase.verify(idToken), context);
  }

  private async complete(
    verification: SignInVerification,
    context: RequestContext,
  ): Promise<IssuedCandidateSession> {
    if (!verification.ok) {
      if (verification.reason === 'UNREACHABLE') throw ssoUnavailable();
      throw ssoFailed(verification.reason);
    }
    const { identity } = verification;
    if (!identity.emailVerified) throw ssoFailed('EMAIL_NOT_VERIFIED');

    const found = await this.findOrCreate(identity).catch(async (error: unknown) => {
      // Two first log-ins at once: the other request created the account; use it.
      if (isUniqueViolation(error)) return this.findOrCreate(identity);
      throw error;
    });
    // Logging in within 30 days of an approved deactivation keeps the account.
    const { user: current, reopened } = await this.reopen.reopenIfClosed(found.user);
    if (current.status !== UserStatus.ACTIVE) throw accountUnavailable(current.status);
    if (found.newlyVerified) {
      this.emails.deliverLater(this.emails.accountVerified(current));
    }
    return this.sessions.start(current, context, { persistent: true, accountRestored: reopened });
  }

  private async findOrCreate(identity: SignInIdentity): Promise<FoundAccount> {
    const provider = PROVIDERS[identity.provider];
    const email = normaliseEmail(identity.email);
    const now = new Date();

    const linked = await this.prisma.userIdentity.findUnique({
      where: { provider_providerSubject: { provider, providerSubject: identity.subject } },
      include: { user: true },
    });
    if (linked) {
      await this.prisma.userIdentity.update({
        where: { id: linked.id },
        data: { lastUsedAt: now },
      });
      return { user: linked.user, newlyVerified: false };
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing?.passwordHash) throw ssoEmailHasPassword(existing.email);
    if (existing) {
      await this.prisma.userIdentity.create({
        data: {
          userId: existing.id,
          provider,
          providerSubject: identity.subject,
          email,
          lastUsedAt: now,
        },
      });
      return this.markVerified(existing, now);
    }

    const names = namesFrom(identity.name, email);
    const user = await this.prisma.user.create({
      data: {
        email,
        firstName: names.first,
        lastName: names.last,
        emailVerifiedAt: now,
        identities: {
          create: { provider, providerSubject: identity.subject, email, lastUsedAt: now },
        },
      },
    });
    return { user, newlyVerified: true };
  }

  /** Google or Apple confirmed the email; only a change from unverified counts. */
  private async markVerified(user: User, now: Date): Promise<FoundAccount> {
    if (user.emailVerifiedAt) return { user, newlyVerified: false };
    const { count } = await this.prisma.user.updateMany({
      where: { id: user.id, emailVerifiedAt: null },
      data: { emailVerifiedAt: now },
    });
    const current = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    return { user: current, newlyVerified: count > 0 };
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION;
}
