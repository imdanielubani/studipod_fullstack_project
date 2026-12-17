import { ApiProperty } from '@nestjs/swagger';
import {
  CANT_CREATE_REASONS,
  GROUP_RULES,
  GROUP_ROLES,
  GROUP_VISIBILITIES,
  INVITE_SKIP_REASONS,
} from '../../../modules/groups/groups.constants';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-13T10:00:00.000Z';

export class GroupPersonDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Chidi Okafor' }) fullName!: string;
  @ApiProperty({ example: 'Chidi' }) firstName!: string;
  @ApiProperty({ example: 'CO' }) initials!: string;
  @ApiProperty({ type: String, nullable: true }) avatarUrl!: string | null;
}

export class GroupMemberDoc extends GroupPersonDoc {
  @ApiProperty({ enum: GROUP_ROLES, example: 'moderator' }) role!: string;
  @ApiProperty({ example: AT }) joinedAt!: string;
  @ApiProperty({ example: false }) isMe!: boolean;
}

class GroupExamDoc {
  @ApiProperty({ example: 'gb-final-frca' }) id!: string;
  @ApiProperty({ example: 'Final FRCA' }) name!: string;
}

export class GroupSummaryDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Final FRCA, Sep 2027' }) name!: string;
  @ApiProperty({ example: 'FF' }) initials!: string;
  @ApiProperty({ type: String, nullable: true, example: 'Weekly mocks and shared notes.' })
  description!: string | null;
  @ApiProperty({ type: GroupExamDoc, nullable: true }) exam!: GroupExamDoc | null;
  @ApiProperty({ enum: GROUP_VISIBILITIES, example: 'open' }) visibility!: string;
  @ApiProperty({
    enum: ['active', 'suspended'],
    example: 'active',
    description: 'Suspended by StudiPod: read-only; members can only leave (the admin can delete).',
  })
  status!: string;
  @ApiProperty({ example: 6 }) memberCount!: number;
  @ApiProperty({ example: GROUP_RULES.memberLimit }) memberLimit!: number;
  @ApiProperty({
    example: false,
    description: 'Members plus pending invitations reached the limit: nobody else can join.',
  })
  isFull!: boolean;
  @ApiProperty({
    enum: GROUP_ROLES,
    nullable: true,
    example: 'member',
    description: 'The candidate’s role; null when they aren’t a member.',
  })
  myRole!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    example: ID,
    description: 'The group chat in Messages (`kind: "group"`); null when they aren’t a member.',
  })
  conversationId!: string | null;
  @ApiProperty({ example: AT }) createdAt!: string;
}

class PendingInvitationDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ type: GroupPersonDoc }) invitee!: GroupPersonDoc;
  @ApiProperty({ type: GroupPersonDoc, nullable: true }) invitedBy!: GroupPersonDoc | null;
  @ApiProperty({ example: AT }) createdAt!: string;
}

class GroupAbilitiesDoc {
  @ApiProperty({ description: 'Change the name, about, exam and visibility.' }) edit!: boolean;
  @ApiProperty() delete!: boolean;
  @ApiProperty() invite!: boolean;
  @ApiProperty({ description: 'Moderators remove plain members only.' }) removeMembers!: boolean;
  @ApiProperty() changeRoles!: boolean;
  @ApiProperty() transfer!: boolean;
  @ApiProperty({
    description:
      'An active open group with room, the candidate under 50 groups and not removed from it.',
  })
  join!: boolean;
  @ApiProperty() leave!: boolean;
  @ApiProperty({ description: 'Write in the group chat.' }) write!: boolean;
}

export class GroupDetailDoc extends GroupSummaryDoc {
  @ApiProperty({ type: GroupPersonDoc, nullable: true }) owner!: GroupPersonDoc | null;
  @ApiProperty({
    type: [GroupMemberDoc],
    description:
      'The admin first, then moderators, then members, each by when they joined. Members only: empty for anyone else, who see `owner` (the admin) and `memberCount` instead.',
  })
  members!: GroupMemberDoc[];
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The candidate’s own pending invitation to this group (accept or decline it).',
  })
  myInvitationId!: string | null;
  @ApiProperty({
    type: [PendingInvitationDoc],
    description:
      'Invitations waiting for an answer. The admin and moderators only; empty otherwise.',
  })
  pendingInvitations!: PendingInvitationDoc[];
  @ApiProperty({ type: GroupAbilitiesDoc, description: 'What the candidate can do here.' })
  can!: GroupAbilitiesDoc;
}

export class MyGroupsDoc {
  @ApiProperty({ type: [GroupSummaryDoc] }) items!: GroupSummaryDoc[];
  @ApiProperty({ example: true }) canCreate!: boolean;
  @ApiProperty({
    enum: CANT_CREATE_REASONS,
    nullable: true,
    example: null,
    description:
      'Why not, checked in this order: `emailNotVerified`, `planRequired` (Plus), `groupLimit` (they’re already the admin of 10).',
  })
  cantCreateReason!: string | null;
  @ApiProperty({ example: 1 }) ownedCount!: number;
  @ApiProperty({ example: GROUP_RULES.maxOwnedGroups }) ownedLimit!: number;
  @ApiProperty({ example: 2, description: 'Invitations waiting for the candidate’s answer.' })
  invitationsCount!: number;
}

export class DiscoverGroupsDoc {
  @ApiProperty({
    type: [GroupSummaryDoc],
    description:
      'Groups the candidate isn’t in have `myRole: null`. With `includeJoined=true`, the ones they are in come first with their `myRole` (`owner` for the admin, `moderator` or `member`) and `conversationId`.',
  })
  items!: GroupSummaryDoc[];
  @ApiProperty({
    example: 14,
    description: 'Every group in the list, their own included with `includeJoined=true`.',
  })
  total!: number;
  @ApiProperty({ example: 1 }) page!: number;
  @ApiProperty({ example: GROUP_RULES.discoverPageSize }) pageSize!: number;
}

export class GroupInvitationDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ type: GroupSummaryDoc }) group!: GroupSummaryDoc;
  @ApiProperty({ type: GroupPersonDoc, nullable: true }) invitedBy!: GroupPersonDoc | null;
  @ApiProperty({ example: AT }) createdAt!: string;
}

export class GroupInvitationListDoc {
  @ApiProperty({ type: [GroupInvitationDoc] }) items!: GroupInvitationDoc[];
}

class InvitedDoc {
  @ApiProperty({ example: ID }) invitationId!: string;
  @ApiProperty({ example: ID }) userId!: string;
}

class SkippedDoc {
  @ApiProperty({ example: ID }) userId!: string;
  @ApiProperty({
    enum: INVITE_SKIP_REASONS,
    example: 'notPartner',
    description:
      '`unavailable` covers a block either way and an account that isn’t active or confirmed.',
  })
  reason!: string;
}

export class InviteResultDoc {
  @ApiProperty({ type: [InvitedDoc] }) invited!: InvitedDoc[];
  @ApiProperty({ type: [SkippedDoc] }) skipped!: SkippedDoc[];
}
