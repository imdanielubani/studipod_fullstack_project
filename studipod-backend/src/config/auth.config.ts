import { registerAs } from '@nestjs/config';
import { readBool, readString } from './config.helpers';

// Environment-dependent authentication settings. The product rules themselves
// (code lifetime, lockout, password policy) are constants in
// src/modules/authentication/admin/admin-auth.constants.ts.
export const authConfig = registerAs('auth', () => ({
  /** Only addresses on this domain can be administrators. */
  adminEmailDomain: readString('ADMIN_EMAIL_DOMAIN', 'studipod.com').toLowerCase(),
  /** Checks new passwords against the Have I Been Pwned range API (k-anonymity). */
  breachedPasswordCheckEnabled: readBool('PASSWORD_BREACH_CHECK_ENABLED', true),
  /**
   * Google sign-in for candidates (Google Cloud OAuth client of type "Web application").
   * The client ID is public (the webapp uses the same one); the secret never leaves the API.
   */
  googleClientId: readString('GOOGLE_CLIENT_ID'),
  googleClientSecret: readString('GOOGLE_CLIENT_SECRET'),
  /**
   * Encrypts candidates' two-step (authenticator app) secrets at rest with AES-256-GCM:
   * 32 random bytes, base64 (`openssl rand -base64 32`). Checked at start-up. Changing it
   * makes every saved secret unreadable, so those candidates need an administrator reset.
   */
  twoStepEncryptionKey: readString('TWO_STEP_ENCRYPTION_KEY'),
}));
