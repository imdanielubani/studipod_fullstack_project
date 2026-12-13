import { Module } from '@nestjs/common';
import { EmailModule } from '../../modules/email/email.module';
import { CandidateAuthEmails } from './candidate-auth.emails';
import { CandidateEmailVerificationService } from './candidate-email-verification.service';

/**
 * Email verification codes and the candidate auth emails, shared by the API (the auth
 * endpoints) and the worker (the verification reminders).
 */
@Module({
  imports: [EmailModule],
  providers: [CandidateAuthEmails, CandidateEmailVerificationService],
  exports: [CandidateAuthEmails, CandidateEmailVerificationService],
})
export class CandidateVerificationModule {}
