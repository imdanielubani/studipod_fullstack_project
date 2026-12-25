import { Module } from '@nestjs/common';
import { CloudflareR2Module } from '../../integrations/cloudflare-r2/cloudflare-r2.module';
import { ResourceRecords } from './resource-records.service';
import { ResourceSeedSync } from './resource-seed.sync';
import { ResourceUploadsService } from './resource-uploads.service';

/**
 * The Resource library's shared core: file uploads and checks, records and signed download
 * links, and the StudiPod team starter documents. The candidate routes are in the gateway;
 * the admin routes in AdminResourcesModule.
 */
@Module({
  imports: [CloudflareR2Module],
  providers: [ResourceRecords, ResourceUploadsService, ResourceSeedSync],
  exports: [ResourceRecords, ResourceUploadsService],
})
export class ResourcesModule {}
