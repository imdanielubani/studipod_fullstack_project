import { ApiProperty } from '@nestjs/swagger';
import {
  GROUP_EVENT_KINDS,
  GROUP_REPORT_STATUSES,
  GROUP_ROLES,
  GROUP_RULES,
  GROUP_STATUSES,
  GROUP_VISIBILITIES,
} from '../../../groups/groups.constants';
import {
  CASE_STATUSES,
  MESSAGE_REPORT_REASONS,
  REPORT_REASONS,
  SEVERITIES,
} from '../../../moderation/moderation.constants';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-13T10:00:00.000Z';

export class AdminGroupsSummaryDoc {
  @ApiProperty({
    example: 3,
    description: 'Candidates’ reports about groups still open, across every group.',
  })
  openReports!: number;
}

export class AdminGroupPersonDoc {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Chiamaka Eze' }) fullName!: string;
  @ApiProperty({ example: 'CE' }) initials!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'Public link to their profile photo; null when they have none.',
  })
  photoUrl!: string | null;
  @ApiProperty({ example: 'usr_2f81c0aa' }) reference!: string;
}

class AdminGroupExamDoc {
  @ApiProperty({ example: 'gb-final-frca' }) id!: string;
  @ApiProperty({ example: 'Final FRCA' }) name!: string;
}

export class AdminGroupRowDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Final FRCA, Sep 2027' }) name!: string;
  @ApiProperty({ example: 'FF' }) initials!: string;
  @ApiProperty({ type: AdminGroupExamDoc, nullable: true }) exam!: AdminGroupExamDoc | null;
  @ApiProperty({ enum: GROUP_VISIBILITIES }) visibility!: string;
  @ApiProperty({ enum: GROUP_STATUSES }) status!: string;
  @ApiProperty({ type: AdminGroupPersonDoc, nullable: true }) owner!: AdminGroupPersonDoc | null;
  @ApiProperty({ example: 6 }) memberCount!: number;
  @ApiProperty({ example: GROUP_RULES.memberLimit }) memberLimit!: number;
  @ApiProperty({
    example: 1,
    description:
      'Moderation cases still open about messages in the group chat, plus open reports about the group itself (`groupReports` with status "open").',
  })
  openReportCount!: number;
  @ApiProperty({ example: AT }) createdAt!: string;
}

class AdminGroupCountsDoc {
  @ApiProperty() all!: number;
  @ApiProperty() active!: number;
  @ApiProperty() suspended!: number;
  @ApiProperty() deleted!: number;
}

export class AdminGroupPageDoc {
  @ApiProperty({ type: [AdminGroupRowDoc] }) items!: AdminGroupRowDoc[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty({ example: GROUP_RULES.adminPageSize }) pageSize!: number;
  @ApiProperty({
    type: AdminGroupCountsDoc,
    description: 'Per status, with the other filters applied (for the tabs).',
  })
  counts!: AdminGroupCountsDoc;
}

class AdminGroupMemberDoc extends AdminGroupPersonDoc {
  @ApiProperty({ enum: GROUP_ROLES }) role!: string;
  @ApiProperty({ example: AT }) joinedAt!: string;
}

class AdminGroupAdministratorDoc {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'Daniel Ubani' }) fullName!: string;
}

class AdminGroupEventDoc {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: GROUP_EVENT_KINDS }) kind!: string;
  @ApiProperty({
    type: AdminGroupPersonDoc,
    nullable: true,
    description: 'The candidate who did it.',
  })
  actor!: AdminGroupPersonDoc | null;
  @ApiProperty({
    type: AdminGroupAdministratorDoc,
    nullable: true,
    description: 'The administrator who did it.',
  })
  administrator!: AdminGroupAdministratorDoc | null;
  @ApiProperty({
    type: AdminGroupPersonDoc,
    nullable: true,
    description: 'The member it was about (removed, or the new group admin).',
  })
  subject!: AdminGroupPersonDoc | null;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty({ example: AT }) at!: string;
}

class AdminGroupReportDoc {
  @ApiProperty({ format: 'uuid' }) caseId!: string;
  @ApiProperty({ example: 'RPT-1042' }) number!: string;
  @ApiProperty({ enum: CASE_STATUSES }) status!: string;
  @ApiProperty({ enum: REPORT_REASONS }) reason!: string;
  @ApiProperty({ enum: SEVERITIES }) severity!: string;
  @ApiProperty({ example: AT }) createdAt!: string;
}

class AdminGroupReportItemDoc {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: MESSAGE_REPORT_REASONS, example: 'spam' }) reason!: string;
  @ApiProperty({ type: String, nullable: true, example: 'The group only advertises paid courses.' })
  details!: string | null;
  @ApiProperty({ enum: GROUP_REPORT_STATUSES, example: 'open' }) status!: string;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({
    type: AdminGroupPersonDoc,
    description: 'The candidate who reported it. The group is never told.',
  })
  reporter!: AdminGroupPersonDoc;
  @ApiProperty({ type: String, nullable: true, example: null }) resolvedAt!: string | null;
  @ApiProperty({ type: AdminGroupAdministratorDoc, nullable: true })
  resolvedBy!: AdminGroupAdministratorDoc | null;
  @ApiProperty({ type: String, nullable: true, example: null }) resolutionNote!: string | null;
}

class AdminGroupSuspensionDoc {
  @ApiProperty({ example: AT }) at!: string;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
}

export class AdminGroupDetailDoc extends AdminGroupRowDoc {
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({
    type: [AdminGroupMemberDoc],
    description: 'The group admin first, then moderators, then members, each by when they joined.',
  })
  members!: AdminGroupMemberDoc[];
  @ApiProperty({ example: 2 }) pendingInvitationsCount!: number;
  @ApiProperty({ example: AT }) updatedAt!: string;
  @ApiProperty({ type: AdminGroupSuspensionDoc, nullable: true })
  suspension!: AdminGroupSuspensionDoc | null;
  @ApiProperty({ type: String, nullable: true, example: null }) deletedAt!: string | null;
  @ApiProperty({
    type: [AdminGroupEventDoc],
    description: `Status history, newest first (at most ${GROUP_RULES.adminHistoryLimit}).`,
  })
  history!: AdminGroupEventDoc[];
  @ApiProperty({
    type: [AdminGroupReportDoc],
    description: 'Moderation cases about messages in the group chat, newest first.',
  })
  reports!: AdminGroupReportDoc[];
  @ApiProperty({
    type: [AdminGroupReportItemDoc],
    description: `Candidates’ reports about the group itself, newest first (at most ${GROUP_RULES.adminHistoryLimit}).`,
  })
  groupReports!: AdminGroupReportItemDoc[];
}
