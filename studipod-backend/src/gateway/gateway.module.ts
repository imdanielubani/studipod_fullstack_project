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
import { CalendarModule } from '../modules/calendar/calendar.module';
import { MatchingModule } from '../modules/matching/matching.module';
import { ModerationModule } from '../modules/moderation/moderation.module';
import { NotificationsModule } from '../modules/notifications/notifications.module';
import { AdminBellModule } from '../modules/admin/bell/admin-bell.module';
import { ResourcesModule } from '../modules/resources/resources.module';
import { HelpModule } from '../modules/help/help.module';
import { HelpFeedbackController } from './help/help-feedback.controller';
import { ResourcesController } from './resources/resources.controller';
import { PaymentsModule } from '../modules/payments/payments.module';
import { BillingController, BillingPublicController } from './billing/billing.controller';
import { BillingService } from './billing/billing.service';
import { ResourcesService } from './resources/resources.service';
import { UsersModule } from '../modules/users/users.module';
import { AccountController } from './account/account.controller';
import { CalendarController } from './calendar/calendar.controller';
import { AccountDetailsService } from './account/account-details.service';
import { AccountPasswordCheck } from './account/account-password-check';
import { AccountPasswordService } from './account/account-password.service';
import { AccountPreferencesController } from './account/account-preferences.controller';
import { AccountPreferencesService } from './account/account-preferences.service';
import { AccountSecurityController } from './account/account-security.controller';
import { AccountSessionsService } from './account/account-sessions.service';
import { AccountSettingsEmails } from './account/account-settings.emails';
import { DataExportController } from './account/data-export.controller';
import { DataExportService } from './account/data-export.service';
import { EmailChangeLinkController } from './account/email-change-link.controller';
import { EmailChangeService } from './account/email-change.service';
import { SignInMethodsService } from './account/sign-in-methods.service';
import { AccountDeactivationController } from './account-deactivation/account-deactivation.controller';
import { AccountDeactivationService } from './account-deactivation/account-deactivation.service';
import { EmailModule } from '../modules/email/email.module';
import { CandidateAccountsService } from './candidate-auth/candidate-accounts.service';
import { CandidateAuthController } from './candidate-auth/candidate-auth.controller';
import { CandidateAuthGuard } from './candidate-auth/candidate-auth.guard';
import { CandidateLoginLockout } from './candidate-auth/candidate-login-lockout.service';
import { CandidatePasswordService } from './candidate-auth/candidate-password.service';
import { CandidateSessionService } from './candidate-auth/candidate-session.service';
import { CandidateSsoService } from './candidate-auth/candidate-sso.service';
import { CandidateVerificationModule } from './candidate-auth/candidate-verification.module';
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
import { FeedCollectionsController } from './feed/feed-collections.controller';
import { FeedCollectionsService } from './feed/feed-collections.service';
import { FeedCommentsService } from './feed/feed-comments.service';
import { FeedContextService } from './feed/feed-context.service';
import { FeedEngageService } from './feed/feed-engage.service';
import { FeedPeopleService } from './feed/feed-people.service';
import { FeedPostingService } from './feed/feed-posting.service';
import { FeedPresenterService } from './feed/feed-presenter.service';
import { FeedReadService } from './feed/feed-read.service';
import { FeedStoriesController } from './feed/feed-stories.controller';
import { FeedStoriesService } from './feed/feed-stories.service';
import { FeedUploadsService } from './feed/feed-uploads.service';
import { FeedController } from './feed/feed.controller';
import { PartnerConnectionsService } from './partners/partner-connections.service';
import { PartnerRequestsService } from './partners/partner-requests.service';
import { PartnersContextService } from './partners/partners-context.service';
import { PartnersDiscoverService } from './partners/partners-discover.service';
import { PartnersController } from './partners/partners.controller';
import { SearchChatsService } from './search/search-chats.service';
import { SearchPeopleService } from './search/search-people.service';
import { SearchPostsService } from './search/search-posts.service';
import { SearchController } from './search/search.controller';
import { SearchService } from './search/search.service';
import { SessionFeedbackController } from './feedback/session-feedback.controller';
import { SessionFeedbackService } from './feedback/session-feedback.service';
import { SessionActionsService } from './sessions/session-actions.service';
import { SessionsController } from './sessions/sessions.controller';
import { SessionRoomController } from './sessions/session-room.controller';
import { SessionRoomService } from './sessions/session-room.service';
import { SessionsService } from './sessions/sessions.service';
import { SupportScreenshotsService } from './support/support-screenshots.service';
import { SupportTicketsService } from './support/support-tickets.service';
import {
  PublicSupportContactController,
  SupportContactController,
} from './support/support-contact.controller';
import { SupportController } from './support/support.controller';
import { TwoStepSignInService } from './two-step/two-step-sign-in.service';
import { TwoStepController } from './two-step/two-step.controller';
import { TwoStepService } from './two-step/two-step.service';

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
    CandidateVerificationModule,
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
    CalendarModule,
    ResourcesModule,
    PaymentsModule,
    AdminBellModule,
    HelpModule,
  ],
  controllers: [
    HelpFeedbackController,
    ResourcesController,
    BillingPublicController,
    BillingController,
    CandidateAuthController,
    CalendarController,
    OnboardingController,
    CatalogueController,
    ExamsController,
    MyExamsController,
    SupportController,
    SupportContactController,
    PublicSupportContactController,
    AccountDeactivationController,
    AccountController,
    AccountPreferencesController,
    AccountSecurityController,
    TwoStepController,
    EmailChangeLinkController,
    DataExportController,
    PartnersController,
    FeedController,
    FeedCollectionsController,
    FeedStoriesController,
    SessionsController,
    SessionRoomController,
    SessionFeedbackController,
    MessagesController,
    GroupsController,
    HomeController,
    ModerationController,
    NotificationsController,
    SearchController,
  ],
  providers: [
    ResourcesService,
    BillingService,
    TwoStepService,
    TwoStepSignInService,
    CandidateSessionService,
    CandidateAccountsService,
    CandidatePasswordService,
    CandidateSsoService,
    OnboardingService,
    OnboardingMatchingService,
    OnboardingPhotoService,
    CandidateExamsService,
    SupportTicketsService,
    SupportScreenshotsService,
    AccountDeactivationService,
    AccountDetailsService,
    AccountPasswordCheck,
    AccountPasswordService,
    AccountPreferencesService,
    AccountSessionsService,
    AccountSettingsEmails,
    DataExportService,
    EmailChangeService,
    SignInMethodsService,
    PartnersContextService,
    PartnersDiscoverService,
    PartnerRequestsService,
    PartnerConnectionsService,
    FeedContextService,
    FeedPresenterService,
    FeedReadService,
    FeedPostingService,
    FeedUploadsService,
    FeedEngageService,
    FeedCommentsService,
    FeedPeopleService,
    FeedCollectionsService,
    FeedStoriesService,
    SessionsService,
    SessionActionsService,
    SessionRoomService,
    SessionFeedbackService,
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
    SearchService,
    SearchPeopleService,
    SearchChatsService,
    SearchPostsService,
    CandidateLoginLockout,
    CandidateAuthGuard,
    TrustedOriginGuard,
  ],
  exports: [CandidateSessionService, CandidateAuthGuard],
})
export class GatewayModule {}
