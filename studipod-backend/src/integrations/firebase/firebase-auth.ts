import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { cert, deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { pushConfig } from '../../config/push.config';

/** The providers candidates may sign in with through Firebase. */
export type FirebaseSignInProvider = 'google' | 'apple';

const PROVIDER_IDS: Readonly<Record<string, FirebaseSignInProvider>> = {
  'google.com': 'google',
  'apple.com': 'apple',
};

/** What the backend trusts from a verified Firebase ID token. */
export interface FirebaseIdentity {
  readonly provider: FirebaseSignInProvider;
  /** The provider's own stable user ID (not the Firebase UID). */
  readonly subject: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly name: string | null;
}

export type FirebaseVerification =
  | { readonly ok: true; readonly identity: FirebaseIdentity }
  | { readonly ok: false; readonly reason: 'INVALID_TOKEN' | 'UNSUPPORTED_PROVIDER' | 'NO_EMAIL' };

const APP_NAME = 'studipod-auth';

/** Settings needed to verify tokens; the same Firebase project serves push notifications. */
export function isFirebaseConfigured(settings: ConfigType<typeof pushConfig>): boolean {
  return Boolean(
    settings.firebaseProjectId && settings.firebaseClientEmail && settings.firebasePrivateKey,
  );
}

/**
 * Verifies Firebase Authentication ID tokens from the webapp's Google / Apple sign-in.
 * Firebase only proves who the candidate is; sessions stay with the StudiPod API.
 * Checks the signature, audience (this project), issuer, expiry and that Firebase has not
 * revoked the token.
 */
@Injectable()
export class FirebaseAuthVerifier implements OnModuleDestroy {
  private readonly logger = new Logger(FirebaseAuthVerifier.name);
  private app: App | null = null;

  constructor(@Inject(pushConfig.KEY) private readonly settings: ConfigType<typeof pushConfig>) {}

  isConfigured(): boolean {
    return isFirebaseConfigured(this.settings);
  }

  async verify(idToken: string): Promise<FirebaseVerification> {
    let decoded: Awaited<ReturnType<ReturnType<typeof getAuth>['verifyIdToken']>>;
    try {
      decoded = await getAuth(this.firebaseApp()).verifyIdToken(idToken, true);
    } catch (error: unknown) {
      this.logger.warn(`Firebase ID token refused: ${describe(error)}`);
      return { ok: false, reason: 'INVALID_TOKEN' };
    }
    const providerId = decoded.firebase.sign_in_provider;
    const provider = PROVIDER_IDS[providerId];
    if (!provider) return { ok: false, reason: 'UNSUPPORTED_PROVIDER' };
    if (!decoded.email) return { ok: false, reason: 'NO_EMAIL' };
    const identities = decoded.firebase.identities as Record<string, unknown> | undefined;
    const ids = identities?.[providerId];
    const subject = Array.isArray(ids) && typeof ids[0] === 'string' ? ids[0] : decoded.uid;
    return {
      ok: true,
      identity: {
        provider,
        subject,
        email: decoded.email,
        emailVerified: decoded.email_verified === true,
        name: typeof decoded.name === 'string' && decoded.name.trim() ? decoded.name.trim() : null,
      },
    };
  }

  async onModuleDestroy(): Promise<void> {
    if (this.app) await deleteApp(this.app);
  }

  private firebaseApp(): App {
    if (!this.app) {
      this.app = initializeApp(
        {
          credential: cert({
            projectId: this.settings.firebaseProjectId,
            clientEmail: this.settings.firebaseClientEmail,
            privateKey: this.settings.firebasePrivateKey,
          }),
          projectId: this.settings.firebaseProjectId,
        },
        APP_NAME,
      );
    }
    return this.app;
  }
}

function describe(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String(error.code);
  }
  return error instanceof Error ? error.name : 'unknown error';
}
