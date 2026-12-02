import { Module } from '@nestjs/common';
import { FirebaseAuthVerifier } from './firebase-auth';

/** Firebase (Admin SDK): verifies Google / Apple sign-in tokens from the webapp. */
@Module({
  providers: [FirebaseAuthVerifier],
  exports: [FirebaseAuthVerifier],
})
export class FirebaseModule {}
