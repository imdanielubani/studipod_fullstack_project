import { ApiProperty } from '@nestjs/swagger';
import { LEGAL_KEYS } from '../legal.constants';

// Swagger shapes of the Legal documents responses.

const AT = '2026-12-20T09:00:00.000Z';
const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const BODY = '## 1. Who we are\n\nStudiPod helps candidates **study together**.';

export class LegalSummaryDoc {
  @ApiProperty({ enum: LEGAL_KEYS, example: 'terms' }) key!: string;
  @ApiProperty({ example: 'Terms of service' }) title!: string;
  @ApiProperty({ example: 3 }) version!: number;
  @ApiProperty({ format: 'date-time', example: AT, description: 'Shown as "Last updated".' })
  publishedAt!: string;
}

export class LegalDocumentDoc extends LegalSummaryDoc {
  @ApiProperty({
    example: BODY,
    description:
      'Markdown. Render it without raw HTML (headings, paragraphs, lists, links, bold, italic).',
  })
  body!: string;
}

export class LegalVersionDoc {
  @ApiProperty({ example: 3 }) version!: number;
  @ApiProperty({ example: 'Terms of service' }) title!: string;
  @ApiProperty({ type: String, nullable: true, example: 'Clearer wording on cancellations.' })
  note!: string | null;
  @ApiProperty({
    type: Number,
    nullable: true,
    example: null,
    description: 'The version the draft was restored from before this was published.',
  })
  restoredFrom!: number | null;
  @ApiProperty({ example: false, description: 'An announcement told every candidate.' })
  usersNotified!: boolean;
  @ApiProperty({ format: 'date-time', example: AT }) publishedAt!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Daniel Ubani',
    description: 'Null for the text StudiPod started with and removed administrators.',
  })
  publishedBy!: string | null;
  @ApiProperty({ example: true, description: 'What candidates read now.' }) isCurrent!: boolean;
}

export class LegalVersionDetailDoc extends LegalVersionDoc {
  @ApiProperty({ example: BODY }) body!: string;
}

export class LegalVersionPageDoc {
  @ApiProperty({ type: [LegalVersionDoc] }) items!: LegalVersionDoc[];
  @ApiProperty({ example: 3 }) total!: number;
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 10 }) pageSize!: number;
}

export class AdminLegalSummaryDoc {
  @ApiProperty({ enum: LEGAL_KEYS, example: 'terms' }) key!: string;
  @ApiProperty({ example: 'Terms of service', description: 'The draft’s title.' }) title!: string;
  @ApiProperty({
    enum: ['published', 'draft'],
    description: '`draft`: the draft differs from what candidates read.',
  })
  status!: string;
  @ApiProperty({ type: Number, nullable: true, example: 3 }) publishedVersion!: number | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true, example: AT })
  publishedAt!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Daniel Ubani' })
  publishedBy!: string | null;
  @ApiProperty({ format: 'date-time', example: AT }) draftUpdatedAt!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Daniel Ubani',
    description: 'Who last edited the draft; null for the starting text.',
  })
  draftUpdatedBy!: string | null;
}

class LegalDraftDoc {
  @ApiProperty({ example: 'Terms of service' }) title!: string;
  @ApiProperty({ example: BODY }) body!: string;
  @ApiProperty({ example: 5, description: 'Send it back when saving, publishing or restoring.' })
  revision!: number;
  @ApiProperty({ type: Number, nullable: true, example: null }) restoredFrom!: number | null;
}

export class AdminLegalDetailDoc extends AdminLegalSummaryDoc {
  @ApiProperty({ type: LegalDraftDoc }) draft!: LegalDraftDoc;
  @ApiProperty({ type: LegalVersionDetailDoc, nullable: true })
  published!: LegalVersionDetailDoc | null;
  @ApiProperty({ example: true, description: 'Terms and Privacy may tell every candidate.' })
  canNotifyUsers!: boolean;
  @ApiProperty({ example: 102400 }) maxBodyBytes!: number;
}

export class LegalChallengeDoc {
  @ApiProperty({ example: ID }) challengeId!: string;
  @ApiProperty({ example: 'a••••@studipod.com', description: 'Your own email, masked.' })
  maskedEmail!: string;
  @ApiProperty({ example: AT, description: 'The code lasts 10 minutes.' })
  codeExpiresAt!: string;
  @ApiProperty({ example: AT, description: 'A new code can be asked for after a minute.' })
  resendAvailableAt!: string;
}
