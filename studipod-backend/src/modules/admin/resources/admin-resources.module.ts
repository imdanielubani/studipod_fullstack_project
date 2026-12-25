import { Module } from '@nestjs/common';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { ResourcesModule } from '../../resources/resources.module';
import { AdminModule } from '../admin.module';
import { AdminResourcesController } from './admin-resources.controller';
import { AdminResourcesService } from './admin-resources.service';

/** Content › Resource library in the admin dashboard. */
@Module({
  imports: [AuthenticationModule, AdminModule, ResourcesModule],
  controllers: [AdminResourcesController],
  providers: [AdminResourcesService],
})
export class AdminResourcesModule {}
