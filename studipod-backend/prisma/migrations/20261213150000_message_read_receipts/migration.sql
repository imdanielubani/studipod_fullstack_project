-- Messages: read receipts ("Seen"), shown only when both people have them on.
ALTER TABLE "users" ADD COLUMN "show_read_receipts" BOOLEAN NOT NULL DEFAULT true;
