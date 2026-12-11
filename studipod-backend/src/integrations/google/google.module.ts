import { Module } from '@nestjs/common';
import { GoogleSignInVerifier } from './google-sign-in';

/** Google sign-in for candidates: exchanges the webapp's code and verifies Google's ID token. */
@Module({
  providers: [GoogleSignInVerifier],
  exports: [GoogleSignInVerifier],
})
export class GoogleModule {}
