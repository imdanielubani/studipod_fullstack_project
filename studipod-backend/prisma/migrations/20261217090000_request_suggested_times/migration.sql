-- AlterTable
ALTER TABLE "connection_requests" ADD COLUMN     "suggested_times" JSONB NOT NULL DEFAULT '[]';

