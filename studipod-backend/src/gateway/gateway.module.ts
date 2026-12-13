import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TrustedOriginGuard } from '../common/guards/trusted-origin.guard';
import { AuthenticationModule } from '../modules/authentication/authentication.module';
import { CloudflareR2Module } from '../integrations/cloudflare-r2/cloudflare-r2.module';
import { FirebaseModule } from '../integrations/firebase/firebase.module';
import { GoogleModule } from '../integrations/google/google.module';
import { AdminModule } from '../modules/admin/admin.module';
import { CatalogueModule } from '../modules/catalogue/catalogue.module';
import { BookingsModule } from '../modules/bookings/bookings.module';
import { MatchingModule } from '../modules/matching/matching.module';
import { ModerationModule } from '../modules/moderation/moderation.module';
import { NotificationsModule } from '../modules/notifications/notifications.module';
import { UsersModule } from '../modules/users/users.module';
import { AccountDeactivationController } from './account-deactivation/account-deactivation.controller';
import { AccountDeactivationService } from './account-deactivation/account-deactivation.service';
import { EmailModule } from '../modules/email/email.module';
import { CandidateAccountsService } from './candidate-auth/candidate-accounts.service';
import { CandidateAuthController } from './candidate-auth/candidate-auth.controller';
import { CandidateAuthEmails } from './candidate-auth/candidate-auth.emails';
import { CandidateAuthGuard } from './candidate-auth/candidate-auth.guard';
import { CandidateEmailVerificationService } from './candidate-auth/candidate-email-verification.service';
import { CandidateLoginLockout } from './candidate-auth/candidate-login-lockout.service';
import { CandidatePasswordService } from './candidate-auth/candidate-password.service';
import { CandidateSessionService } from './candidate-auth/candidate-session.service';
import { CandidateSsoService } from './candidate-auth/candidate-sso.service';
import { CandidateExamsService } from './exams/candidate-exams.service';
import { ExamsController } from './exams/exams.controller';
import { MyExamsController } from './exams/my-exams.controller';
import { MessagePresenceService } from '../modules/messaging/message-presence.service';
import { ChatPresence } from '../websocket/presence';
import { ConversationViewsService } from './messages/conversation-views.service';
import { MessageChangesService } from './messages/message-changes.service';
import { MessageFilesService } from './messages/message-files.service';
import { MessageSearchService } from './messages/message-search.service';
import { MessagesController } from './messages/messages.controller';
import { HomeController } from './home/home.controller';
import { HomeService } from './home/home.service';
import { GroupMembersService } from './groups/group-members.service';
import { GroupReportsService } from './groups/group-reports.service';
import { GroupsController } from './groups/groups.controller';
import { GroupsService } from './groups/groups.service';
import { MessagesService } from './messages/messages.service';
import { ModerationController } from './moderation/moderation.controller';
import { ModerationService } from './moderation/moderation.service';
import { NotificationsController } from './notifications/notifications.controller';
import { CatalogueController } from './onboarding/catalogue/catalogue.controller';
import { OnboardingMatchingService } from './onboarding/onboarding-matching.service';
import { OnboardingPhotoService } from './onboarding/onboarding-photo.service';
import { OnboardingController } from './onboarding/onboarding.controller';
import { OnboardingService } from './onboarding/onboarding.service';
import { PartnerConnectionsService } from './partners/partner-connections.service';
import { PartnerRequestsService } from './partners/partner-requests.service';
import { PartnersContextService } from './partners/partners-context.service';
import { PartnersDiscoverService } from './partners/partners-discover.service';
import { PartnersController } from './partners/partners.controller';
import { SessionActionsService } from './sessions/session-actions.service';
import { SessionsController } from './sessions/sessions.controller';
import { SessionsService } from './sessions/sessions.service';
import { SupportTicketsService } from './support/support-tickets.service';
import { SupportContactController } from './support/support-contact.controller';
import { SupportController } from './support/support.controller';

/**
 * The webapp gateway: every endpoint the candidate webapp (PWA) calls lives in
 * this folder, separate from the admin dashboard's routes under /admin.
 * See README.md.
 */
@Module({
  // Secrets are passed per call: candidate and admin tokens never share one.
  // AuthenticationModule provides the shared Argon2id PasswordHasher.
  imports: [
    JwtModule.register({}),
    AuthenticationModule,
    EmailModule,
    GoogleModule,
    FirebaseModule,
    CloudflareR2Module,
    CatalogueModule,
    AdminModule,
    UsersModule,
    MatchingModule,
    BookingsModule,
    ModerationModule,
    NotificationsModule,
  ],
  controllers: [
    CandidateAuthController,
    OnboardingController,
    CatalogueController,
    ExamsController,
    MyExamsController,
    SupportController,
    SupportContactController,
    AccountDeactivationController,
    PartnersController,
    SessionsController,
    MessagesController,
    GroupsController,
    HomeController,
    ModerationController,
    NotificationsController,
  ],
  providers: [
    CandidateSessionService,
    CandidateAccountsService,
    CandidateEmailVerificationService,
    CandidatePasswordService,
    CandidateSsoService,
    OnboardingService,
    OnboardingMatchingService,
    OnboardingPhotoService,
    CandidateExamsService,
    SupportTicketsService,
    AccountDeactivationService,
    PartnersContextService,
    PartnersDiscoverService,
    PartnerRequestsService,
    PartnerConnectionsService,
    SessionsService,
    SessionActionsService,
    MessagesService,
    MessageSearchService,
    GroupsService,
    GroupMembersService,
    GroupReportsService,
    HomeService,
    MessageChangesService,
    ConversationViewsService,
    MessageFilesService,
    MessagePresenceService,
    ChatPresence,
    ModerationService,
    CandidateLoginLockout,
    CandidateAuthEmails,
    CandidateAuthGuard,
    TrustedOriginGuard,
  ],
  exports: [CandidateSessionService, CandidateAuthGuard],
})
export class GatewayModule {}
