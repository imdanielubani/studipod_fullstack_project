import { Module } from '@nestjs/common';
import { AdminBillingModule } from '../billing/admin-billing.module';
import { CloudflareR2Module } from '../../../integrations/cloudflare-r2/cloudflare-r2.module';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { CatalogueModule } from '../../catalogue/catalogue.module';
import { EmailModule } from '../../email/email.module';
import { UsersModule } from '../../users/users.module';
import { AdminModule } from '../admin.module';
import { AdminUserActionsService } from './admin-user-actions.service';
import { AdminUserProfileService } from './admin-user-profile.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';

/** Users › All users in the admin dashboard. */
@Module({
  imports: [
    AuthenticationModule,
    AdminModule,
    CatalogueModule,
    CloudflareR2Module,
    EmailModule,
    UsersModule,
    AdminBillingModule,
  ],
  controllers: [AdminUsersController],
  providers: [AdminUsersService, AdminUserProfileService, AdminUserActionsService],
})
export class AdminUsersModule {}
