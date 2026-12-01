# File storage

**Status:** profile photo processing implemented (`profile-photo.ts`); signed upload and download URLs not started.

The R2 client lives in `src/integrations/cloudflare-r2/object-storage.ts`. Locally it talks to the S3Mock `storage` container from `docker-compose.yml`.

**Responsibility:** Signed upload and download URLs, upload validation, and image processing.

**Will own:** File metadata. Binary data is stored in Cloudflare R2 only.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
