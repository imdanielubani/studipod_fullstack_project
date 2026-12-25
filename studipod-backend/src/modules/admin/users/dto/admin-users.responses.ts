import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PLANS, USER_ACTIONS, USER_LIST_STATUSES } from '../admin-users.constants';

// Swagger shapes of the admin users responses.

const PHOTO = {
  type: String,
  nullable: true,
  example: null,
  description: 'Public link to their profile photo; null when they have none.',
} as const;

class CountryDoc {
  @ApiProperty({ example: 'NG' }) code!: string;
  @ApiProperty({ example: 'Nigeria' }) name!: string;
}

const STATUS = {
  enum: USER_LIST_STATUSES,
  example: 'active',
  description:
    '`pending`: email not confirmed yet. `deactivation-requested`: waiting for an answer. `deactivated`: closed and waiting to be erased.',
};

export class AdminUserRowDoc {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'usr_2f81c0aa' }) reference!: string;
  @ApiProperty({ example: 'Chiamaka Eze' }) name!: string;
  @ApiProperty({ example: 'CE' }) initials!: string;
  @ApiProperty(PHOTO) photoUrl!: string | null;
  @ApiProperty({ example: 'c•••@g•••.com' }) maskedEmail!: string;
  @ApiProperty({ example: 'Nurse or midwife', nullable: true, type: String })
  profession!: string | null;
  @ApiProperty({ example: 'Bachelor’s degree', nullable: true, type: String })
  educationLevel!: string | null;
  @ApiProperty({ type: CountryDoc, nullable: true }) country!: CountryDoc | null;
  @ApiProperty({
    enum: PLANS,
    example: 'free',
    description: 'Free or Plus. Administrators set it until billing exists.',
  })
  plan!: string;
  @ApiProperty(STATUS) status!: string;
  @ApiProperty({ format: 'date-time', nullable: true, type: String }) lastActiveAt!: string | null;
  @ApiProperty({ example: false, description: 'Used the app in the last 20 minutes.' })
  isOnline!: boolean;
}

class UserCountsDoc {
  @ApiProperty({ example: 12480 }) all!: number;
  @ApiProperty({ example: 3 }) suspended!: number;
  @ApiProperty({ example: 2 }) blocked!: number;
  @ApiProperty({ example: 3 }) deactivation!: number;
}

class UserStatsDoc {
  @ApiProperty({ example: 9812 }) activeThisMonth!: number;
  @ApiProperty({ example: 142 }) pendingVerification!: number;
  @ApiProperty({ example: 3 }) suspended!: number;
}

export class AdminUserListDoc {
  @ApiProperty({ type: [AdminUserRowDoc] }) items!: AdminUserRowDoc[];
  @ApiProperty({ example: 12480, description: 'Matching the tab, search and filters.' })
  total!: number;
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 8 }) pageSize!: number;
  @ApiProperty({ type: UserCountsDoc, description: 'Tab counts (no search or filters).' })
  counts!: UserCountsDoc;
  @ApiProperty({ type: UserStatsDoc }) stats!: UserStatsDoc;
}

class OptionDoc {
  @ApiProperty({ example: 'NG' }) value!: string;
  @ApiProperty({ example: 'Nigeria' }) label!: string;
}

export class AdminUserFiltersDoc {
  @ApiProperty({ type: [OptionDoc] }) countries!: OptionDoc[];
  @ApiProperty({ type: [OptionDoc] }) exams!: OptionDoc[];
  @ApiProperty({ type: [OptionDoc] }) professions!: OptionDoc[];
  @ApiProperty({ type: [OptionDoc] }) educationLevels!: OptionDoc[];
  @ApiProperty({
    type: [OptionDoc],
    example: [{ value: 'scam-or-fraud', label: 'Scam or fraud' }],
    description: 'Reason categories for Block, in order.',
  })
  blockReasons!: OptionDoc[];
}

export class AdminDeactivationRequestDoc {
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty({ example: 'usr_5a2e91d0' }) reference!: string;
  @ApiProperty({ example: 'Sofia Rossi' }) name!: string;
  @ApiProperty({ example: 'Sofia' }) firstName!: string;
  @ApiProperty({ example: 'SR' }) initials!: string;
  @ApiProperty(PHOTO) photoUrl!: string | null;
  @ApiProperty({ example: 's•••@g•••.com' }) maskedEmail!: string;
  @ApiProperty({ example: 'I passed my exam' }) reason!: string;
  @ApiProperty({ example: null, nullable: true, type: String }) details!: string | null;
  @ApiProperty({ enum: PLANS, example: 'free' }) plan!: string;
  @ApiProperty({ format: 'date-time' }) requestedAt!: string;
  @ApiProperty({ format: 'date-time', description: 'Every request gets an answer within 30 days.' })
  answerBy!: string;
  @ApiProperty({ example: 11 }) daysLeft!: number;
  @ApiProperty({ example: true, description: '14 days or fewer left.' }) isUrgent!: boolean;
  @ApiProperty({ example: [], description: 'Open support tickets; they must be closed first.' })
  openTickets!: string[];
}

class AboutDoc {
  @ApiProperty({ type: CountryDoc, nullable: true }) country!: CountryDoc | null;
  @ApiProperty({ example: 'Africa/Lagos', nullable: true, type: String }) timezone!: string | null;
  @ApiProperty({ example: ['English', 'Igbo'] }) languages!: string[];
  @ApiProperty({ example: 'Nurse or midwife', nullable: true, type: String })
  profession!: string | null;
  @ApiProperty({ example: 'Bachelor’s degree', nullable: true, type: String })
  educationLevel!: string | null;
  @ApiProperty({ example: ['morning'], description: 'Times of day of their exam days.' })
  studyTimes!: string[];
  @ApiProperty({
    example: 'Lagos',
    nullable: true,
    type: String,
    description: 'Their state or region (Settings › Location); null when not given.',
  })
  region!: string | null;
  @ApiProperty({
    example: 'Nurse in Lagos. Happy to run mock questions.',
    nullable: true,
    type: String,
    description:
      '“About you” from Settings › Profile: plain text up to 300 characters, line breaks kept. Show it as text, never as HTML. Null when not written.',
  })
  aboutYou!: string | null;
  @ApiProperty({
    example: 60,
    nullable: true,
    type: Number,
    description: 'Usual session length in minutes (5 to 180); null when not given.',
  })
  sessionMinutes!: number | null;
  @ApiProperty({
    example: 'similar',
    nullable: true,
    enum: ['similar', 'any'],
    description:
      'Partner level: `similar` (a similar level to them) or `any` (anyone preparing for their exam); null when not given.',
  })
  partnerLevel!: 'similar' | 'any' | null;
}

class ShownContactDoc {
  @ApiProperty({ example: 'chiamaka.eze@gmail.com' }) email!: string;
  @ApiProperty({
    example: '+2348031234214',
    nullable: true,
    type: String,
    description: 'E.164; null when they haven’t added a mobile number.',
  })
  phone!: string | null;
  @ApiProperty({ format: 'date-time' }) until!: string;
}

class ContactDoc {
  @ApiProperty({ example: 'c•••@g•••.com' }) maskedEmail!: string;
  @ApiProperty({
    example: '+234 ••• 4214',
    nullable: true,
    type: String,
    description: 'The mobile number from Settings › Personal information, masked; null when none.',
  })
  maskedPhone!: string | null;
  @ApiProperty({
    type: ShownContactDoc,
    nullable: true,
    description: 'While this administrator may see the full details (10 minutes after confirming).',
  })
  shown!: ShownContactDoc | null;
}

class PendingEmailChangeDoc {
  @ApiProperty({ example: 'c•••@y•••.com' }) maskedEmail!: string;
  @ApiProperty({ format: 'date-time' }) requestedAt!: string;
  @ApiProperty({ format: 'date-time', description: 'The link stops working then.' })
  expiresAt!: string;
}

class LinkedAccountDoc {
  @ApiProperty({ enum: ['google', 'apple'], example: 'google' }) provider!: string;
  @ApiProperty({ example: 'c•••@g•••.com' }) maskedEmail!: string;
  @ApiProperty({ format: 'date-time' }) linkedAt!: string;
  @ApiProperty({ format: 'date-time' }) lastUsedAt!: string;
}

class DataExportRequestDoc {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['preparing', 'ready', 'failed', 'expired'], example: 'ready' })
  status!: string;
  @ApiProperty({ format: 'date-time' }) requestedAt!: string;
  @ApiProperty({ format: 'date-time', nullable: true, type: String }) readyAt!: string | null;
  @ApiProperty({
    format: 'date-time',
    nullable: true,
    type: String,
    description: 'When the file and its emailed link stop working.',
  })
  expiresAt!: string | null;
}

class TwoStepDoc {
  @ApiProperty({ example: true, description: 'Logging in also needs an authenticator code.' })
  enabled!: boolean;
  @ApiProperty({ format: 'date-time', nullable: true, type: String })
  enabledAt!: string | null;
  @ApiProperty({ example: 9, description: 'Unused recovery codes (0 while off).' })
  recoveryCodesLeft!: number;
}

class AccountDoc {
  @ApiProperty({ format: 'date-time', nullable: true, type: String })
  emailConfirmedAt!: string | null;
  @ApiProperty({ example: ['password'], enum: ['password', 'google', 'apple'], isArray: true })
  signIn!: string[];
  @ApiProperty({ example: 1, description: 'Devices still signed in.' }) openSessions!: number;
  @ApiProperty({
    type: PendingEmailChangeDoc,
    nullable: true,
    description: 'A new email waiting for its link (masked); null when none.',
  })
  pendingEmailChange!: PendingEmailChangeDoc | null;
  @ApiProperty({ type: [LinkedAccountDoc], description: 'Google and Apple accounts connected.' })
  linkedAccounts!: LinkedAccountDoc[];
  @ApiProperty({
    type: [DataExportRequestDoc],
    description:
      'Download your data requests, newest first (up to 10). Never the file or its link.',
  })
  dataExports!: DataExportRequestDoc[];
  @ApiProperty({
    type: TwoStepDoc,
    description:
      'Two-step verification (an authenticator app). Never the secret or the codes. `reset-two-step` turns it off.',
  })
  twoStep!: TwoStepDoc;
}

class RestrictionDoc {
  @ApiProperty({ enum: ['suspended', 'blocked'] }) kind!: string;
  @ApiProperty({ format: 'date-time', nullable: true, type: String }) at!: string | null;
  @ApiProperty({ example: 'Scam or fraud', nullable: true, type: String }) reason!: string | null;
  @ApiProperty({
    example: 'Asked other candidates for money (RPT-2057).',
    nullable: true,
    type: String,
  })
  details!: string | null;
  @ApiProperty({ example: 'Daniel Ubani', nullable: true, type: String }) by!: string | null;
}

class ExamDoc {
  @ApiProperty({ example: 'ielts-academic' }) examId!: string;
  @ApiProperty({ example: 'IELTS Academic' }) name!: string;
  @ApiProperty({ example: 'British Council', nullable: true, type: String })
  organisation!: string | null;
  @ApiProperty({ example: '2027-01', nullable: true, type: String }) month!: string | null;
  @ApiProperty({ example: ['Writing', 'Speaking'] }) subjects!: string[];
  @ApiProperty({ example: ['2027-01-16', '2027-01-17'] }) days!: string[];
  @ApiProperty({ example: true }) isCurrent!: boolean;
}

class ActivityDoc {
  @ApiProperty({ example: 'session-0193…' }) id!: string;
  @ApiProperty({
    enum: [
      'account-made',
      'email-confirmed',
      'profile-finished',
      'signed-in',
      'ticket-sent',
      'deactivation-requested',
      'deactivation-cancelled',
      'security',
      'admin-action',
    ],
  })
  kind!: string;
  @ApiProperty({ format: 'date-time' }) at!: string;
  @ApiProperty({ example: 'Signed in' }) title!: string;
  @ApiProperty({ example: 'Chrome on Windows · Lagos, NG', nullable: true, type: String })
  detail!: string | null;
}

class TicketDoc {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'TCK-8851' }) reference!: string;
  @ApiProperty({ example: 'Video won’t load in my session' }) subject!: string;
  @ApiProperty({ example: 'video' }) topic!: string;
  @ApiProperty({ example: 'open' }) status!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class AdminUserProfileDoc {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'usr_2f81c0aa' }) reference!: string;
  @ApiProperty({ example: 'Chiamaka' }) firstName!: string;
  @ApiProperty({ example: 'Chiamaka Eze' }) name!: string;
  @ApiProperty({ example: 'CE' }) initials!: string;
  @ApiProperty(PHOTO) photoUrl!: string | null;
  @ApiProperty(STATUS) status!: string;
  @ApiProperty({ format: 'date-time' }) joinedAt!: string;
  @ApiProperty({ format: 'date-time', nullable: true, type: String }) lastActiveAt!: string | null;
  @ApiProperty({ example: true }) isOnline!: boolean;
  @ApiProperty({ enum: PLANS, example: 'free' }) plan!: string;
  @ApiProperty({ type: AboutDoc }) about!: AboutDoc;
  @ApiProperty({ type: ContactDoc }) contact!: ContactDoc;
  @ApiProperty({ type: AccountDoc }) account!: AccountDoc;
  @ApiProperty({ type: RestrictionDoc, nullable: true }) restriction!: RestrictionDoc | null;
  @ApiProperty({ type: [ExamDoc] }) exams!: ExamDoc[];
  @ApiProperty({
    type: [ActivityDoc],
    description: 'Newest first. Never what was said or written.',
  })
  activity!: ActivityDoc[];
  @ApiProperty({ type: [TicketDoc] }) support!: TicketDoc[];
}

export class AdminUserPlanDoc {
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty({ enum: PLANS, example: 'plus' }) plan!: string;
  @ApiProperty({
    format: 'date-time',
    nullable: true,
    type: String,
    description: 'When an administrator last changed it; null if never.',
  })
  planUpdatedAt!: string | null;
}

export class AdminUserChallengeDoc {
  @ApiProperty({ format: 'uuid' }) challengeId!: string;
  @ApiProperty({ example: 'd••••@studipod.com', description: 'Your own email, masked.' })
  maskedEmail!: string;
  @ApiProperty({ format: 'date-time' }) codeExpiresAt!: string;
  @ApiProperty({ format: 'date-time' }) resendAvailableAt!: string;
}

export class AdminUserCodeResentDoc {
  @ApiProperty({ format: 'date-time' }) codeExpiresAt!: string;
  @ApiProperty({ format: 'date-time' }) resendAvailableAt!: string;
}

export class AdminUserActionResultDoc {
  @ApiProperty({ enum: USER_ACTIONS }) action!: string;
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiPropertyOptional({ type: ShownContactDoc, description: 'Show contact only.' })
  contact?: ShownContactDoc;
  @ApiPropertyOptional({ format: 'date-time', description: 'Approve deactivation only.' })
  eraseAt?: string;
  @ApiPropertyOptional({
    example: 3,
    description: 'Sign out everywhere only: how many devices were signed out.',
  })
  sessionsEnded?: number;
}
