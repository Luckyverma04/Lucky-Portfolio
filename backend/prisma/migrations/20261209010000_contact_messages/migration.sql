-- CreateTable
CREATE TABLE "contact_messages" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT,
    "visitorHash" TEXT,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "inquiryType" TEXT,
    "message" TEXT NOT NULL,
    "sourcePath" TEXT NOT NULL DEFAULT '/contact',
    "status" TEXT NOT NULL DEFAULT 'new',
    "ipHash" TEXT,
    "userAgent" TEXT,
    "deviceType" TEXT,
    "os" TEXT,
    "browser" TEXT,
    "country" TEXT,
    "city" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contact_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contact_messages_status_idx" ON "contact_messages"("status");
CREATE INDEX "contact_messages_createdAt_idx" ON "contact_messages"("createdAt");
CREATE INDEX "contact_messages_sessionId_idx" ON "contact_messages"("sessionId");

-- AddForeignKey
ALTER TABLE "contact_messages" ADD CONSTRAINT "contact_messages_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "visitor_sessions"("sessionId") ON DELETE SET NULL ON UPDATE CASCADE;
