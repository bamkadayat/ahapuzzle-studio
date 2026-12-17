-- DropIndex
DROP INDEX "LoginAttempt_clientKey_createdAt_idx";

-- DropIndex
DROP INDEX "LoginAttempt_createdAt_idx";

-- CreateTable
CREATE TABLE "LoginLock" (
    "emailKey" TEXT NOT NULL PRIMARY KEY,
    "failures" INTEGER NOT NULL,
    "lastFailedAt" DATETIME NOT NULL,
    "lockedUntil" DATETIME
);

-- CreateIndex
CREATE INDEX "LoginLock_lastFailedAt_idx" ON "LoginLock"("lastFailedAt");

-- CreateIndex
CREATE INDEX "LoginAttempt_createdAt_clientKey_idx" ON "LoginAttempt"("createdAt", "clientKey");

-- CreateIndex
CREATE INDEX "LoginAttempt_clientKey_idx" ON "LoginAttempt"("clientKey");

