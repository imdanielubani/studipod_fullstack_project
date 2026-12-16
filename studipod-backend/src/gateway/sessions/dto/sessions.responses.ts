import { ApiProperty } from '@nestjs/swagger';
import { PublicBookingSettingsDto } from '../../../modules/bookings/booking-settings.dto';
import {
  CANCEL_REASONS,
  SESSION_KINDS,
  SESSION_PHASES,
  SESSION_STATUSES,
  TIMELINE_KINDS,
  VISIBILITIES,
} from '../../../modules/bookings/bookings.constants';
import { SessionFeedbackSummaryDoc } from '../../feedback/dto/feedback.responses';

// Swagger shapes of the webapp Sessions responses.

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-17T19:00:00.000Z';

class ExamDoc {
  @ApiProperty({ example: 'gb-final-frca' }) id!: string;
  @ApiProperty({ example: 'Final FRCA' }) name!: string;
}

class ParticipantDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Sarah Kelly' }) fullName!: string;
  @ApiProperty({ example: 'Sarah' }) firstName!: string;
  @ApiProperty({ example: 'SK' }) initials!: string;
  @ApiProperty({ type: String, nullable: true }) avatarUrl!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Medical doctor' }) profession!:
    string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Manchester' }) city!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Europe/London' }) timeZone!: string | null;
  @ApiProperty({ example: true, description: 'An active partner of the candidate.' })
  isConnected!: boolean;
  @ApiProperty({ enum: ['organiser', 'invitee'] }) role!: string;
  @ApiProperty({ enum: ['pending', 'accepted', 'declined'] }) response!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) noShowAt!: string | null;
}

class PendingTimeDoc {
  @ApiProperty({ example: '2026-12-18T19:00:00.000Z' }) startsAt!: string;
  @ApiProperty({ example: '2026-12-18T20:00:00.000Z' }) endsAt!: string;
  @ApiProperty({ enum: ['you', 'partner'] }) proposedBy!: string;
}

class CancellationDoc {
  @ApiProperty({ enum: ['you', 'partner', 'studipod'] }) by!: string;
  @ApiProperty({ enum: CANCEL_REASONS }) reason!: string;
  @ApiProperty({
    example: false,
    description: 'Within the late window: counts against reliability.',
  })
  isLate!: boolean;
  @ApiProperty({ example: AT }) at!: string;
}

class DisputeDoc {
  @ApiProperty({ enum: ['open', 'upheld', 'reversed'] }) status!: string;
}

class TimelineStepDoc {
  @ApiProperty({ enum: TIMELINE_KINDS }) kind!: string;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ enum: ['you', 'partner', 'studipod'], nullable: true }) actor!: string | null;
}

export class SessionDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Pharmacology practice' }) title!: string;
  @ApiProperty({ example: 'Pharmacology' }) subject!: string;
  @ApiProperty({ type: ExamDoc }) exam!: ExamDoc;
  @ApiProperty({ enum: SESSION_KINDS }) kind!: string;
  @ApiProperty({ enum: VISIBILITIES }) visibility!: string;
  @ApiProperty({ enum: SESSION_STATUSES }) status!: string;
  @ApiProperty({ enum: SESSION_PHASES, description: 'From the clock, for confirmed sessions.' })
  phase!: string;
  @ApiProperty({ example: AT }) startsAt!: string;
  @ApiProperty({ example: '2026-12-17T20:00:00.000Z' }) endsAt!: string;
  @ApiProperty({ example: 60 }) minutes!: number;
  @ApiProperty({ example: '2026-12-12T10:00:00.000Z' }) createdAt!: string;
  @ApiProperty({ example: ID }) organiserId!: string;
  @ApiProperty({ type: [ParticipantDoc], description: 'Everyone but the candidate.' })
  participants!: ParticipantDoc[];
  @ApiProperty({ enum: ['organiser', 'invitee'] }) myRole!: string;
  @ApiProperty({ enum: ['pending', 'accepted', 'declined'] }) myResponse!: string;
  @ApiProperty({ type: String, nullable: true, description: 'Proposed sessions only.' })
  expiresAt!: string | null;
  @ApiProperty({ type: PendingTimeDoc, nullable: true }) pendingTime!: PendingTimeDoc | null;
  @ApiProperty({ type: CancellationDoc, nullable: true }) cancellation!: CancellationDoc | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'What the person who cancelled wrote. Participants only.',
  })
  cancellationMessage!: string | null;
  @ApiProperty({ example: '2026-12-17T18:50:00.000Z' }) joinOpensAt!: string;
  @ApiProperty({ example: '2026-12-17T19:10:00.000Z' }) canMarkNoShowAt!: string;
  @ApiProperty({
    type: DisputeDoc,
    nullable: true,
    description: 'Only on a no-show marked against the candidate.',
  })
  dispute!: DisputeDoc | null;
  @ApiProperty({
    type: SessionFeedbackSummaryDoc,
    nullable: true,
    description:
      'The candidate’s own feedback on a finished session: open (show “Rate”, until closesAt), given (with their rating) or closed. Null when feedback doesn’t apply.',
  })
  feedback!: SessionFeedbackSummaryDoc | null;
  @ApiProperty({ type: [TimelineStepDoc] }) timeline!: TimelineStepDoc[];
}

class WeeklyDoc {
  @ApiProperty({ example: 2 }) used!: number;
  @ApiProperty({ example: 10 }) limit!: number;
  @ApiProperty({ example: '2026-12-19T10:00:00.000Z' }) resetsAt!: string;
}

export class SessionsListDoc {
  @ApiProperty({ type: [SessionDoc], description: 'Confirmed, the candidate accepted.' })
  upcoming!: SessionDoc[];
  @ApiProperty({ type: [SessionDoc], description: 'Waiting for the candidate’s answer.' })
  incoming!: SessionDoc[];
  @ApiProperty({
    type: [SessionDoc],
    description: 'Proposed by the candidate, waiting for others.',
  })
  sent!: SessionDoc[];
  @ApiProperty({ type: [SessionDoc], description: 'Finished, newest first, at most 100.' })
  history!: SessionDoc[];
  @ApiProperty({ type: PublicBookingSettingsDto }) settings!: PublicBookingSettingsDto;
  @ApiProperty({ type: WeeklyDoc }) weekly!: WeeklyDoc;
}

class SlotDoc {
  @ApiProperty({ example: AT }) startsAt!: string;
  @ApiProperty({ example: '2026-12-17T20:00:00.000Z' }) endsAt!: string;
}

export class FreeTimesDoc {
  @ApiProperty({ type: [SlotDoc] }) slots!: SlotDoc[];
}
