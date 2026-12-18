-- CreateTable
CREATE TABLE "PublishAttempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "contentId" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "imageUrl" TEXT,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "errorCode" INTEGER,
    "externalId" TEXT,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    CONSTRAINT "PublishAttempt_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "PublishAttempt_contentId_startedAt_idx" ON "PublishAttempt"("contentId", "startedAt");

-- Added by hand, because Prisma can't express it:
-- only one attempt per content can be open, so a double click can't post twice.
CREATE UNIQUE INDEX "PublishAttempt_one_open_per_content" ON "PublishAttempt"("contentId") WHERE "state" IN ('PENDING', 'UNKNOWN');
