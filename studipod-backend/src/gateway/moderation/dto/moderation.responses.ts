import { ApiProperty } from '@nestjs/swagger';
import { APPEAL_STATUSES, REPORT_REASONS } from '../../../modules/moderation/moderation.constants';

// Swagger shapes of the webapp Moderation responses.

const AT = '2026-12-12T10:00:00.000Z';
const NOTICE_KINDS = ['warn', 'restrict', 'suspend', 'block'];

class NoticeAppealDoc {
  @ApiProperty({ enum: APPEAL_STATUSES }) status!: string;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ type: String, nullable: true, example: null }) answeredAt!: string | null;
}

export class NoticeDoc {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e', description: 'The decision id.' })
  id!: string;
  @ApiProperty({ enum: NOTICE_KINDS }) kind!: string;
  @ApiProperty({ enum: REPORT_REASONS }) reasonCategory!: string;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ type: String, nullable: true, example: '2026-12-19T10:00:00.000Z' }) endsAt!:
    string | null;
  @ApiProperty({ example: '2026-12-26T10:00:00.000Z' }) appealBy!: string;
  @ApiProperty({ example: true }) canAppeal!: boolean;
  @ApiProperty({ type: NoticeAppealDoc, nullable: true }) appeal!: NoticeAppealDoc | null;
  @ApiProperty({ example: true, description: 'Changed on appeal: its effect was undone.' })
  isChanged!: boolean;
  @ApiProperty({ type: String, nullable: true, example: null }) seenAt!: string | null;
}

class StandingRestrictionDoc {
  @ApiProperty({ example: '2026-12-19T10:00:00.000Z' }) until!: string;
  @ApiProperty({ enum: REPORT_REASONS }) reasonCategory!: string;
}

class ReportUpdateDoc {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' }) id!: string;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ enum: ['actionTaken', 'noAction'] }) outcome!: string;
}

export class StandingDoc {
  @ApiProperty({ type: StandingRestrictionDoc, nullable: true })
  restriction!: StandingRestrictionDoc | null;
  @ApiProperty({ type: [NoticeDoc], description: 'Newest first, last 90 days.' })
  notices!: NoticeDoc[];
  @ApiProperty({
    type: [ReportUpdateDoc],
    description: 'Reports the candidate sent that closed in the last 30 days.',
  })
  reportUpdates!: ReportUpdateDoc[];
}

class TokenDecisionDoc {
  @ApiProperty({ enum: NOTICE_KINDS }) kind!: string;
  @ApiProperty({ enum: REPORT_REASONS }) reasonCategory!: string;
  @ApiProperty({ example: AT }) createdAt!: string;
}

export class TokenAppealResultDoc {
  @ApiProperty({ type: TokenDecisionDoc }) decision!: TokenDecisionDoc;
}

export class TokenDecisionViewDoc extends TokenDecisionDoc {
  @ApiProperty({ example: '2026-12-26T10:00:00.000Z' }) appealBy!: string;
  @ApiProperty({ example: false }) alreadyAppealed!: boolean;
  @ApiProperty({
    example: 'support@studipod.com',
    description: 'Where people who can’t log in can contact support.',
  })
  supportEmail!: string;
}
