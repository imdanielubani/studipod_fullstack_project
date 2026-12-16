import { Module } from '@nestjs/common';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { CatalogueModule } from '../../catalogue/catalogue.module';
import { EmailModule } from '../../email/email.module';
import { NotificationsModule } from '../../notifications/notifications.module';
import { AdminModule } from '../admin.module';
import { AdminCatalogueListsService } from './admin-catalogue-lists.service';
import { AdminCatalogueRequestsService } from './admin-catalogue-requests.service';
import { AdminCatalogueTaxonomyService } from './admin-catalogue-taxonomy.service';
import { AdminCatalogueController } from './admin-catalogue.controller';
import { AdminCatalogueImportsController } from './imports/admin-catalogue-imports.controller';
import { AdminCatalogueImportsService } from './imports/admin-catalogue-imports.service';

/** Admin dashboard › Examinations: exam catalogue, professions & levels, taxonomy, requests, imports. */
@Module({
  imports: [AuthenticationModule, AdminModule, CatalogueModule, EmailModule, NotificationsModule],
  controllers: [AdminCatalogueImportsController, AdminCatalogueController],
  providers: [
    AdminCatalogueListsService,
    AdminCatalogueTaxonomyService,
    AdminCatalogueRequestsService,
    AdminCatalogueImportsService,
  ],
})
export class AdminCatalogueModule {}
