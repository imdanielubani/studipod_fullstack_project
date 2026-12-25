import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  SUPPORT_PRIORITIES,
  SUPPORT_TOPICS,
  type SupportPriority,
  type SupportTopic,
} from '../../../support/support-tickets';

import { TransactionRowDoc } from '../../billing/dto/admin-billing.responses';

// Swagger shapes of GET /admin/dashboard.

export class UntrackedDoc {
  @ApiProperty({
    enum: [false],
    example: false,
    description:
      'Not recorded by the platform yet (video arrives later). Show it as “Not tracked yet”, never as 0.',
  })
  tracked!: false;
}

export class CountDoc {
  @ApiProperty({ enum: [true], example: true })
  tracked!: true;

  @ApiProperty({ example: 312 })
  value!: number;
}

export class RevenueDoc {
  @ApiProperty({ enum: [true], example: true }) tracked!: true;
  @ApiProperty({ example: 19980, description: 'US cents; yearly prices count a twelfth.' })
  valueCents!: number;
  @ApiProperty({ example: 'usd' }) currency!: 'usd';
}

export class RecentPaymentsDoc {
  @ApiProperty({ enum: [true], example: true }) tracked!: true;
  @ApiProperty({ type: [TransactionRowDoc] }) items!: TransactionRowDoc[];
}

export class TotalUsersDoc extends CountDoc {
  @ApiProperty({ example: 1148, description: 'Accounts created in the last 30 days.' })
  newLast30Days!: number;
}

export class ActiveUsersDoc extends CountDoc {
  @ApiProperty({
    example: 79,
    description: 'Active this month as a whole percentage of all accounts (0 with no accounts).',
  })
  percentOfUsers!: number;
}

export class NewRegistrationsDoc extends CountDoc {
  @ApiProperty({ example: 1053, description: 'Accounts created in the 30 days before those.' })
  previous30Days!: number;
}

export class OpenTicketsDoc extends CountDoc {
  @ApiProperty({
    example: 3,
    description:
      'Open tickets still waiting for a first reply past their target (Urgent 1 h, High 4 h, Normal 8 h, Low 24 h).',
  })
  overdue!: number;
}

export class DashboardNowDoc {
  @ApiPropertyOptional({
    type: CountDoc,
    description: 'Candidates using the app in the last 20 minutes. Needs users.view.',
  })
  activeNow?: CountDoc;

  @ApiPropertyOptional({
    type: CountDoc,
    description: 'Confirmed study sessions under way right now. Needs bookings.view.',
  })
  sessionsInProgress?: CountDoc;

  @ApiPropertyOptional({
    type: CountDoc,
    description: 'Open or waiting for the candidate. Needs tickets.view.',
  })
  openTickets?: CountDoc;
}

export class StudyGroupsDoc extends CountDoc {
  @ApiProperty({ example: 2, description: 'Of those, suspended by StudiPod.' })
  suspended!: number;
}

export class DashboardKpisDoc {
  @ApiPropertyOptional({ type: TotalUsersDoc, description: 'Needs users.view.' })
  totalUsers?: TotalUsersDoc;

  @ApiPropertyOptional({
    type: ActiveUsersDoc,
    description:
      'Candidates who used the app this calendar month (UTC): logged in or kept a session going. Needs users.view.',
  })
  activeUsers?: ActiveUsersDoc;

  @ApiPropertyOptional({
    type: NewRegistrationsDoc,
    description: 'Accounts created in the last 30 days. Needs users.view.',
  })
  newRegistrations?: NewRegistrationsDoc;

  @ApiPropertyOptional({
    type: CountDoc,
    description: 'Paid subscriptions active, trialing or past due. Needs billing.view.',
  })
  activeSubscriptions?: CountDoc;

  @ApiPropertyOptional({ type: () => RevenueDoc, description: 'Needs billing.view.' })
  monthlyRecurringRevenue?: RevenueDoc;

  @ApiPropertyOptional({
    type: CountDoc,
    description:
      'Study sessions held (finished, not cancelled or a no-show) in the last 30 days. Needs bookings.view.',
  })
  studySessions?: CountDoc;

  @ApiPropertyOptional({ type: UntrackedDoc, description: 'Needs video.view.' })
  videoMinutes?: UntrackedDoc;

  @ApiPropertyOptional({
    type: StudyGroupsDoc,
    description: 'Study groups that exist now (active or suspended). Needs groups.view.',
  })
  studyGroups?: StudyGroupsDoc;

  @ApiPropertyOptional({ type: OpenTicketsDoc, description: 'Needs tickets.view.' })
  openTickets?: OpenTicketsDoc;
}

export class PendingTicketDoc {
  @ApiProperty({ example: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e' })
  id!: string;

  @ApiProperty({ example: 'TCK-1042' })
  reference!: string;

  @ApiProperty({ example: 'Can’t join group call' })
  subject!: string;

  @ApiProperty({ example: 'Liam Murphy' })
  candidateName!: string;

  @ApiProperty({ enum: SUPPORT_TOPICS, example: 'video' })
  topic!: SupportTopic;

  @ApiProperty({ enum: SUPPORT_PRIORITIES, example: 'normal' })
  priority!: SupportPriority;

  @ApiProperty({ example: false, description: 'Waiting past its reply target.' })
  overdue!: boolean;

  @ApiProperty({ example: '2026-12-05T08:40:00.000Z' })
  createdAt!: string;
}

export class PendingTicketsDoc {
  @ApiProperty({ enum: [true], example: true })
  tracked!: true;

  @ApiProperty({ example: 9, description: 'Open, unassigned tickets waiting for a first reply.' })
  total!: number;

  @ApiProperty({
    type: [PendingTicketDoc],
    description: 'Up to 3: the most urgent first, then the longest waiting.',
  })
  items!: PendingTicketDoc[];
}

export class ActivityAdministratorDoc {
  @ApiProperty({ example: '0193a0b4-1111-7c3a-9d2e-5b8f1a2c3d4e', nullable: true, type: String })
  id!: string | null;

  @ApiProperty({ example: 'Kemi Adeyemi' })
  name!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'Public link to their profile photo; null when they have none.',
  })
  photoUrl!: string | null;
}

export class ActivityItemDoc {
  @ApiProperty({ example: '0193a0b4-2222-7c3a-9d2e-5b8f1a2c3d4e' })
  id!: string;

  @ApiProperty({ type: ActivityAdministratorDoc })
  administrator!: ActivityAdministratorDoc;

  @ApiProperty({ example: 'Signed in from Lagos, NG' })
  description!: string;

  @ApiProperty({ example: '2026-12-06T08:14:00.000Z' })
  createdAt!: string;
}

export class ActivityDoc {
  @ApiProperty({ enum: [true], example: true })
  tracked!: true;

  @ApiProperty({
    type: [ActivityItemDoc],
    description:
      'The 4 latest administrator actions worth showing (sign-ins, profile and catalogue changes, imports). The full list is the audit log.',
  })
  items!: ActivityItemDoc[];
}

export class DashboardDoc {
  @ApiProperty({
    example: '2026-12-06T09:12:00.000Z',
    description: 'When these numbers were read.',
  })
  generatedAt!: string;

  @ApiProperty({ type: DashboardNowDoc, description: 'The strip under the greeting.' })
  now!: DashboardNowDoc;

  @ApiProperty({ type: DashboardKpisDoc })
  kpis!: DashboardKpisDoc;

  @ApiPropertyOptional({ type: PendingTicketsDoc, description: 'Needs tickets.view.' })
  pendingTickets?: PendingTicketsDoc;

  @ApiPropertyOptional({
    type: () => RecentPaymentsDoc,
    description: 'The 5 newest payments. Needs billing.view.',
  })
  recentPayments?: RecentPaymentsDoc;

  @ApiPropertyOptional({ type: UntrackedDoc, description: 'Needs video.view.' })
  failedVideoSessions?: UntrackedDoc;

  @ApiPropertyOptional({ type: ActivityDoc, description: 'Needs audit.view.' })
  activity?: ActivityDoc;
}
