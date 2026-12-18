-- Profile collections: named sets of a candidate's own posts and reels.

-- CreateTable
CREATE TABLE "feed_collections" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "title" CITEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "feed_collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_collection_posts" (
    "collection_id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "added_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_collection_posts_pkey" PRIMARY KEY ("collection_id","post_id")
);

-- CreateIndex
CREATE INDEX "feed_collections_owner_id_created_at_idx" ON "feed_collections"("owner_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "feed_collections_owner_id_title_key" ON "feed_collections"("owner_id", "title");

-- CreateIndex
CREATE INDEX "feed_collection_posts_collection_id_position_idx" ON "feed_collection_posts"("collection_id", "position");

-- CreateIndex
CREATE INDEX "feed_collection_posts_post_id_idx" ON "feed_collection_posts"("post_id");

-- AddForeignKey
ALTER TABLE "feed_collections" ADD CONSTRAINT "feed_collections_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_collection_posts" ADD CONSTRAINT "feed_collection_posts_collection_id_fkey" FOREIGN KEY ("collection_id") REFERENCES "feed_collections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_collection_posts" ADD CONSTRAINT "feed_collection_posts_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Titles are 1 to 40 characters.
ALTER TABLE "feed_collections" ADD CONSTRAINT "feed_collections_title_length" CHECK (char_length("title") BETWEEN 1 AND 40);
