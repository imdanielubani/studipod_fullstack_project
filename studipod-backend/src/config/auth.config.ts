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
}));
