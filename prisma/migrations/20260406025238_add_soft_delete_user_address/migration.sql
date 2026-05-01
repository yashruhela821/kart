-- AlterTable
ALTER TABLE "cards" ADD COLUMN     "deletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "cards_deletedAt_idx" ON "cards"("deletedAt");
