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

export class ReminderRulesDoc {
  @ApiProperty({ type: SessionRuleDoc }) session!: SessionRuleDoc;
  @ApiProperty({ type: InactivityRuleDoc }) inactivity!: InactivityRuleDoc;
  @ApiProperty({ type: BillingRuleDoc }) billing!: BillingRuleDoc;
}
