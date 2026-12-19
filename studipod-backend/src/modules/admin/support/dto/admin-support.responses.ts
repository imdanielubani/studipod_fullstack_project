import { ApiProperty } from '@nestjs/swagger';
import {
  SUPPORT_PRIORITIES,
  SUPPORT_STATUSES,
  SUPPORT_THREAD_RULES,
  SUPPORT_TOPICS,
} from '../../../support/support-tickets';
import { USER_LIST_STATUSES } from '../../users/admin-users.constants';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-13T10:00:00.000Z';
const PHOTO = { type: String, nullable: true, example: null } as const;

export class AdminSupportPersonDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Grace Hopper', description: 'Full name.' }) name!: string;
  @ApiProperty(PHOTO) photoUrl!: string | null;
}

export class AdminSupportCandidateDoc extends AdminSupportPersonDoc {
  @ApiProperty({ example: 'liam.murphy@example.com' }) email!: string;
}

export class AdminTicketRowDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 1042 }) number!: number;
  @ApiProperty({ example: 'TCK-1042' }) reference!: string;
  @ApiProperty({ example: 'Can’t join group call' }) subject!: string;
  @ApiProperty({ enum: SUPPORT_TOPICS, description: 'The category.' }) topic!: string;
  @ApiProperty({ enum: SUPPORT_PRIORITIES }) priority!: string;
  @ApiProperty({ enum: SUPPORT_STATUSES }) status!: string;
  @ApiProperty({ type: AdminSupportCandidateDoc }) candidate!: AdminSupportCandidateDoc;
  @ApiProperty({ type: AdminSupportPersonDoc, nullable: true })
  assignee!: AdminSupportPersonDoc | null;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ example: AT, description: 'The latest message or change.' })
  lastActivityAt!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: AT,
    description: 'Open tickets only: when the candidate’s unanswered message arrived.',
  })
  waitingSince!: string | null;
  @ApiProperty({
    example: false,
    description: 'Open, not answered yet and past the reply target of its priority.',
  })
  overdue!: boolean;
  @ApiProperty({
    example: 2,
    description:
      'Messages after the first one, from support and the candidate. Notes aren’t counted.',
  })
  replyCount!: number;
  @ApiProperty({ example: true }) hasAttachments!: boolean;
}

class AdminTicketCountsDoc {
  @ApiProperty() all!: number;
  @ApiProperty() open!: number;
  @ApiProperty() awaitingCandidate!: number;
  @ApiProperty() resolved!: number;
  @ApiProperty() closed!: number;
}

export class AdminTicketPageDoc {
  @ApiProperty({ type: [AdminTicketRowDoc] }) items!: AdminTicketRowDoc[];
  @ApiProperty({ example: 42 }) total!: number;
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({
    type: AdminTicketCountsDoc,
    description: 'For the status tabs: every filter but the status applies.',
  })
  counts!: AdminTicketCountsDoc;
}

class AdminTicketCandidateDoc extends AdminSupportCandidateDoc {
  @ApiProperty({ example: 'usr_2f81c0aa' }) reference!: string;
  @ApiProperty({ enum: USER_LIST_STATUSES }) status!: string;
  @ApiProperty({ example: AT }) joinedAt!: string;
  @ApiProperty({ example: 3, description: 'Every ticket they sent.' }) ticketCount!: number;
}

class AdminThreadAuthorDoc {
  @ApiProperty({ type: String, nullable: true, example: ID }) id!: string | null;
  @ApiProperty({ example: 'Grace Hopper' }) name!: string;
  @ApiProperty(PHOTO) photoUrl!: string | null;
}

class AdminThreadEntryDoc {
  @ApiProperty({ example: ID, description: 'The first entry has the ticket’s id.' }) id!: string;
  @ApiProperty({
    enum: ['candidate', 'agent', 'note'],
    description: '`note` is internal: the candidate never sees it.',
  })
  kind!: string;
  @ApiProperty({ type: AdminThreadAuthorDoc }) author!: AdminThreadAuthorDoc;
  @ApiProperty({ example: 'It says connecting and never starts.' }) body!: string;
  @ApiProperty({
    example: false,
    description: 'Read it from GET /admin/support/tickets/{id}/messages/{messageId}/screenshot.',
  })
  hasScreenshot!: boolean;
  @ApiProperty({ example: AT }) createdAt!: string;
}

class AdminHistoryActorDoc {
  @ApiProperty({ enum: ['administrator', 'candidate'] }) kind!: string;
  @ApiProperty({ example: 'Grace Hopper' }) name!: string;
}

class AdminHistoryEntryDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({
    enum: [
      'created',
      'assigned',
      'unassigned',
      'status',
      'priority',
      'topic',
      'replied',
      'note',
      'candidate-replied',
      'reopened',
      'closed-by-candidate',
    ],
  })
  kind!: string;
  @ApiProperty({ type: AdminHistoryActorDoc, nullable: true }) actor!: AdminHistoryActorDoc | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'open',
    description: 'The previous status, priority or category, or the previous assignee’s name.',
  })
  from!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'awaiting-candidate' })
  to!: string | null;
  @ApiProperty({ example: AT }) createdAt!: string;
}

export class AdminTicketDetailDoc extends AdminTicketRowDoc {
  @ApiProperty({ type: AdminTicketCandidateDoc }) declare candidate: AdminTicketCandidateDoc;
  @ApiProperty({ type: String, nullable: true, example: null }) relatedSession!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Mozilla/5.0 (Windows NT 10.0) Chrome/131',
  })
  deviceDetails!: string | null;
  @ApiProperty({ type: String, nullable: true, example: AT }) firstRespondedAt!: string | null;
  @ApiProperty({ type: String, nullable: true, example: null }) resolvedAt!: string | null;
  @ApiProperty({ type: String, nullable: true, example: null }) closedAt!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: AT,
    description:
      'When the first reply is due (Urgent 1 h, High 4 h, Normal 8 h, Low 24 h); null once answered.',
  })
  replyDueAt!: string | null;
  @ApiProperty({
    type: [AdminThreadEntryDoc],
    description: 'Oldest first, internal notes included.',
  })
  thread!: AdminThreadEntryDoc[];
  @ApiProperty({ type: [AdminHistoryEntryDoc], description: 'Newest first.' })
  history!: AdminHistoryEntryDoc[];
}

class SupportAgentDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Grace Hopper' }) name!: string;
  @ApiProperty({ example: 'grace.hopper@studipod.com' }) email!: string;
  @ApiProperty(PHOTO) photoUrl!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Support lead' }) jobTitle!: string | null;
  @ApiProperty({ example: true, description: 'The administrator asking.' }) isYou!: boolean;
  @ApiProperty({ type: [String], example: ['Support'] }) roles!: string[];
  @ApiProperty({ example: 3, description: 'Assigned to them, open.' }) open!: number;
  @ApiProperty({ example: 2, description: 'Assigned to them, waiting on the candidate.' })
  awaitingCandidate!: number;
  @ApiProperty({ example: 9 }) resolvedLast7Days!: number;
  @ApiProperty({ type: String, nullable: true, example: AT }) lastActiveAt!: string | null;
}

export class SupportAgentsDoc {
  @ApiProperty({
    type: [SupportAgentDoc],
    description: 'Active administrators whose role includes tickets.reply, by name.',
  })
  items!: SupportAgentDoc[];
  @ApiProperty({
    example: SUPPORT_THREAD_RULES.agentCapacity,
    description: 'Most unresolved tickets one agent should hold.',
  })
  capacity!: number;
  @ApiProperty({ example: 4, description: 'Unresolved tickets nobody is assigned to.' })
  unassigned!: number;
}

export class AdminSupportSummaryDoc {
  @ApiProperty({ example: 12 }) open!: number;
  @ApiProperty({ example: 5 }) awaitingCandidate!: number;
  @ApiProperty({ example: 4, description: 'Unresolved and not assigned.' }) unassigned!: number;
  @ApiProperty({ example: 3, description: 'Unresolved and assigned to you.' }) mine!: number;
  @ApiProperty({
    example: 2,
    description: 'Open, not answered yet and not assigned: the dashboard’s Pending tickets.',
  })
  waitingFirstReply!: number;
  @ApiProperty({ example: 1, description: 'Open, not answered yet and past the reply target.' })
  overdue!: number;
}
