import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TrustedOriginGuard } from '../../common/guards/trusted-origin.guard';
import { CloudflareR2Module } from '../../integrations/cloudflare-r2/cloudflare-r2.module';
import { AdminModule } from '../admin/admin.module';
import { EmailModule } from '../email/email.module';
import { AdminAccountSessionsService } from './admin/account/admin-account-sessions.service';
import { AdminAccountController } from './admin/account/admin-account.controller';
import { AdminPasswordChangeService } from './admin/account/admin-password-change.service';
import { AdminPhotoService } from './admin/account/admin-photo.service';
import { AdminProfileService } from './admin/account/admin-profile.service';
import { AdminSignInActivityService } from './admin/account/admin-sign-in-activity.service';
import { AdminAccessRequestService } from './admin/admin-access-request.service';
import { AdminAuthController } from './admin/admin-auth.controller';
import { AdminAuthEmails } from './admin/admin-auth.emails';
import { AdminPasswordService } from './admin/admin-password.service';
import { AdminSessionService } from './admin/admin-session.service';
import { AdminSignInService } from './admin/admin-sign-in.service';
import { AdminAuthGuard, PermissionsGuard } from './admin/guards/admin-auth.guard';
import { SignInLockoutService } from './admin/sign-in-lockout.service';
import { AuthSecretsCheck } from './auth-secrets.check';
import { BreachedPasswordChecker } from './password/breached-password.checker';
import { PasswordHasher } from './password/password-hasher.service';
import { PasswordPolicy } from './password/password-policy.service';
import { TwoStepStore } from './two-step/two-step.store';

/**
 * Authentication. Currently the administrator realm only (sign-in, sessions,
 * passwords and the administrator's own account pages); candidate
 * authentication joins this module when the webapp needs it.
 */
@Module({
  // Secrets are passed per call: admin and candidate tokens never share one.
  imports: [JwtModule.register({}), AdminModule, EmailModule, CloudflareR2Module],
  controllers: [AdminAuthController, AdminAccountController],
  providers: [
    AuthSecretsCheck,
    AdminAuthEmails,
    PasswordHasher,
    PasswordPolicy,
    BreachedPasswordChecker,
    SignInLockoutService,
    AdminSessionService,
    AdminSignInService,
    AdminPasswordService,
    AdminAccessRequestService,
    AdminProfileService,
    AdminAccountSessionsService,
    AdminSignInActivityService,
    AdminPasswordChangeService,
    AdminPhotoService,
    AdminAuthGuard,
    PermissionsGuard,
    TrustedOriginGuard,
    TwoStepStore,
  ],
  exports: [
    AdminSessionService,
    AdminPasswordService,
    AdminAuthGuard,
    PermissionsGuard,
    PasswordHasher,
    SignInLockoutService,
    TwoStepStore,
  ],
})
export class AuthenticationModule {}
