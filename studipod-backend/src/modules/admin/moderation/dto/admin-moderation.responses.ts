import { ApiProperty } from '@nestjs/swagger';
import {
  APPEAL_STATUSES,
  BLOCK_CONTEXTS,
  BLOCK_SOURCES,
  CASE_KINDS,
  CASE_REASONS,
  CASE_STATUSES,
  DECISION_KINDS,
  REPORT_REASONS,
  REPORT_SOURCES,
  SEVERITIES,
  TIMELINE_KINDS,
} from '../../../moderation/moderation.constants';

// Swagger shapes of admin Moderation responses.

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-12T10:00:00.000Z';

export class ModAdminPersonDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Sarah Kelly' }) fullName!: string;
  @ApiProperty({ example: 's••••@g••••.com' }) email!: string;
  @ApiProperty({ type: String, nullable: true }) avatarUrl!: string | null;
  @ApiProperty({ example: 'usr_5b8f1a2c', description: 'As on the Users pages.' }) shortId!: string;
  @ApiProperty({
    example: 'active',
    description: 'active, pending, suspended, blocked, deactivated or deactivation-requested.',
  })
  status!: string;
}

export class ModAdminRefDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Tobi Okonkwo' }) fullName!: string;
}

export class CaseRowDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'RPT-2059' }) number!: string;
  @ApiProperty({ enum: CASE_KINDS }) kind!: string;
  @ApiProperty({
    enum: CASE_REASONS,
    description:
      'The most serious report reason. `blocked` when only blocks by candidates brought the case in (low, due 72 hours after the block); the first report on it gives it the report’s reason.',
  })
  reason!: string;
  @ApiProperty({
    enum: SEVERITIES,
    description:
      'Follows the reasons. Repeated blocks (3 different people within 30 days) raise it to high.',
  })
  severity!: string;
  @ApiProperty({ type: ModAdminPersonDoc }) subject!: ModAdminPersonDoc;
  @ApiProperty({ enum: ['privateMessages', 'profile'] }) where!: string;
  @ApiProperty({ type: ModAdminRefDoc, nullable: true }) assignee!: ModAdminRefDoc | null;
  @ApiProperty({ enum: CASE_STATUSES }) status!: string;
  @ApiProperty({ example: AT }) dueAt!: string;
  @ApiProperty({ example: false }) isOverdue!: boolean;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ example: 2 }) reportsCount!: number;
  @ApiProperty({
    example: 1,
    description:
      'Blocks by candidates filed on this case, also ones sent with a report ("Also block") and ones unblocked since. Who blocked is never shown.',
  })
  blocksCount!: number;
  @ApiProperty({
    example: false,
    description:
      'Several different people (3) blocked the person within 30 days, counting blocks not yet decided: the case was raised to high.',
  })
  repeatedBlocks!: boolean;
}

class CountsDoc {
  @ApiProperty({ example: 12 }) all!: number;
  @ApiProperty({ example: 7 }) users!: number;
  @ApiProperty({ example: 5 }) messages!: number;
}

export class CasePageDoc {
  @ApiProperty({ type: [CaseRowDoc] }) items!: CaseRowDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 12 }) total!: number;
  @ApiProperty({ type: CountsDoc }) counts!: CountsDoc;
}

export class ModerationSummaryDoc {
  @ApiProperty({ example: 12, description: 'Not closed. The sidebar badge.' }) open!: number;
  @ApiProperty({ example: 3 }) assignedToMe!: number;
  @ApiProperty({ example: 4 }) notAssigned!: number;
  @ApiProperty({ example: 1 }) overdue!: number;
  @ApiProperty({ example: 2 }) appealsWaiting!: number;
}

class DecisionAppealDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'APL-101' }) number!: string;
  @ApiProperty({ enum: APPEAL_STATUSES }) status!: string;
  @ApiProperty({ example: AT }) createdAt!: string;
}

export class DecisionDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ enum: DECISION_KINDS }) kind!: string;
  @ApiProperty({ enum: REPORT_REASONS }) reasonCategory!: string;
  @ApiProperty({ example: 'Repeated unwanted messages after being asked to stop.' }) note!: string;
  @ApiProperty({ type: Number, nullable: true, example: 7 }) days!: number | null;
  @ApiProperty({ type: String, nullable: true, example: '2026-12-19T10:00:00.000Z' }) endsAt!:
    string | null;
  @ApiProperty({ type: ModAdminRefDoc, nullable: true }) decidedBy!: ModAdminRefDoc | null;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ example: '2026-12-26T10:00:00.000Z' }) appealBy!: string;
  @ApiProperty({ type: DecisionAppealDoc, nullable: true }) appeal!: DecisionAppealDoc | null;
  @ApiProperty({ type: String, nullable: true, example: null }) reversedAt!: string | null;
}

class ReportGroupDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Final FRCA, Sep 2027' }) name!: string;
}

class ReportDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ enum: REPORT_REASONS }) reason!: string;
  @ApiProperty({ type: String, nullable: true }) details!: string | null;
  @ApiProperty({ enum: REPORT_SOURCES }) source!: string;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({
    type: ReportGroupDoc,
    nullable: true,
    description:
      'The study group whose chat the reported messages came from (source "groups"), also when it was deleted since. Null for other reports, or when the group is gone for good.',
  })
  group!: ReportGroupDoc | null;
}

class BlockEntryDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ enum: BLOCK_SOURCES, description: 'Where in the webapp they blocked.' })
  source!: string;
  @ApiProperty({
    enum: BLOCK_CONTEXTS,
    nullable: true,
    description:
      'What it happened in: their one-to-one conversation, a message request, or a study group’s chat. Null otherwise. Message text is never included.',
  })
  context!: string | null;
  @ApiProperty({
    type: ReportGroupDoc,
    nullable: true,
    description: 'The study group whose chat it happened in (context "groupChat").',
  })
  group!: ReportGroupDoc | null;
  @ApiProperty({
    example: false,
    description:
      'Sent with a report ("Also block"). The report on this case is the alert; the block adds no second one.',
  })
  withReport!: boolean;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'When they unblocked. The entry stays.',
  })
  unblockedAt!: string | null;
}

class SubjectStatsDoc {
  @ApiProperty({ example: 1, description: 'Reports about them outside this case.' })
  earlierReports!: number;
  @ApiProperty({ example: 14, description: 'Completed sessions.' }) sessions!: number;
  @ApiProperty({ example: 2, description: 'People blocking them now (unblocks not counted).' })
  blockedBy!: number;
  @ApiProperty({ type: String, nullable: true, example: AT }) lastActiveAt!: string | null;
  @ApiProperty({ example: 3 }) sessionsThisWeek!: number;
  @ApiProperty({ example: false, description: 'They blocked someone who reported them.' })
  hasBlocked!: boolean;
}

class MessageEvidenceDoc {
  @ApiProperty({ example: 4 }) count!: number;
  @ApiProperty({ example: 1 }) conversations!: number;
  @ApiProperty({ example: AT }) from!: string;
  @ApiProperty({ example: AT }) to!: string;
}

class EarlierCaseDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'RPT-2031' }) number!: string;
  @ApiProperty({ enum: CASE_REASONS }) reason!: string;
  @ApiProperty({
    enum: ['dismissed', 'warn', 'restrict', 'suspend', 'block'],
    nullable: true,
  })
  outcome!: string | null;
  @ApiProperty({ type: String, nullable: true }) closedAt!: string | null;
  @ApiProperty({ type: ModAdminRefDoc, nullable: true }) closedBy!: ModAdminRefDoc | null;
}

class EvidenceDoc {
  @ApiProperty({
    type: MessageEvidenceDoc,
    nullable: true,
    description: 'The reported messages; their text needs private-messages access.',
  })
  messages!: MessageEvidenceDoc | null;
  @ApiProperty({ type: [EarlierCaseDoc] }) earlierCases!: EarlierCaseDoc[];
}

class SentBackDoc {
  @ApiProperty({ example: 'A warning is enough here.' }) advice!: string;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ type: ModAdminRefDoc, nullable: true }) by!: ModAdminRefDoc | null;
}

class EscalationDoc {
  @ApiProperty({ example: 'Needs a second opinion.' }) reason!: string;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ type: ModAdminRefDoc, nullable: true }) by!: ModAdminRefDoc | null;
  @ApiProperty({ type: SentBackDoc, nullable: true }) sentBack!: SentBackDoc | null;
}

class AccessDoc {
  @ApiProperty({ example: '2026-12-12T10:30:00.000Z' }) expiresAt!: string;
}

class ActorDoc {
  @ApiProperty({
    enum: ['candidate', 'admin', 'system'],
    description:
      'Candidates who reported or blocked are never named. `system` for repeated blocks raising the case.',
  })
  type!: string;
  @ApiProperty({ type: String, nullable: true }) id!: string | null;
  @ApiProperty({ type: String, nullable: true }) fullName!: string | null;
}

class TimelineDoc {
  @ApiProperty({ enum: TIMELINE_KINDS }) kind!: string;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ type: ActorDoc }) actor!: ActorDoc;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
}

class CanDoc {
  @ApiProperty({ example: true }) manage!: boolean;
  @ApiProperty({ example: true }) decide!: boolean;
  @ApiProperty({ example: false }) readMessages!: boolean;
}

export class CaseDetailDoc extends CaseRowDoc {
  @ApiProperty({ example: 2, description: 'Different people who reported. Never who.' })
  reportersCount!: number;
  @ApiProperty({ type: [ReportDoc] }) reports!: ReportDoc[];
  @ApiProperty({
    example: 1,
    description: 'Different people who blocked them on this case. Never who.',
  })
  blockersCount!: number;
  @ApiProperty({
    type: [BlockEntryDoc],
    description: 'Blocks by candidates filed on this case, oldest first. Never who blocked.',
  })
  blocks!: BlockEntryDoc[];
  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'When repeated blocks raised the case to high; null when they didn’t.',
  })
  repeatedBlocksAt!: string | null;
  @ApiProperty({ type: SubjectStatsDoc }) subjectStats!: SubjectStatsDoc;
  @ApiProperty({ type: EvidenceDoc }) evidence!: EvidenceDoc;
  @ApiProperty({ type: EscalationDoc, nullable: true }) escalation!: EscalationDoc | null;
  @ApiProperty({ type: DecisionDoc, nullable: true }) decision!: DecisionDoc | null;
  @ApiProperty({
    type: AccessDoc,
    nullable: true,
    description: 'This administrator’s running private-messages access.',
  })
  access!: AccessDoc | null;
  @ApiProperty({ type: [TimelineDoc] }) timeline!: TimelineDoc[];
  @ApiProperty({ type: CanDoc }) can!: CanDoc;
}

export class ChallengeDoc {
  @ApiProperty({ example: ID }) challengeId!: string;
  @ApiProperty({ example: 'd••••@studipod.com' }) maskedEmail!: string;
  @ApiProperty({ example: AT }) codeExpiresAt!: string;
  @ApiProperty({ example: AT }) resendAvailableAt!: string;
}

export class ChallengeWrapDoc {
  @ApiProperty({ type: ChallengeDoc }) challenge!: ChallengeDoc;
}

export class ConfirmResultDoc {
  @ApiProperty({
    type: CaseDetailDoc,
    required: false,
    description: 'After a decision code.',
  })
  case?: CaseDetailDoc;
  @ApiProperty({ type: AccessDoc, required: false, description: 'After a private-messages code.' })
  access?: AccessDoc;
}

class EarlierVersionDoc {
  @ApiProperty({ example: 'You are so useless.' }) text!: string;
  @ApiProperty({ example: AT, description: 'When an edit replaced it.' }) replacedAt!: string;
}

class ReportedFileDoc {
  @ApiProperty({ enum: ['image', 'pdf'], example: 'image' }) kind!: string;
  @ApiProperty({ example: 'photo.jpg' }) name!: string;
  @ApiProperty({ example: 'image/jpeg' }) contentType!: string;
  @ApiProperty({ example: 182133 }) sizeBytes!: number;
  @ApiProperty({ type: Number, nullable: true, example: 1280, description: 'Images only.' })
  width!: number | null;
  @ApiProperty({ type: Number, nullable: true, example: 960, description: 'Images only.' })
  height!: number | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'A short-lived signed link that shows the file. Null when file storage isn’t set up. Load the messages again for a new link after `urlExpiresAt`.',
  })
  url!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The same file as a download, saved under its name. Expires with `url`.',
  })
  downloadUrl!: string | null;
  @ApiProperty({ type: String, nullable: true, example: '2026-12-12T10:10:00.000Z' })
  urlExpiresAt!: string | null;
}

class ReportedMessageDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ type: ModAdminRefDoc, description: 'The candidate who sent it.' })
  from!: ModAdminRefDoc;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'You are useless.',
    description:
      'The current text, kept even when the sender deleted it for everyone. Null when StudiPod removed it.',
  })
  text!: string | null;
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ example: ID }) conversationId!: string;
  @ApiProperty({ type: String, nullable: true, example: null, description: 'Last edited.' })
  editedAt!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'When the sender deleted it for everyone.',
  })
  deletedBySenderAt!: string | null;
  @ApiProperty({
    type: [EarlierVersionDoc],
    description: 'The text before each edit, oldest first. Empty when removed.',
  })
  earlierVersions!: EarlierVersionDoc[];
  @ApiProperty({
    type: ReportedFileDoc,
    nullable: true,
    description:
      'Its file (a photo or PDF), even when the sender deleted it for everyone. Null when it has none or StudiPod removed it.',
  })
  attachment!: ReportedFileDoc | null;
}

export class ReportedMessagesDoc {
  @ApiProperty({ example: '2026-12-12T10:30:00.000Z' }) expiresAt!: string;
  @ApiProperty({ type: [ReportedMessageDoc] }) messages!: ReportedMessageDoc[];
}

export class BlocksSummaryDoc {
  @ApiProperty({ example: 120 }) total!: number;
  @ApiProperty({ example: 9 }) last7Days!: number;
  @ApiProperty({ example: 3 }) blockedBy3OrMore!: number;
}

class BlockReportsDoc {
  @ApiProperty({ example: 1 }) open!: number;
  @ApiProperty({ example: 2 }) closed!: number;
}

class SeveralRowDoc {
  @ApiProperty({ type: ModAdminPersonDoc }) person!: ModAdminPersonDoc;
  @ApiProperty({ example: 5 }) blockedBy!: number;
  @ApiProperty({ example: 3 }) last30Days!: number;
  @ApiProperty({ type: BlockReportsDoc }) reports!: BlockReportsDoc;
  @ApiProperty({ example: AT }) latestBlockAt!: string;
  @ApiProperty({ type: String, nullable: true }) openCaseId!: string | null;
}

class BlockRowDoc {
  @ApiProperty({ type: ModAdminPersonDoc }) blocker!: ModAdminPersonDoc;
  @ApiProperty({ type: ModAdminPersonDoc }) blocked!: ModAdminPersonDoc;
  @ApiProperty({ enum: ['partners', 'discover', 'profile', 'messages', 'requests'] })
  source!: string;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ type: String, nullable: true }) openCaseId!: string | null;
}

export class BlocksPageDoc {
  @ApiProperty({
    type: 'array',
    items: {
      oneOf: [
        { $ref: '#/components/schemas/SeveralRowDoc' },
        { $ref: '#/components/schemas/BlockRowDoc' },
      ],
    },
    description: 'tab=several: people blocked by 3 or more. tab=all: every block.',
  })
  items!: (SeveralRowDoc | BlockRowDoc)[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 3 }) total!: number;
}

export const BLOCK_ROW_DOCS = [SeveralRowDoc, BlockRowDoc];

export class HistorySummaryDoc {
  @ApiProperty({ example: 48 }) decisions!: number;
  @ApiProperty({ example: 6 }) last7Days!: number;
  @ApiProperty({ example: 0.125, description: '0 to 1.' }) changedOnAppealRate!: number;
  @ApiProperty({ example: 2 }) appealsWaiting!: number;
}

class CaseRefDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'RPT-2059' }) number!: string;
}

class HistoryDecisionDoc extends DecisionDoc {
  @ApiProperty({ type: CaseRefDoc }) case!: CaseRefDoc;
  @ApiProperty({ type: ModAdminPersonDoc }) person!: ModAdminPersonDoc;
}

export class DecisionPageDoc {
  @ApiProperty({ type: [HistoryDecisionDoc] }) items!: HistoryDecisionDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 48 }) total!: number;
}

export class AppealRowDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'APL-101' }) number!: string;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ type: ModAdminPersonDoc }) person!: ModAdminPersonDoc;
  @ApiProperty({ type: DecisionDoc }) decision!: DecisionDoc;
  @ApiProperty({ type: CaseRefDoc }) case!: CaseRefDoc;
  @ApiProperty({ example: 'It was a joke between friends. Please look again.' }) message!: string;
  @ApiProperty({ enum: APPEAL_STATUSES }) status!: string;
  @ApiProperty({ type: ModAdminRefDoc, nullable: true }) answeredBy!: ModAdminRefDoc | null;
  @ApiProperty({ type: String, nullable: true }) answerNote!: string | null;
  @ApiProperty({ type: String, nullable: true }) answeredAt!: string | null;
  @ApiProperty({
    example: true,
    description: 'Waiting, and this administrator didn’t make the decision.',
  })
  canAnswer!: boolean;
}

export class AppealPageDoc {
  @ApiProperty({ type: [AppealRowDoc] }) items!: AppealRowDoc[];
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ example: 2 }) total!: number;
}

class UserRestrictionDoc {
  @ApiProperty({ example: '2026-12-19T10:00:00.000Z' }) until!: string;
}

export class UserModerationDoc {
  @ApiProperty({ type: [CaseRowDoc], description: 'Reports about them, newest first (20).' })
  cases!: CaseRowDoc[];
  @ApiProperty({ type: [DecisionDoc] }) decisions!: DecisionDoc[];
  @ApiProperty({ type: UserRestrictionDoc, nullable: true })
  restriction!: UserRestrictionDoc | null;
  @ApiProperty({ example: 2 }) blocksAgainst!: number;
  @ApiProperty({ example: 1 }) reportsSent!: number;
}
