import { ApiProperty } from '@nestjs/swagger';
import {
  FEEDBACK_REPORT_REASONS,
  FEEDBACK_RULES as RULES,
  FEEDBACK_STATUSES,
  FEEDBACK_TAGS,
} from '../../../modules/feedback/feedback.constants';

// Swagger shapes of the webapp session feedback responses.

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';

class FeedbackSessionDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Pharmacology practice' }) title!: string;
  @ApiProperty({ example: 'Pharmacology' }) subject!: string;
  @ApiProperty({ example: '2026-12-16T19:00:00.000Z' }) startsAt!: string;
  @ApiProperty({ example: '2026-12-16T20:00:00.000Z' }) endsAt!: string;
  @ApiProperty({ example: 60 }) minutes!: number;
}

class FeedbackPartnerDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Sarah Okafor' }) fullName!: string;
  @ApiProperty({ example: 'Sarah' }) firstName!: string;
  @ApiProperty({ example: 'SO' }) initials!: string;
  @ApiProperty({ type: String, nullable: true }) avatarUrl!: string | null;
}

class GivenFeedbackDoc {
  @ApiProperty({ example: 4, minimum: 1, maximum: 5 }) rating!: number;
  @ApiProperty({ enum: FEEDBACK_TAGS, isArray: true, example: ['wellPrepared'] }) tags!: string[];
  @ApiProperty({ type: String, nullable: true, description: 'Private to StudiPod.' })
  comment!: string | null;
  @ApiProperty({ type: Boolean, nullable: true }) studyAgain!: boolean | null;
  @ApiProperty({ example: false, description: 'A problem was reported with this feedback.' })
  reported!: boolean;
  @ApiProperty({ example: '2026-12-16T20:20:00.000Z' }) createdAt!: string;
  @ApiProperty({ example: '2026-12-16T20:20:00.000Z' }) updatedAt!: string;
}

class FeedbackOptionsDoc {
  @ApiProperty({ enum: FEEDBACK_TAGS, isArray: true }) tags!: string[];
  @ApiProperty({ example: RULES.ratingMax }) ratingMax!: number;
  @ApiProperty({ example: RULES.maxTags }) maxTags!: number;
  @ApiProperty({ example: RULES.commentMax }) commentMax!: number;
  @ApiProperty({ enum: FEEDBACK_REPORT_REASONS, isArray: true }) reportReasons!: string[];
  @ApiProperty({ example: RULES.reportDetailsMax }) reportDetailsMax!: number;
}

export class FeedbackStateDoc {
  @ApiProperty({ example: ID }) sessionId!: string;
  @ApiProperty({
    enum: FEEDBACK_STATUSES,
    description:
      'open: can give it now. given: already given. closed: the 7 days after the end passed. unavailable: not finished, the candidate did not take part, or nobody else did.',
  })
  status!: string;
  @ApiProperty({ example: true }) canGive!: boolean;
  @ApiProperty({ example: false, description: 'Given, and within 24 hours of giving it.' })
  canEdit!: boolean;
  @ApiProperty({ type: String, nullable: true, example: '2026-12-23T20:00:00.000Z' })
  closesAt!: string | null;
  @ApiProperty({ type: String, nullable: true, example: null }) editableUntil!: string | null;
  @ApiProperty({ type: FeedbackSessionDoc }) session!: FeedbackSessionDoc;
  @ApiProperty({
    type: FeedbackPartnerDoc,
    isArray: true,
    description: 'The others who took part.',
  })
  partners!: FeedbackPartnerDoc[];
  @ApiProperty({ type: GivenFeedbackDoc, nullable: true }) feedback!: GivenFeedbackDoc | null;
  @ApiProperty({ type: FeedbackOptionsDoc }) options!: FeedbackOptionsDoc;
}

/** On each session in GET /sessions and GET /sessions/{id}; null when not applicable. */
export class SessionFeedbackSummaryDoc {
  @ApiProperty({ enum: ['open', 'given', 'closed'] }) status!: string;
  @ApiProperty({ example: '2026-12-23T20:00:00.000Z' }) closesAt!: string;
  @ApiProperty({ type: Number, nullable: true, example: null }) rating!: number | null;
}
