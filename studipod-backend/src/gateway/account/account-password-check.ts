import { Injectable } from '@nestjs/common';
import { PasswordHasher } from '../../modules/authentication/password/password-hasher.service';
import { normaliseEmail } from '../candidate-auth/candidate-accounts.service';
import { accountLocked, passwordIncorrect } from '../candidate-auth/candidate-auth.errors';
import { CandidateLoginLockout } from '../candidate-auth/candidate-login-lockout.service';

/**
 * Confirms the current password for a change in Settings. Wrong passwords count toward the
 * same 5-try pause as log in, so these forms can't be used to guess a password.
 */
@Injectable()
export class AccountPasswordCheck {
  constructor(
    private readonly hasher: PasswordHasher,
    private readonly lockout: CandidateLoginLockout,
  ) {}

  async confirm(
    rawEmail: string,
    passwordHash: string,
    password: string | undefined,
  ): Promise<void> {
    const email = normaliseEmail(rawEmail);
    const reservation = await this.lockout.reserveAttempt(email);
    if (!reservation.allowed) throw accountLocked(reservation.lockedUntil);
    if (password && (await this.hasher.verify(passwordHash, password))) {
      await this.lockout.clearFailures(email);
      return;
    }
    const outcome = await this.lockout.registerFailure(email, reservation.attempt);
    if (outcome.locked) throw accountLocked(outcome.lockedUntil);
    throw passwordIncorrect();
  }
}
