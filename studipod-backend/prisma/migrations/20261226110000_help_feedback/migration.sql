-- "Was this helpful?" under Help articles: one answer per candidate per article, which they
-- may change. A comment is only kept with a "no".
-- CreateTable
CREATE TABLE "help_article_feedback" (
    "id" UUID NOT NULL,
    "article_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "helpful" BOOLEAN NOT NULL,
    "comment" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "help_article_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "help_article_feedback_article_id_user_id_key" ON "help_article_feedback"("article_id", "user_id");

-- CreateIndex
CREATE INDEX "help_article_feedback_article_id_helpful_idx" ON "help_article_feedback"("article_id", "helpful");

-- CreateIndex
CREATE INDEX "help_article_feedback_article_id_updated_at_idx" ON "help_article_feedback"("article_id", "updated_at");

-- CreateIndex
CREATE INDEX "help_article_feedback_user_id_idx" ON "help_article_feedback"("user_id");

-- AddForeignKey
ALTER TABLE "help_article_feedback" ADD CONSTRAINT "help_article_feedback_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "help_articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "help_article_feedback" ADD CONSTRAINT "help_article_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
