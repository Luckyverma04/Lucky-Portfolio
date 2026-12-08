-- AlterTable
ALTER TABLE "contact_messages" ADD COLUMN "isOwnerTest" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "contact_messages_isOwnerTest_idx" ON "contact_messages"("isOwnerTest");
