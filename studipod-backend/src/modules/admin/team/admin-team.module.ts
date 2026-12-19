import { Module } from '@nestjs/common';
import { CloudflareR2Module } from '../../../integrations/cloudflare-r2/cloudflare-r2.module';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { EmailModule } from '../../email/email.module';
import { AdminModule } from '../admin.module';
import { AdminAdministratorActionsService } from '../administrators/admin-administrator-actions.service';
import { AdminAdministratorsController } from '../administrators/admin-administrators.controller';
import { AdminAdministratorsService } from '../administrators/admin-administrators.service';
import { AdminInvitationsController } from '../administrators/admin-invitations.controller';
import { AdminInvitationsService } from '../administrators/admin-invitations.service';
import { AdminRolesController } from '../roles/admin-roles.controller';
import { AdminRolesService } from '../roles/admin-roles.service';
import { AdminTeamChallengesController } from './admin-team-challenges.controller';
import { AdminTeamChallengesService } from './admin-team-challenges.service';
import { AdminTeamConfirmService } from './admin-team-confirm.service';

/** Admin & Security › Admin users and Roles & permissions, and accepting an invitation. */
@Module({
  imports: [AuthenticationModule, AdminModule, EmailModule, CloudflareR2Module],
  controllers: [
    AdminAdministratorsController,
    AdminRolesController,
    AdminTeamChallengesController,
    AdminInvitationsController,
  ],
  providers: [
    AdminAdministratorsService,
    AdminAdministratorActionsService,
    AdminRolesService,
    AdminTeamChallengesService,
    AdminTeamConfirmService,
    AdminInvitationsService,
  ],
})
export class AdminTeamModule {}
