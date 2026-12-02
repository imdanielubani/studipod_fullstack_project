import { Module } from '@nestjs/common';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { CatalogueModule } from '../../catalogue/catalogue.module';
import { EmailModule } from '../../email/email.module';
import { AdminModule } from '../admin.module';
import { AdminCatalogueListsService } from './admin-catalogue-lists.service';
import { AdminCatalogueRequestsService } from './admin-catalogue-requests.service';
import { AdminCatalogueTaxonomyService } from './admin-catalogue-taxonomy.service';
import { AdminCatalogueController } from './admin-catalogue.controller';

/** Admin dashboard › Examinations: exam catalogue, professions & levels, taxonomy, requests. */
@Module({
  imports: [AuthenticationModule, AdminModule, CatalogueModule, EmailModule],
  controllers: [AdminCatalogueController],
  providers: [
    AdminCatalogueListsService,
    AdminCatalogueTaxonomyService,
    AdminCatalogueRequestsService,
  ],
})
export class AdminCatalogueModule {}
