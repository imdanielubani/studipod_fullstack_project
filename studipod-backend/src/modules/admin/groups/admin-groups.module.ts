import { Module } from '@nestjs/common';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { CatalogueModule } from '../../catalogue/catalogue.module';
import { NotificationsModule } from '../../notifications/notifications.module';
import { AdminModule } from '../admin.module';
import { AdminGroupsController } from './admin-groups.controller';
import { AdminGroupsService } from './admin-groups.service';

/** Sidebar › Groups in the admin dashboard: study groups, their members, reports and history. */
@Module({
  imports: [AuthenticationModule, AdminModule, CatalogueModule, NotificationsModule],
  controllers: [AdminGroupsController],
  providers: [AdminGroupsService],
})
export class AdminGroupsModule {}
