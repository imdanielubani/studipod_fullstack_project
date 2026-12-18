-- Videos the browser sends straight to the private bucket (presigned PUT), before they are
-- finished into feed_uploads.

-- CreateTable
CREATE TABLE "feed_direct_uploads" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "file_key" VARCHAR(255) NOT NULL,
    "content_type" VARCHAR(60) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_direct_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "feed_direct_uploads_owner_id_created_at_idx" ON "feed_direct_uploads"("owner_id", "created_at");

-- AddForeignKey
ALTER TABLE "feed_direct_uploads" ADD CONSTRAINT "feed_direct_uploads_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
