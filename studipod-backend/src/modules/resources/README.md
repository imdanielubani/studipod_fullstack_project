# Resources

**Status:** built.

**Responsibility:** the Resource library. Study documents (PDF, Word .doc/.docx, PowerPoint .ppt/.pptx, up to 50 MB) for one exam or a whole exam category, from the StudiPod team and from candidates.

**Owns:** `resources`, `resource_uploads`, `resource_downloads`, `resource_downloaders`, `resource_reports`. Files live in the private R2 bucket (`R2_PRIVATE_BUCKET`) and are reached only through short-lived signed links.

## Pieces

- `resource-uploads.service.ts`: presigned PUT links bound to type and size, then a check of the stored bytes (size, and magic bytes: `%PDF`, OLE `D0CF11E0` with a Word or PowerPoint stream, OOXML zip whose `[Content_Types].xml` names the Word or PowerPoint main part). A file that fails is deleted.
- `resource-file.ts`: file type detection from ranged reads, download file names.
- `resource-records.service.ts`: exam or category scope, options, signed download links that save the file (`Content-Disposition: attachment`). A candidate download is recorded: the total on the resource, one row per download, and one row per person in `resource_downloaders` (unique downloaders).
- `resource-library.ts`: filters and sorting shared by the candidate and admin lists.
- `resource-seed.sync.ts`: on startup, adds the 10 StudiPod team documents from `prisma/seed-assets/resources/` (made by `prisma/seed/resources/generate-seed-resources.ts`) when missing. Skipped when private storage isn't set up.

## Routes

- Candidates: `src/gateway/resources` (`/v1/resources`). Anyone with a confirmed email adds resources; they are visible to everyone at once. A new candidate resource and every report raise an admin bell notice for holders of `resources.view`.
- Administrators: `src/modules/admin/resources` (`/v1/admin/resources`), `resources.view` and `resources.manage`. A StudiPod team resource queues the `resource-fanout` job (`ResourceFanout` in notifications), which tells candidates whose My exams include its exam (or any exam of its category) in batches of 500.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
