import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  AdminAdministratorActionsService,
  type InvitePayload,
  type RolePayload,
  type StatusPayload,
  type TeamChangeResult,
} from '../administrators/admin-administrator-actions.service';
import {
  AdminRolesService,
  type DeleteRolePayload,
  type UpdateRolePayload,
} from '../roles/admin-roles.service';
import {
  AdminTeamChallengesService,
  type TeamChallengeView,
} from './admin-team-challenges.service';
import { permissionNotHeld } from './admin-team.errors';

const NEEDS = ['admins.view', 'admins.manage'] as const;

/** The emailed-code step of every change in Admin users and Roles & permissions. */
@Injectable()
export class AdminTeamConfirmService {
  constructor(
    private readonly challenges: AdminTeamChallengesService,
    private readonly administrators: AdminAdministratorActionsService,
    private readonly roles: AdminRolesService,
  ) {}

  /** Checks the code, then makes the change. Permissions and guard rails are checked again. */
  async confirm(
    admin: AuthenticatedAdministrator,
    challengeId: string,
    code: string,
    context: RequestContext,
  ): Promise<TeamChangeResult> {
    const challenge = await this.challenges.verify(admin, challengeId, code, context);
    const missing = NEEDS.filter((key) => !admin.permissions.includes(key));
    if (missing.length > 0) throw permissionNotHeld(missing);
    const payload = challenge.payload as unknown;
    switch (challenge.purpose) {
      case 'INVITE':
        return this.administrators.confirmedInvite(admin, payload as InvitePayload, context);
      case 'CHANGE_ROLE':
        return this.administrators.confirmedChangeRole(admin, payload as RolePayload, context);
      case 'SUSPEND':
      case 'REACTIVATE':
      case 'REMOVE':
        return this.administrators.confirmedStatusChange(admin, payload as StatusPayload, context);
      case 'UPDATE_ROLE':
        return this.roles.confirmedUpdate(admin, payload as UpdateRolePayload, context);
      case 'DELETE_ROLE':
        return this.roles.confirmedDelete(admin, payload as DeleteRolePayload, context);
    }
  }

  resend(admin: AuthenticatedAdministrator, challengeId: string): Promise<TeamChallengeView> {
    return this.challenges.resend(admin, challengeId);
  }
}
