-- Help centre edited in the admin dashboard (Support › Help centre): topics, articles with a
-- draft and the published text candidates read, and a version for each publish. The topics
-- and articles StudiPod started with are added as published when the API starts
-- (HelpSeedSync).
-- CreateTable
CREATE TABLE "help_topics" (
    "id" UUID NOT NULL,
    "key" VARCHAR(60) NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "description" VARCHAR(200) NOT NULL DEFAULT '',
    "icon" VARCHAR(30) NOT NULL,
    "position" INTEGER NOT NULL,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "help_topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "help_articles" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "topic_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "is_listed" BOOLEAN NOT NULL DEFAULT true,
    "related_slugs" VARCHAR(80)[] DEFAULT ARRAY[]::VARCHAR(80)[],
    "draft_title" VARCHAR(120) NOT NULL,
    "draft_summary" VARCHAR(200) NOT NULL,
    "draft_body" TEXT NOT NULL,
    "draft_revision" INTEGER NOT NULL DEFAULT 1,
    "draft_updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "draft_updated_by_id" UUID,
    "draft_restored_from" INTEGER,
    "published_version" INTEGER,
    "published_title" VARCHAR(120),
    "published_summary" VARCHAR(200),
    "published_body" TEXT,
    "published_at" TIMESTAMPTZ(3),
    "published_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "help_articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "help_article_versions" (
    "id" UUID NOT NULL,
    "article_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "summary" VARCHAR(200) NOT NULL,
    "body" TEXT NOT NULL,
    "published_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_by_id" UUID,

    CONSTRAINT "help_article_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "help_topics_key_key" ON "help_topics"("key");

-- CreateIndex
CREATE INDEX "help_topics_position_idx" ON "help_topics"("position");

-- CreateIndex
CREATE UNIQUE INDEX "help_articles_slug_key" ON "help_articles"("slug");

-- CreateIndex
CREATE INDEX "help_articles_topic_id_position_idx" ON "help_articles"("topic_id", "position");

-- CreateIndex
CREATE INDEX "help_articles_draft_updated_by_id_idx" ON "help_articles"("draft_updated_by_id");

-- CreateIndex
CREATE INDEX "help_articles_published_by_id_idx" ON "help_articles"("published_by_id");

-- CreateIndex
CREATE INDEX "help_article_versions_published_by_id_idx" ON "help_article_versions"("published_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "help_article_versions_article_id_version_key" ON "help_article_versions"("article_id", "version");

-- AddForeignKey
ALTER TABLE "help_articles" ADD CONSTRAINT "help_articles_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "help_topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "help_articles" ADD CONSTRAINT "help_articles_draft_updated_by_id_fkey" FOREIGN KEY ("draft_updated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "help_articles" ADD CONSTRAINT "help_articles_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "help_article_versions" ADD CONSTRAINT "help_article_versions_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "help_articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "help_article_versions" ADD CONSTRAINT "help_article_versions_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- "helpcentre.manage" becomes "help.manage" (roles keep it), and every role that held it
-- also gets the new "help.view". The permission catalogue sync fills in the descriptions.
UPDATE "permissions" SET "key" = 'help.manage', "updated_at" = CURRENT_TIMESTAMP
WHERE "key" = 'helpcentre.manage'
  AND NOT EXISTS (SELECT 1 FROM "permissions" WHERE "key" = 'help.manage');

INSERT INTO "permissions" ("id", "key", "description", "created_at", "updated_at")
SELECT gen_random_uuid(), 'help.view', 'See help centre topics, articles and their drafts', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "permissions" WHERE "key" = 'help.view');

INSERT INTO "role_permissions" ("role_id", "permission_id", "created_at")
SELECT rp."role_id", v."id", CURRENT_TIMESTAMP
FROM "role_permissions" rp
JOIN "permissions" m ON m."id" = rp."permission_id" AND m."key" = 'help.manage'
CROSS JOIN "permissions" v
WHERE v."key" = 'help.view'
ON CONFLICT DO NOTHING;
