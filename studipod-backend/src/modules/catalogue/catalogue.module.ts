import { Module } from '@nestjs/common';
import { CatalogueRequestsService } from './catalogue-requests.service';
import { CatalogueStore } from './catalogue-store.service';
import { CatalogueUsageService } from './catalogue-usage.service';

/** The onboarding catalogue (exams, professions, levels, languages, regions), shared by the webapp gateway and the admin APIs. */
@Module({
  providers: [CatalogueStore, CatalogueUsageService, CatalogueRequestsService],
  exports: [CatalogueStore, CatalogueUsageService, CatalogueRequestsService],
})
export class CatalogueModule {}
