import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TrustedOriginGuard } from '../common/guards/trusted-origin.guard';
import { CandidateAuthController } from './candidate-auth/candidate-auth.controller';
import { CandidateSessionService } from './candidate-auth/candidate-session.service';

/**
 * The webapp gateway: every endpoint the candidate webapp (PWA) calls lives in
 * this folder, separate from the admin dashboard's routes under /admin.
 * See README.md.
 */
@Module({
  // Secrets are passed per call: candidate and admin tokens never share one.
  imports: [JwtModule.register({})],
  controllers: [CandidateAuthController],
  providers: [CandidateSessionService, TrustedOriginGuard],
  exports: [CandidateSessionService],
})
export class GatewayModule {}
