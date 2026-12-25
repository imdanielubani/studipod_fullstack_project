import { ApiProperty } from '@nestjs/swagger';
import { HELP_ICONS } from '../help.constants';

// Swagger shapes of the Help centre responses.

const AT = '2026-12-20T09:00:00.000Z';
const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const BODY = '## From Sessions\n\nOpen the session in Sessions and choose **Reschedule**.';
const NAME = 'Daniel Ubani';
const STATUS = {
  enum: ['draft', 'published', 'changes'],
  example: 'published',
  description:
    '"draft": candidates can’t read it. "published": they read this text. "changes": published, with unpublished draft changes.',
};

// ---------------------------------------------------------------------------------------
// Public
// ---------------------------------------------------------------------------------------

export class HelpArticleSummaryDoc {
  @ApiProperty({ example: 'cancel-reschedule' }) slug!: string;
  @ApiProperty({ example: 'Cancel or reschedule' }) title!: string;
  @ApiProperty({ example: 'Change a booked session from Sessions…' }) summary!: string;
  @ApiProperty({
    example: true,
    description: 'Listed under its topic on the Help page; the rest are found by search.',
  })
  isListed!: boolean;
}

export class HelpTopicDoc {
  @ApiProperty({ example: 'sessions' }) key!: string;
  @ApiProperty({ example: 'Sessions & bookings' }) title!: string;
  @ApiProperty({ example: 'Booking, rescheduling and cancelling study sessions.' })
  description!: string;
  @ApiProperty({ enum: HELP_ICONS, example: 'calendar' }) icon!: string;
  @ApiProperty({ type: [HelpArticleSummaryDoc] }) articles!: HelpArticleSummaryDoc[];
}

export class HelpTopicRefDoc {
  @ApiProperty({ example: 'sessions' }) key!: string;
  @ApiProperty({ example: 'Sessions & bookings' }) title!: string;
  @ApiProperty({ enum: HELP_ICONS, example: 'calendar' }) icon!: string;
}

export class HelpRelatedDoc {
  @ApiProperty({ example: 'late-cancellation' }) slug!: string;
  @ApiProperty({ example: 'What counts as a late cancellation' }) title!: string;
}

export class HelpArticleDoc {
  @ApiProperty({ example: 'cancel-reschedule' }) slug!: string;
  @ApiProperty({ example: 'Cancel or reschedule' }) title!: string;
  @ApiProperty({ example: 'Change a booked session from Sessions…' }) summary!: string;
  @ApiProperty({ example: BODY, description: 'Markdown. Render it without raw HTML.' })
  body!: string;
  @ApiProperty({ type: HelpTopicRefDoc }) topic!: HelpTopicRefDoc;
  @ApiProperty({ format: 'date-time', example: AT, description: 'Shown as "Updated".' })
  publishedAt!: string;
  @ApiProperty({ example: 1, description: 'Minutes to read, at least 1.' }) readMinutes!: number;
  @ApiProperty({ type: [HelpRelatedDoc], description: 'Published related articles, in order.' })
  related!: HelpRelatedDoc[];
}

export class HelpSearchHitDoc {
  @ApiProperty({ example: 'cancel-reschedule' }) slug!: string;
  @ApiProperty({ example: 'Cancel or reschedule' }) title!: string;
  @ApiProperty({ example: 'Change a booked session from Sessions…' }) summary!: string;
  @ApiProperty({ type: HelpTopicRefDoc }) topic!: HelpTopicRefDoc;
}

export class HelpSearchDoc {
  @ApiProperty({ example: 'cancel a session' }) query!: string;
  @ApiProperty({ type: [HelpSearchHitDoc], description: 'Best match first.' })
  items!: HelpSearchHitDoc[];
  @ApiProperty({ example: 3, description: 'Every match, before the limit.' }) total!: number;
}

// ---------------------------------------------------------------------------------------
// Support › Help centre
// ---------------------------------------------------------------------------------------

export class AdminHelpArticleSummaryDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'cancel-reschedule' }) slug!: string;
  @ApiProperty({ example: ID }) topicId!: string;
  @ApiProperty({ example: 0 }) position!: number;
  @ApiProperty({ example: true }) isListed!: boolean;
  @ApiProperty({ example: 'Cancel or reschedule', description: 'The draft’s title.' })
  title!: string;
  @ApiProperty(STATUS) status!: string;
  @ApiProperty({ type: Number, nullable: true, example: 2 }) publishedVersion!: number | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time', example: AT })
  publishedAt!: string | null;
  @ApiProperty({ type: String, nullable: true, example: NAME }) publishedBy!: string | null;
  @ApiProperty({ format: 'date-time', example: AT }) draftUpdatedAt!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: NAME,
    description: 'Null for the text StudiPod started with.',
  })
  draftUpdatedBy!: string | null;
}

export class AdminHelpTopicDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'sessions' }) key!: string;
  @ApiProperty({ example: 'Sessions & bookings' }) title!: string;
  @ApiProperty({ example: 'Booking, rescheduling and cancelling study sessions.' })
  description!: string;
  @ApiProperty({ enum: HELP_ICONS, example: 'calendar' }) icon!: string;
  @ApiProperty({ example: 1 }) position!: number;
  @ApiProperty({ example: true }) visible!: boolean;
  @ApiProperty({ example: 3 }) articleCount!: number;
  @ApiProperty({ example: 3 }) publishedCount!: number;
}

export class HelpFeedbackStatsDoc {
  @ApiProperty({ example: 41, description: '"Yes" answers.' }) helpful!: number;
  @ApiProperty({ example: 9, description: '"No" answers.' }) notHelpful!: number;
  @ApiProperty({ example: 50 }) total!: number;
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 82,
    description: 'Whole percent of "yes" answers; null with no answers yet.',
  })
  helpfulPercent!: number | null;
}

export class AdminHelpArticleListItemDoc extends AdminHelpArticleSummaryDoc {
  @ApiProperty({ type: HelpFeedbackStatsDoc, description: 'What candidates answered.' })
  feedback!: HelpFeedbackStatsDoc;
}

export class AdminHelpTopicWithArticlesDoc extends AdminHelpTopicDoc {
  @ApiProperty({ type: [AdminHelpArticleListItemDoc] }) articles!: AdminHelpArticleListItemDoc[];
}

export class AdminHelpOverviewDoc {
  @ApiProperty({ type: [AdminHelpTopicWithArticlesDoc] }) topics!: AdminHelpTopicWithArticlesDoc[];
  @ApiProperty({ type: [String], example: HELP_ICONS, description: 'Icons a topic may use.' })
  icons!: string[];
}

class AdminHelpTopicRefDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'sessions' }) key!: string;
  @ApiProperty({ example: 'Sessions & bookings' }) title!: string;
}

class AdminHelpDraftDoc {
  @ApiProperty({ example: 'Cancel or reschedule' }) title!: string;
  @ApiProperty({ example: 'Change a booked session from Sessions…' }) summary!: string;
  @ApiProperty({ example: BODY }) body!: string;
  @ApiProperty({ example: 4, description: 'Send it back when saving or publishing.' })
  revision!: number;
  @ApiProperty({ type: Number, nullable: true, example: null }) restoredFrom!: number | null;
}

class AdminHelpPublishedDoc {
  @ApiProperty({ example: 2 }) version!: number;
  @ApiProperty({ example: 'Cancel or reschedule' }) title!: string;
  @ApiProperty({ example: 'Change a booked session from Sessions…' }) summary!: string;
  @ApiProperty({ example: BODY }) body!: string;
  @ApiProperty({ format: 'date-time', example: AT }) publishedAt!: string;
  @ApiProperty({ type: String, nullable: true, example: NAME }) publishedBy!: string | null;
}

export class AdminHelpArticleDetailDoc extends AdminHelpArticleSummaryDoc {
  @ApiProperty({ type: AdminHelpTopicRefDoc }) topic!: AdminHelpTopicRefDoc;
  @ApiProperty({ type: [String], example: ['late-cancellation'] }) related!: string[];
  @ApiProperty({ type: AdminHelpDraftDoc }) draft!: AdminHelpDraftDoc;
  @ApiProperty({
    type: AdminHelpPublishedDoc,
    nullable: true,
    description: 'What candidates read.',
  })
  published!: AdminHelpPublishedDoc | null;
  @ApiProperty({ example: 102400 }) maxBodyBytes!: number;
}

export class HelpVersionDoc {
  @ApiProperty({ example: 2 }) version!: number;
  @ApiProperty({ example: 'Cancel or reschedule' }) title!: string;
  @ApiProperty({ format: 'date-time', example: AT }) publishedAt!: string;
  @ApiProperty({ type: String, nullable: true, example: NAME }) publishedBy!: string | null;
  @ApiProperty({ example: true, description: 'What candidates read now.' }) isCurrent!: boolean;
}

export class HelpVersionDetailDoc extends HelpVersionDoc {
  @ApiProperty({ example: 'Change a booked session from Sessions…' }) summary!: string;
  @ApiProperty({ example: BODY }) body!: string;
}

export class HelpVersionPageDoc {
  @ApiProperty({ type: [HelpVersionDoc] }) items!: HelpVersionDoc[];
  @ApiProperty({ example: 2 }) total!: number;
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 10 }) pageSize!: number;
}

// ---------------------------------------------------------------------------------------
// Was this helpful?
// ---------------------------------------------------------------------------------------

export class MyHelpFeedbackDoc {
  @ApiProperty({
    type: Boolean,
    nullable: true,
    example: false,
    description: 'Null before the candidate answers.',
  })
  helpful!: boolean | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'It doesn’t say what happens to my booking.',
  })
  comment!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'date-time', example: AT })
  answeredAt!: string | null;
}

class HelpFeedbackCommentDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'It doesn’t say what happens to my booking.' }) comment!: string;
  @ApiProperty({ example: 'Grace Hopper', description: 'The candidate’s full name.' })
  author!: string;
  @ApiProperty({ format: 'date-time', example: AT }) answeredAt!: string;
}

class HelpFeedbackCommentPageDoc {
  @ApiProperty({ type: [HelpFeedbackCommentDoc] }) items!: HelpFeedbackCommentDoc[];
  @ApiProperty({ example: 4 }) total!: number;
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 10 }) pageSize!: number;
}

export class AdminHelpFeedbackDoc extends HelpFeedbackStatsDoc {
  @ApiProperty({
    type: HelpFeedbackCommentPageDoc,
    description: 'Comments left with a "No", newest first.',
  })
  comments!: HelpFeedbackCommentPageDoc;
}
