/*
  Warnings:

  - You are about to drop the `admin_password_history` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "admin_password_history" DROP CONSTRAINT "admin_password_history_administrator_id_fkey";

-- DropTable
DROP TABLE "admin_password_history";
