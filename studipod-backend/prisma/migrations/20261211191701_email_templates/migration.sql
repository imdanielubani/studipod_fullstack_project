-- CreateEnum
CREATE TYPE "EmailAudience" AS ENUM ('CANDIDATE', 'STAFF');

-- CreateTable
CREATE TABLE "email_branding" (
    "audience" "EmailAudience" NOT NULL,
    "page_color" VARCHAR(7) NOT NULL,
    "header_color" VARCHAR(7) NOT NULL,
    "banner_color" VARCHAR(7) NOT NULL,
    "accent_color" VARCHAR(7) NOT NULL,
    "footer_color" VARCHAR(7) NOT NULL,
    "show_banner" BOOLEAN NOT NULL DEFAULT true,
    "logo_key" VARCHAR(255),
    "logo_width" INTEGER,
    "logo_height" INTEGER,
    "banner_key" VARCHAR(255),
    "contact_heading" VARCHAR(60) NOT NULL,
    "support_email" VARCHAR(254) NOT NULL,
    "phone_label" VARCHAR(40) NOT NULL,
    "phone" VARCHAR(30) NOT NULL,
    "button_label" VARCHAR(30) NOT NULL,
    "button_url" VARCHAR(500) NOT NULL,
    "socials" JSONB NOT NULL DEFAULT '[]',
    "footer_text" VARCHAR(300) NOT NULL,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "email_branding_pkey" PRIMARY KEY ("audience")
);

-- CreateTable
CREATE TABLE "email_template_overrides" (
    "key" VARCHAR(80) NOT NULL,
    "fields" JSONB NOT NULL,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "email_template_overrides_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "email_branding_updated_by_id_idx" ON "email_branding"("updated_by_id");

-- CreateIndex
CREATE INDEX "email_template_overrides_updated_by_id_idx" ON "email_template_overrides"("updated_by_id");

-- AddForeignKey
ALTER TABLE "email_branding" ADD CONSTRAINT "email_branding_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_template_overrides" ADD CONSTRAINT "email_template_overrides_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "administrators"("id") ON DELETE SET NULL ON UPDATE CASCADE;
