import { ApiProperty } from '@nestjs/swagger';
import { NOTIFICATION_KEYS } from '../../../modules/notifications/notification-catalogue';
import { GROUP_DIGESTS } from '../../../modules/notifications/notification-choices';
import { NOTIFICATION_GROUPS } from '../../../modules/notifications/notifications.constants';

// Swagger shapes of the webapp Notifications responses.

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-12T10:00:00.000Z';

class NotificationActorDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Daniel Ubani' }) name!: string;
  @ApiProperty({ example: 'DU' }) initials!: string;
  @ApiProperty({ type: String, nullable: true, example: null }) avatarUrl!: string | null;
}

export class NotificationDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ enum: NOTIFICATION_KEYS, example: 'message.received' }) type!: string;
  @ApiProperty({ example: 'Daniel Ubani sent you a message' }) title!: string;
  @ApiProperty({ example: 'Shall we go through receptor theory tonight?' }) body!: string;
  @ApiProperty({
    example: `/messages/${ID}`,
    description:
      'A webapp path: /messages/<conversationId>, /sessions?tab=requests, /sessions, /groups…, /partners?tab=requests, /partners?tab=partners, /notifications or /settings/account-standing.',
  })
  href!: string;
  @ApiProperty({ example: true }) isUnread!: boolean;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ type: NotificationActorDoc, nullable: true, description: 'Null for StudiPod.' })
  actor!: NotificationActorDoc | null;
}

export class NotificationPageDoc {
  @ApiProperty({ type: [NotificationDoc] }) items!: NotificationDoc[];
  @ApiProperty({ type: String, nullable: true, example: ID }) nextCursor!: string | null;
  @ApiProperty({ example: 3 }) unreadCount!: number;
}

export class NotificationsClearedDoc {
  @ApiProperty({ example: 12, description: 'How many notifications were deleted.' })
  deleted!: number;
  @ApiProperty({ example: 0, description: 'Unread notifications left (newer than `upTo`).' })
  unreadCount!: number;
}

export class UnreadCountDoc {
  @ApiProperty({ example: 3 }) count!: number;
}

class GroupPreferenceDoc {
  @ApiProperty({ enum: NOTIFICATION_GROUPS }) group!: string;
  @ApiProperty({ example: true }) email!: boolean;
  @ApiProperty({ example: true }) push!: boolean;
  @ApiProperty({ example: true, description: 'False for account and safety notices.' })
  canChange!: boolean;
}

class QuietHoursDoc {
  @ApiProperty({ example: '22:00' }) start!: string;
  @ApiProperty({ example: '07:00' }) end!: string;
}

class PushAvailabilityDoc {
  @ApiProperty({ example: false, description: 'False until the VAPID keys are set.' })
  isAvailable!: boolean;
  @ApiProperty({ type: String, nullable: true, example: null }) publicKey!: string | null;
}

export class PreferencesDoc {
  @ApiProperty({ type: [GroupPreferenceDoc] }) groups!: GroupPreferenceDoc[];
  @ApiProperty({ type: QuietHoursDoc, nullable: true }) quietHours!: QuietHoursDoc | null;
  @ApiProperty({ type: PushAvailabilityDoc }) push!: PushAvailabilityDoc;
  @ApiProperty({
    type: [Number],
    example: [1440, 60, 10],
    description:
      'Minutes before a booked session the candidate gets a reminder, largest first. Always some of `availableReminderTimes`; empty when they turned session reminders off.',
  })
  reminderTimes!: number[];
  @ApiProperty({
    type: [Number],
    example: [1440, 60, 10],
    description:
      'The lead times StudiPod’s reminder rules send now, largest first: the first reminder (2880, 1440, 720 or 360), the second (120, 60 or 30) when it is on, and 10 for “the room is open” when it is on.',
  })
  availableReminderTimes!: number[];
  @ApiProperty({
    enum: GROUP_DIGESTS,
    example: 'instant',
    description:
      'How study group update emails come: one by one, or one digest daily at 08:00 or weekly on Monday at 08:00 in the profile’s time zone. In-app and push are never held.',
  })
  groupDigest!: string;
}

export class PushSubscriptionCreatedDoc {
  @ApiProperty({ example: ID }) id!: string;
}

export class TestPushSentDoc {
  @ApiProperty({ example: 1, description: 'How many browsers the test notification was sent to.' })
  sent!: number;
}
