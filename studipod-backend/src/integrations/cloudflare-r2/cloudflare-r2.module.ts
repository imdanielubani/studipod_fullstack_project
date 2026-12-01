import { Module } from '@nestjs/common';
import { ObjectStorage } from './object-storage';

/** Cloudflare R2 object storage (S3-compatible). */
@Module({
  providers: [ObjectStorage],
  exports: [ObjectStorage],
})
export class CloudflareR2Module {}
