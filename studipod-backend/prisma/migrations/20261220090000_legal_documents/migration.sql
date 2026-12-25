-- Legal documents edited in the admin dashboard: a draft per document, published versions
-- that never change, and the emailed-code step for publishing. The texts StudiPod starts
-- with are added as version 1 when the API starts (LegalSeedSync).

-- CreateTable
CREATE TABLE "legal_documents" (
    "key" VARCHAR(40) NOT NULL,
    "draft_title" VARCHAR(120) NOT NULL,
    "draft_body" TEXT NOT NULL,
    "draft_revision" INTEGER NOT NULL DEFAULT 1,
    "draft_updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "draft_updated_by_id" UUID,
    "draft_restored_from" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "legal_documents_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "legal_document_versions" (
    "id" UUID NOT NULL,
    "document_key" VARCHAR(40) NOT NULL,
    "version" INTEGER NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" TEXT NOT NULL,
    "note" VARCHAR(500),
    "restored_from" INTEGER,
    "users_notified" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_by_id" UUID,

    CONSTRAINT "legal_document_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legal_challenges" (
    "id" UUID NOT NULL,
    "administrator_id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "code_digest" VARCHAR(128) NOT NULL,
    "code_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "resend_available_at" TIMESTAMPTZ(3) NOT NULL,
    "resend_count" SMALLINT NOT NULL DEFAULT 0,
    "attempts_remaining" SMALLINT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "consumed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "legal_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "legal_documents_draft_updated_by_id_idx" ON "legal_documents"("draft_updated_by_id");

-- CreateIndex
CREATE INDEX "legal_document_versions_published_by_id_idx" ON "legal_document_versions"("published_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "legal_document_versions_document_key_version_key" ON "legal_document_versions"("document_key", "version");

-- CreateIndex
CREATE INDEX "legal_challenges_administrator_id_consumed_at_idx" ON "legal_challenges"("administrator_id", "consumed_at");

-- AddForeignKey
ALTER TABLE "legal_documents" ADD CONSTRAINT "legal_documents_draft_updated_by_id_fkey" FOREIGN KEY ("draft_updated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legal_document_versions" ADD CONSTRAINT "legal_document_versions_document_key_fkey" FOREIGN KEY ("document_key") REFERENCES "legal_documents"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legal_document_versions" ADD CONSTRAINT "legal_document_versions_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legal_challenges" ADD CONSTRAINT "legal_challenges_administrator_id_fkey" FOREIGN KEY ("administrator_id") REFERENCES "administrators"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A published version's text never changes. Only published_by_id may change (set to NULL
-- when an administrator is deleted).
CREATE FUNCTION legal_document_versions_immutable() RETURNS trigger AS $$
BEGIN
  IF NEW.document_key IS DISTINCT FROM OLD.document_key
    OR NEW.version IS DISTINCT FROM OLD.version
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.body IS DISTINCT FROM OLD.body
    OR NEW.note IS DISTINCT FROM OLD.note
    OR NEW.restored_from IS DISTINCT FROM OLD.restored_from
    OR NEW.users_notified IS DISTINCT FROM OLD.users_notified
    OR NEW.published_at IS DISTINCT FROM OLD.published_at THEN
    RAISE EXCEPTION 'legal document versions cannot be changed';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER legal_document_versions_immutable
  BEFORE UPDATE ON legal_document_versions
  FOR EACH ROW EXECUTE FUNCTION legal_document_versions_immutable();
