import { ApiProperty } from '@nestjs/swagger';
import {
  DELIVERY_REASONS,
  DELIVERY_STATUSES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_GROUPS,
} from '../../../notifications/notifications.constants';
import { FIRST_BEFORE_OPTIONS, SECOND_BEFORE_OPTIONS } from '../../../notifications/reminder-rules';

// Swagger shapes of the admin Notifications responses.

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-12T10:00:00.000Z';

class ChangedByDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Daniel Ubani' }) name!: string;
}

export class TemplateSummaryDoc {
  @ApiProperty({ example: 'session.accepted' }) key!: string;
  @ApiProperty({ enum: NOTIFICATION_CHANNELS }) channel!: string;
  @ApiProperty({ example: 'Session accepted' }) name!: string;
  @ApiProperty({ example: 'When a partner accepts a session request.' }) sentWhen!: string;
  @ApiProperty({ enum: NOTIFICATION_GROUPS }) group!: string;
  @ApiProperty({ example: 42 }) sentLast7Days!: number;
  @ApiProperty({ type: String, nullable: true, example: AT }) updatedAt!: string | null;
  @ApiProperty({ type: ChangedByDoc, nullable: true }) updatedBy!: ChangedByDoc | null;
  @ApiProperty({ example: true }) isEnabled!: boolean;
  @ApiProperty({
    example: false,
    description: 'Safety notices and account emails (codes, links) can’t be turned off.',
  })
  isAlwaysOn!: boolean;
}

export class TemplatePageDoc {
  @ApiProperty({ type: [TemplateSummaryDoc] }) items!: TemplateSummaryDoc[];
  @ApiProperty({ example: 14 }) total!: number;
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({
    example: false,
    description:
      'False while the API has no VAPID keys (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT): every push is skipped as not-set-up. The keys themselves are never returned.',
  })
  pushAvailable!: boolean;
}

class TemplateFieldDoc {
  @ApiProperty({ example: 'partnerName' }) key!: string;
  @ApiProperty({ example: 'Partner name' }) label!: string;
  @ApiProperty({ example: 'Daniel Ubani' }) example!: string;
}

class LimitsDoc {
  @ApiProperty({ example: 50 }) title!: number;
  @ApiProperty({ example: 120 }) body!: number;
}

export class TemplateDetailDoc extends TemplateSummaryDoc {
  @ApiProperty({ example: '{{partnerName}} accepted your session' }) title!: string;
  @ApiProperty({ example: '{{sessionTitle}} is booked for {{sessionTime}}.' }) body!: string;
  @ApiProperty({ type: [TemplateFieldDoc] }) fields!: TemplateFieldDoc[];
  @ApiProperty({ type: LimitsDoc }) limits!: LimitsDoc;
}

export class TestSentDoc {
  @ApiProperty({ example: 'd••••@studipod.com' }) sentTo!: string;
}

class DeliveryUserDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'usr_1a2c3d4e' }) shortId!: string;
  @ApiProperty({ example: 'Chiamaka Eze' }) name!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'Public link to their profile photo; null when they have none.',
  })
  photoUrl!: string | null;
}

export class DeliveryDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'msg_2c3d4e' }) shortId!: string;
  @ApiProperty({ example: 'session.moved' }) key!: string;
  @ApiProperty({ example: 'Session moved' }) name!: string;
  @ApiProperty({ enum: NOTIFICATION_CHANNELS }) channel!: string;
  @ApiProperty({ type: DeliveryUserDoc, nullable: true }) user!: DeliveryUserDoc | null;
  @ApiProperty({ enum: DELIVERY_STATUSES }) status!: string;
  @ApiProperty({ enum: DELIVERY_REASONS, nullable: true }) reason!: string | null;
  @ApiProperty({ example: 1 }) attempts!: number;
  @ApiProperty({ type: String, nullable: true, example: AT }) lastTriedAt!: string | null;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string' },
    example: { sessionId: ID },
    description: 'The ids it was sent about. Never the content.',
  })
  ref!: Record<string, string>;
  @ApiProperty({
    example: false,
    description: 'Failed email or push notifications whose content can be rebuilt.',
  })
  canSendAgain!: boolean;
}

export class DeliveryDetailDoc extends DeliveryDoc {
  @ApiProperty({ example: 'Session SES-3d4e moved' }) why!: string;
}

class DeliveryCountsDoc {
  @ApiProperty({ example: 120 }) today!: number;
  @ApiProperty({ example: 2 }) failedToday!: number;
}

export class DeliveryPageDoc {
  @ApiProperty({ type: [DeliveryDoc] }) items!: DeliveryDoc[];
  @ApiProperty({ example: 120 }) total!: number;
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ type: DeliveryCountsDoc }) counts!: DeliveryCountsDoc;
}

class SessionRuleDoc {
  @ApiProperty({ enum: FIRST_BEFORE_OPTIONS, example: '24h' }) firstBefore!: string;
  @ApiProperty({ enum: SECOND_BEFORE_OPTIONS, nullable: true, example: '1h' })
  secondBefore!: string | null;
  @ApiProperty({ example: true }) roomOpen!: boolean;
  @ApiProperty({ example: true }) missedSession!: boolean;
  @ApiProperty({ example: true }) ignoreQuietHours!: boolean;
  @ApiProperty({
    example: true,
    description: '“Rate your session”, 15 minutes after a completed session.',
  })
  rateSession!: boolean;
  @ApiProperty({ type: String, nullable: true, example: AT }) updatedAt!: string | null;
  @ApiProperty({ type: ChangedByDoc, nullable: true }) updatedBy!: ChangedByDoc | null;
}

class InactivityRuleDoc {
  @ApiProperty({ example: false }) comeBack!: boolean;
  @ApiProperty({ example: 14 }) comeBackAfterDays!: number;
  @ApiProperty({ example: false }) examDays!: boolean;
  @ApiProperty({ type: String, nullable: true, example: null }) updatedAt!: string | null;
  @ApiProperty({ type: ChangedByDoc, nullable: true }) updatedBy!: ChangedByDoc | null;
}

class BillingRuleDoc {
  @ApiProperty({ example: true }) renewalReminder!: boolean;
  @ApiProperty({ example: 3 }) renewalBeforeDays!: number;
  @ApiProperty({ example: true }) paymentFailed!: boolean;
  @ApiProperty({ example: false, description: 'Always false: billing isn’t live.' })
  isLive!: boolean;
  @ApiProperty({ type: String, nullable: true, example: null }) updatedAt!: string | null;
  @ApiProperty({ type: ChangedByDoc, nullable: true }) updatedBy!: ChangedByDoc | null;
}

class SetupRuleDoc {
  @ApiProperty({ example: true, description: 'Finish setting up reminders after sign-up.' })
  finishSetup!: boolean;
  @ApiProperty({
    example: 24,
    minimum: 12,
    maximum: 72,
    description: 'First one, hours after sign-up.',
  })
  finishSetupFirstHours!: number;
  @ApiProperty({
    example: 3,
    minimum: 2,
    maximum: 14,
    description: 'Second (last) one, days after sign-up.',
  })
  finishSetupSecondDays!: number;
  @ApiProperty({
    example: true,
    description: '30 and 7 days before an exam month, and the day before.',
  })
  examCountdown!: boolean;
  @ApiProperty({
    example: true,
    description: 'Add your study days, after finishing set-up without any.',
  })
  availabilityNudge!: boolean;
  @ApiProperty({ example: 2, minimum: 1, maximum: 14 }) availabilityFirstDays!: number;
  @ApiProperty({ example: 7, minimum: 2, maximum: 30 }) availabilitySecondDays!: number;
  @ApiProperty({
    example: 9,
    minimum: 7,
    maximum: 12,
    description: 'Day-based notices go from this local hour to 21:00.',
  })
  sendAtHour!: number;
  @ApiProperty({ type: String, nullable: true, example: null }) updatedAt!: string | null;
  @ApiProperty({ type: ChangedByDoc, nullable: true }) updatedBy!: ChangedByDoc | null;
}

class DigestsRuleDoc {
  @ApiProperty({ example: true, description: 'New people on your exam, at most weekly.' })
  newPeople!: boolean;
  @ApiProperty({ example: false, description: 'Also by email (off by default).' })
  newPeopleEmail!: boolean;
  @ApiProperty({ example: true, description: 'New exams in the Exam directory, daily.' })
  newExams!: boolean;
  @ApiProperty({ example: false, description: 'Also by push (off by default).' })
  newExamsPush!: boolean;
  @ApiProperty({ example: true, description: 'Weekly summary, Monday morning local time.' })
  weeklySummary!: boolean;
  @ApiProperty({ example: false, description: 'Also by push (off by default).' })
  weeklySummaryPush!: boolean;
  @ApiProperty({ type: String, nullable: true, example: null }) updatedAt!: string | null;
  @ApiProperty({ type: ChangedByDoc, nullable: true }) updatedBy!: ChangedByDoc | null;
}

export class ReminderRulesDoc {
  @ApiProperty({ type: SessionRuleDoc }) session!: SessionRuleDoc;
  @ApiProperty({ type: InactivityRuleDoc }) inactivity!: InactivityRuleDoc;
  @ApiProperty({ type: BillingRuleDoc }) billing!: BillingRuleDoc;
  @ApiProperty({ type: SetupRuleDoc }) setup!: SetupRuleDoc;
  @ApiProperty({ type: DigestsRuleDoc }) digests!: DigestsRuleDoc;
}

class ChannelCountsDoc {
  @ApiProperty({ example: 812 }) delivered!: number;
  @ApiProperty({ example: 40, description: 'Turned off by the person, quiet hours, no device…' })
  skipped!: number;
  @ApiProperty({ example: 2 }) failed!: number;
}

class AnnouncementCountsDoc {
  @ApiProperty({ example: 1204, description: 'In-app notices created.' }) inApp!: number;
  @ApiProperty({ type: ChannelCountsDoc, description: 'From the delivery log (30 days).' })
  push!: ChannelCountsDoc;
  @ApiProperty({ type: ChannelCountsDoc, description: 'From the delivery log (30 days).' })
  email!: ChannelCountsDoc;
}

class AudienceOptionDoc {
  @ApiProperty({ example: 'GB' }) value!: string;
  @ApiProperty({ example: 'United Kingdom' }) label!: string;
}

class AnnouncementAudienceDoc {
  @ApiProperty({
    type: [AudienceOptionDoc],
    description: 'Home countries; empty for any. A label is the code when it left the catalogue.',
  })
  countries!: AudienceOptionDoc[];
  @ApiProperty({
    type: [AudienceOptionDoc],
    description: 'Exams (value is the exam id); empty for any.',
    example: [{ value: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e', label: 'Final FRCA' }],
  })
  exams!: AudienceOptionDoc[];
  @ApiProperty({ example: false, description: 'Only candidates with a verified email.' })
  verifiedOnly!: boolean;
}

export class AudienceOptionsDoc {
  @ApiProperty({ type: [AudienceOptionDoc], description: 'Countries in the catalogue, by name.' })
  countries!: AudienceOptionDoc[];
  @ApiProperty({
    type: [AudienceOptionDoc],
    description: 'Live exams in the catalogue (value is the exam id).',
    example: [{ value: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e', label: 'Final FRCA' }],
  })
  exams!: AudienceOptionDoc[];
}

export class AudienceCountDoc {
  @ApiProperty({
    example: 312,
    description: 'Active candidates in this audience now (people who join later count too).',
  })
  count!: number;
}

export class AnnouncementDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'New: study groups' }) title!: string;
  @ApiProperty({ example: 'Create a study group for your exam and invite your partners.' })
  body!: string;
  @ApiProperty({ example: true }) push!: boolean;
  @ApiProperty({ example: false }) email!: boolean;
  @ApiProperty({ enum: ['scheduled', 'queued', 'sending', 'sent', 'failed', 'cancelled'] })
  status!: string;
  @ApiProperty({ type: AnnouncementAudienceDoc }) audience!: AnnouncementAudienceDoc;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'The chosen sending time (UTC) of a scheduled one; null when sent straight away.',
  })
  scheduledAt!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: AT,
    description: 'When sending started; null while scheduled.',
  })
  startedAt!: string | null;
  @ApiProperty({ type: String, nullable: true, example: null }) cancelledAt!: string | null;
  @ApiProperty({ type: ChangedByDoc, nullable: true, description: 'Who cancelled it.' })
  cancelledBy!: ChangedByDoc | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: AT,
    description: 'When the last batch went.',
  })
  sentAt!: string | null;
  @ApiProperty({ type: ChangedByDoc, nullable: true }) createdBy!: ChangedByDoc | null;
  @ApiProperty({ type: AnnouncementCountsDoc }) counts!: AnnouncementCountsDoc;
}

export class AnnouncementPageDoc {
  @ApiProperty({ type: [AnnouncementDoc] }) items!: AnnouncementDoc[];
  @ApiProperty({ example: 3 }) total!: number;
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({
    example: 1204,
    description: 'Every active candidate: who an announcement to everyone would reach now.',
  })
  audience!: number;
  @ApiProperty({ example: false, description: 'False while push isn’t set up on the API.' })
  pushAvailable!: boolean;
  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description:
      'When an announcement may be sent now (two can’t start within 10 minutes of each other, scheduled ones included); null for now.',
  })
  nextAllowedAt!: string | null;
}

export class AnnouncementChallengeDoc {
  @ApiProperty({ example: ID, description: 'Send it back with the code.' }) challengeId!: string;
  @ApiProperty({ example: 'd••••@studipod.com' }) maskedEmail!: string;
  @ApiProperty({ example: AT }) codeExpiresAt!: string;
  @ApiProperty({ example: AT }) resendAvailableAt!: string;
}
