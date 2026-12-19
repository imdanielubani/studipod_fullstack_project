import { ApiProperty } from '@nestjs/swagger';
import { ADMINISTRATOR_STATUSES } from '../admin-team.constants';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const AT = '2026-12-19T10:00:00.000Z';

export class TeamChallengeDoc {
  @ApiProperty({ example: ID }) challengeId!: string;
  @ApiProperty({ example: 'a••••@studipod.com', description: 'Your own email, masked.' })
  maskedEmail!: string;
  @ApiProperty({ example: AT, description: 'The code lasts 10 minutes.' })
  codeExpiresAt!: string;
  @ApiProperty({ example: AT, description: 'A new code can be asked for after a minute.' })
  resendAvailableAt!: string;
}

export class TeamChangeResultDoc {
  @ApiProperty({
    enum: [
      'invite',
      'change_role',
      'suspend',
      'reactivate',
      'remove',
      'update_role',
      'delete_role',
    ],
  })
  purpose!: string;
  @ApiProperty({ type: String, nullable: true, example: ID }) administratorId!: string | null;
  @ApiProperty({ type: String, nullable: true, example: ID }) roleId!: string | null;
}

class AdministratorRoleDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'super-admin' }) key!: string;
  @ApiProperty({ example: 'Super Admin' }) name!: string;
  @ApiProperty({ description: 'Built in: read-only.' }) isSystem!: boolean;
}

class InviteDoc {
  @ApiProperty({ example: AT, description: 'When the newest invitation link stops working.' })
  expiresAt!: string;
  @ApiProperty() expired!: boolean;
}

export class AdministratorRowDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Grace Hopper' }) fullName!: string;
  @ApiProperty({ example: 'GH' }) initials!: string;
  @ApiProperty({ example: 'grace.hopper@studipod.com' }) email!: string;
  @ApiProperty({ type: String, nullable: true }) photoUrl!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Support lead' }) jobTitle!: string | null;
  @ApiProperty({
    enum: ADMINISTRATOR_STATUSES,
    description:
      'invited: hasn’t set a password yet. no_role: can sign in but has no role (asked for access).',
  })
  status!: string;
  @ApiProperty({ type: [AdministratorRoleDoc] }) roles!: AdministratorRoleDoc[];
  @ApiProperty({ type: InviteDoc, nullable: true, description: 'Only while invited.' })
  invite!: InviteDoc | null;
  @ApiProperty({ type: String, nullable: true, example: AT }) lastSignInAt!: string | null;
  @ApiProperty({ type: String, nullable: true, example: AT }) lastActiveAt!: string | null;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ description: 'This is the signed-in administrator.' }) isYou!: boolean;
}

class AdministratorCountsDoc {
  @ApiProperty() all!: number;
  @ApiProperty() active!: number;
  @ApiProperty() invited!: number;
  @ApiProperty() suspended!: number;
  @ApiProperty() noRole!: number;
}

export class AdministratorPageDoc {
  @ApiProperty({ type: [AdministratorRowDoc] }) items!: AdministratorRowDoc[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
  @ApiProperty({ type: AdministratorCountsDoc, description: 'Per status, with q and roleId.' })
  counts!: AdministratorCountsDoc;
}

class PersonRefDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Ada Lovelace' }) fullName!: string;
}

class SessionDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ type: String, nullable: true, example: 'Chrome on Windows' })
  device!: string | null;
  @ApiProperty({ type: String, nullable: true }) ipAddress!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'Lagos, NG' }) location!: string | null;
  @ApiProperty({ example: AT }) createdAt!: string;
  @ApiProperty({ example: AT }) lastUsedAt!: string;
}

class ActivityDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'Signed in from Lagos, NG' }) summary!: string;
  @ApiProperty({ enum: ['success', 'failure'] }) outcome!: string;
  @ApiProperty({ example: AT }) createdAt!: string;
}

class AdministratorActionsDoc {
  @ApiProperty() changeRole!: boolean;
  @ApiProperty() suspend!: boolean;
  @ApiProperty() reactivate!: boolean;
  @ApiProperty() remove!: boolean;
  @ApiProperty() resendInvite!: boolean;
  @ApiProperty() revokeInvite!: boolean;
}

export class AdministratorDetailDoc extends AdministratorRowDoc {
  @ApiProperty({ type: [String], example: ['dashboard.view', 'users.view'] })
  permissions!: string[];
  @ApiProperty({ type: PersonRefDoc, nullable: true }) invitedBy!: PersonRefDoc | null;
  @ApiProperty({ type: String, nullable: true }) suspendedAt!: string | null;
  @ApiProperty({ type: String, nullable: true }) suspendedReason!: string | null;
  @ApiProperty({ description: 'They asked a Super Admin for access and are waiting.' })
  accessRequested!: boolean;
  @ApiProperty({ type: [SessionDoc], description: 'Browsers signed in now.' })
  sessions!: SessionDoc[];
  @ApiProperty({ type: [ActivityDoc], description: 'Their latest 10 audit log events.' })
  recentActivity!: ActivityDoc[];
  @ApiProperty({
    type: AdministratorActionsDoc,
    description: 'What you may do to them now, after the guard rails.',
  })
  can!: AdministratorActionsDoc;
}

export class RoleRowDoc {
  @ApiProperty({ example: ID }) id!: string;
  @ApiProperty({ example: 'clinical-content-lead' }) key!: string;
  @ApiProperty({ example: 'Clinical Content Lead' }) name!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty() isSystem!: boolean;
  @ApiProperty({ example: 3 }) memberCount!: number;
  @ApiProperty({ example: 8 }) permissionCount!: number;
  @ApiProperty({ example: 2 }) sensitivePermissionCount!: number;
  @ApiProperty({ example: AT }) updatedAt!: string;
  @ApiProperty({ description: 'You hold this role (you can’t edit it).' }) isYours!: boolean;
}

export class RolePageDoc {
  @ApiProperty({ type: [RoleRowDoc] }) items!: RoleRowDoc[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty({ example: 20 }) pageSize!: number;
}

class RoleActionsDoc {
  @ApiProperty() edit!: boolean;
  @ApiProperty() delete!: boolean;
}

export class RoleDetailDoc extends RoleRowDoc {
  @ApiProperty({ type: [String] }) permissions!: string[];
  @ApiProperty({ type: RoleActionsDoc }) can!: RoleActionsDoc;
}

class CataloguePermissionDoc {
  @ApiProperty({ example: 'users.view' }) key!: string;
  @ApiProperty({ example: 'See candidate accounts' }) description!: string;
  @ApiProperty({ description: 'Changes data or shows security information.' }) sensitive!: boolean;
}

class CatalogueGroupDoc {
  @ApiProperty({ example: 'users' }) key!: string;
  @ApiProperty({ example: 'Users' }) label!: string;
  @ApiProperty({ type: [CataloguePermissionDoc] }) permissions!: CataloguePermissionDoc[];
}

export class PermissionCatalogueDoc {
  @ApiProperty({ type: [CatalogueGroupDoc], description: 'In sidebar order.' })
  groups!: CatalogueGroupDoc[];
  @ApiProperty() total!: number;
}

export class InvitationDoc {
  @ApiProperty({ example: 'grace.hopper@studipod.com' }) email!: string;
  @ApiProperty({ example: 'Grace' }) firstName!: string;
  @ApiProperty({ example: 'Hopper' }) lastName!: string;
  @ApiProperty({ type: [String], example: ['Support Agent'] }) roles!: string[];
  @ApiProperty({ type: String, nullable: true, example: 'Ada Lovelace' })
  invitedBy!: string | null;
  @ApiProperty({ example: AT }) expiresAt!: string;
}
