import { ApiProperty } from '@nestjs/swagger';
import { BookingSettingsDto } from '../../../bookings/booking-settings.dto';
import {
  CANCEL_REASONS,
  SESSION_KINDS,
  SESSION_PHASES,
  SESSION_STATUSES,
  TIMELINE_KINDS,
  VISIBILITIES,
} from '../../../bookings/bookings.constants';
import { FEEDBACK_TAGS } from '../../../feedback/feedback.constants';

// Swagger shapes of the admin Bookings responses.

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-17T19:00:00.000Z';

class AdminPersonDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Sarah Kelly' }) fullName!: string;
  @ApiProperty({ example: 's•••@g•••.com', description: 'Masked.' }) email!: string;
  @ApiProperty({ type: String, nullable: true }) avatarUrl!: string | null;
}
class AdminRefDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Daniel Ubani' }) fullName!: string;
}
class NamedDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Daniel Ubani' }) name!: string;
}
class ExamDoc {
  @ApiProperty({ example: 'gb-final-frca' }) id!: string;
  @ApiProperty({ example: 'Final FRCA' }) name!: string;
}
class AdminParticipantDoc extends AdminPersonDoc {
  @ApiProperty({ enum: ['organiser', 'invitee'] }) role!: string;
  @ApiProperty({ enum: ['pending', 'accepted', 'declined'] }) response!: string;
  @ApiProperty({ type: String, nullable: true }) noShowAt!: string | null;
  @ApiProperty({ type: AdminPersonDoc, nullable: true }) noShowMarkedBy!: AdminPersonDoc | null;
  @ApiProperty({ type: String, nullable: true }) noShowReversedAt!: string | null;
}
class AdminPendingTimeDoc {
  @ApiProperty({ example: AT }) startsAt!: string;
  @ApiProperty({ example: AT }) endsAt!: string;
  @ApiProperty({ type: AdminPersonDoc }) proposedBy!: AdminPersonDoc;
}
class AdminCancellationDoc {
  @ApiProperty({ type: AdminPersonDoc, nullable: true }) by!: AdminPersonDoc | null;
  @ApiProperty({ type: AdminRefDoc, nullable: true }) byAdmin!: AdminRefDoc | null;
  @ApiProperty({ enum: CANCEL_REASONS }) reason!: string;
  @ApiProperty({ example: true }) isLate!: boolean;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ example: false }) lateCleared!: boolean;
}

export class AdminSessionDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Pharmacology practice' }) title!: string;
  @ApiProperty({ example: 'Pharmacology' }) subject!: string;
  @ApiProperty({ type: ExamDoc }) exam!: ExamDoc;
  @ApiProperty({ enum: SESSION_KINDS }) kind!: string;
  @ApiProperty({ enum: VISIBILITIES }) visibility!: string;
  @ApiProperty({ enum: SESSION_STATUSES }) status!: string;
  @ApiProperty({ enum: SESSION_PHASES }) phase!: string;
  @ApiProperty({ example: AT }) startsAt!: string;
  @ApiProperty({ example: AT }) endsAt!: string;
  @ApiProperty({ example: 60 }) minutes!: number;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ type: String, nullable: true }) expiresAt!: string | null;
  @ApiProperty({ type: AdminPersonDoc }) organiser!: AdminPersonDoc;
  @ApiProperty({ type: [AdminParticipantDoc], description: 'Everyone, the organiser included.' })
  participants!: AdminParticipantDoc[];
  @ApiProperty({ type: AdminPendingTimeDoc, nullable: true })
  pendingTime!: AdminPendingTimeDoc | null;
  @ApiProperty({
    type: AdminCancellationDoc,
    nullable: true,
    description: 'The candidate’s message is never included.',
  })
  cancellation!: AdminCancellationDoc | null;
}

export class AdminSessionPageDoc {
  @ApiProperty({ type: [AdminSessionDoc] }) items!: AdminSessionDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 42 }) total!: number;
}

class ActorDoc {
  @ApiProperty({ enum: ['candidate', 'admin', 'system'] }) type!: string;
  @ApiProperty({ type: String, nullable: true }) id!: string | null;
  @ApiProperty({ type: String, nullable: true }) fullName!: string | null;
}
class AdminTimelineStepDoc {
  @ApiProperty({ enum: TIMELINE_KINDS }) kind!: string;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ type: ActorDoc }) actor!: ActorDoc;
  @ApiProperty({ type: String, nullable: true, description: 'Administrator notes only.' })
  note!: string | null;
}
class RescheduleDoc {
  @ApiProperty({ example: AT }) fromStartsAt!: string;
  @ApiProperty({ example: AT }) toStartsAt!: string;
  @ApiProperty({ type: AdminPersonDoc }) proposedBy!: AdminPersonDoc;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ enum: ['accepted', 'declined', 'pending'] }) outcome!: string;
}
class DisputeSessionDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Pharmacology practice' }) title!: string;
  @ApiProperty({ example: AT }) startsAt!: string;
}
export class AdminDisputeDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ type: DisputeSessionDoc }) session!: DisputeSessionDoc;
  @ApiProperty({ type: AdminPersonDoc, description: 'Who was marked as a no-show.' })
  candidate!: AdminPersonDoc;
  @ApiProperty({ type: AdminPersonDoc, nullable: true }) markedBy!: AdminPersonDoc | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'What the candidate wrote to StudiPod.',
  })
  message!: string | null;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ enum: ['open', 'upheld', 'reversed'] }) status!: string;
  @ApiProperty({ type: String, nullable: true }) resolvedAt!: string | null;
  @ApiProperty({ type: AdminRefDoc, nullable: true }) resolvedBy!: AdminRefDoc | null;
  @ApiProperty({ type: String, nullable: true, description: 'The administrator’s note.' })
  note!: string | null;
}
class AdminSessionFeedbackDoc {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' }) id!: string;
  @ApiProperty({ type: AdminPersonDoc, description: 'Who gave it.' }) author!: AdminPersonDoc;
  @ApiProperty({ example: 4, minimum: 1, maximum: 5 }) rating!: number;
  @ApiProperty({ enum: FEEDBACK_TAGS, isArray: true, example: ['wellPrepared'] }) tags!: string[];
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Plain text. Private to StudiPod: the other participants never see it.',
  })
  comment!: string | null;
  @ApiProperty({ type: Boolean, nullable: true, description: '“Would study with them again”.' })
  studyAgain!: boolean | null;
  @ApiProperty({ example: false, description: 'A problem was reported to Moderation with it.' })
  reported!: boolean;
  @ApiProperty({ example: '2026-12-16T20:20:00.000Z' }) createdAt!: string;
  @ApiProperty({ example: '2026-12-16T20:20:00.000Z' }) updatedAt!: string;
}

export class AdminSessionDetailDoc extends AdminSessionDoc {
  @ApiProperty({ type: [AdminTimelineStepDoc] }) timeline!: AdminTimelineStepDoc[];
  @ApiProperty({ type: [RescheduleDoc] }) reschedules!: RescheduleDoc[];
  @ApiProperty({ type: AdminDisputeDoc, nullable: true }) dispute!: AdminDisputeDoc | null;
  @ApiProperty({
    type: [AdminSessionFeedbackDoc],
    description: 'Each participant’s feedback, oldest first.',
  })
  feedback!: AdminSessionFeedbackDoc[];
}

export class DisputePageDoc {
  @ApiProperty({ type: [AdminDisputeDoc] }) items!: AdminDisputeDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 3 }) total!: number;
  @ApiProperty({ example: 3 }) openCount!: number;
}

class RestrictionDoc {
  @ApiProperty({ example: AT }) until!: string;
  @ApiProperty({ example: 'Three late cancellations this month.' }) note!: string;
  @ApiProperty({ type: AdminRefDoc, nullable: true }) by!: AdminRefDoc | null;
}
class ReliabilityRowDoc {
  @ApiProperty({ type: AdminPersonDoc }) candidate!: AdminPersonDoc;
  @ApiProperty({ example: 4 }) strikes!: number;
  @ApiProperty({ example: 3 }) lateCancellations!: number;
  @ApiProperty({ example: 1 }) noShows!: number;
  @ApiProperty({ type: String, nullable: true }) lastStrikeAt!: string | null;
  @ApiProperty({ type: RestrictionDoc, nullable: true }) restriction!: RestrictionDoc | null;
}
export class ReliabilityPageDoc {
  @ApiProperty({ type: [ReliabilityRowDoc] }) items!: ReliabilityRowDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 2 }) total!: number;
}

export class BookingSettingsViewDoc {
  @ApiProperty({ type: BookingSettingsDto, description: 'The rules in force.' })
  settings!: BookingSettingsDto;
  @ApiProperty({ type: BookingSettingsDto, description: 'The defaults, for “Reset to defaults”.' })
  defaults!: BookingSettingsDto;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) updatedAt!: string | null;
  @ApiProperty({ type: NamedDoc, nullable: true }) updatedBy!: NamedDoc | null;
}

class RangeDoc {
  @ApiProperty({ example: '2026-11-13T00:00:00.000Z' }) from!: string;
  @ApiProperty({ example: '2026-12-12T10:00:00.000Z' }) to!: string;
  @ApiProperty({ enum: ['hour', 'day'] }) bucket!: string;
}
class SummaryTotalsDoc {
  @ApiProperty({ example: 12 }) scheduledToday!: number;
  @ApiProperty({ example: 3 }) inProgress!: number;
  @ApiProperty({ example: 140 }) completed!: number;
  @ApiProperty({ example: 18 }) cancelled!: number;
  @ApiProperty({ example: 6, description: 'People marked as no-shows (not reversed).' })
  noShows!: number;
  @ApiProperty({ example: 7 }) lateCancellations!: number;
  @ApiProperty({
    example: 0.11,
    description: 'Cancelled ÷ (completed + cancelled + no-show sessions).',
  })
  cancelRate!: number;
  @ApiProperty({ example: 0.03 }) noShowRate!: number;
}
class SeriesPointDoc {
  @ApiProperty({ example: '2026-12-11T00:00:00.000Z', description: 'Start of the hour or day.' })
  at!: string;
  @ApiProperty({ example: 6 }) completed!: number;
  @ApiProperty({ example: 1 }) cancelled!: number;
  @ApiProperty({ example: 0 }) noShows!: number;
}
export class BookingsSummaryDoc {
  @ApiProperty({ type: RangeDoc }) range!: RangeDoc;
  @ApiProperty({ type: SummaryTotalsDoc }) totals!: SummaryTotalsDoc;
  @ApiProperty({ type: [SeriesPointDoc] }) series!: SeriesPointDoc[];
}

class UserTotalsDoc {
  @ApiProperty({ example: 12 }) completed!: number;
  @ApiProperty({ example: 2 }) cancelled!: number;
  @ApiProperty({ example: 1, description: 'All time, not reversed.' }) noShows!: number;
  @ApiProperty({ example: 1, description: 'All time, not cleared.' }) lateCancellations!: number;
  @ApiProperty({ example: 1, description: 'In the reliability window.' }) strikes!: number;
  @ApiProperty({ example: 720 }) minutesPractised!: number;
  @ApiProperty({
    example: 9,
    description: 'Feedback others gave on sessions they took part in.',
  })
  feedbackReceived!: number;
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 4.3,
    description: 'Average of that feedback, one decimal.',
  })
  averageRating!: number | null;
  @ApiProperty({ example: 11 }) feedbackGiven!: number;
}
export class UserSessionsDoc {
  @ApiProperty({ type: UserTotalsDoc }) totals!: UserTotalsDoc;
  @ApiProperty({ type: RestrictionDoc, nullable: true }) restriction!: RestrictionDoc | null;
  @ApiProperty({ type: [AdminSessionDoc], description: 'Latest 20.' }) recent!: AdminSessionDoc[];
}
