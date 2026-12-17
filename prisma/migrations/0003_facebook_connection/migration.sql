-- CreateTable
CREATE TABLE "OAuthState" (
    "stateHash" TEXT NOT NULL PRIMARY KEY,
    "sessionHash" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    CONSTRAINT "OAuthState_sessionHash_fkey" FOREIGN KEY ("sessionHash") REFERENCES "Session" ("tokenHash") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
-- The CHECK is added by hand, because Prisma can't express it: only one connection can exist.
CREATE TABLE "FacebookConnection" (
    "id" INTEGER NOT NULL CHECK ("id" = 1) PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "userId" TEXT NOT NULL,
    "userToken" TEXT,
    "userTokenUntil" DATETIME,
    "pageId" TEXT,
    "pageName" TEXT,
    "pageToken" TEXT,
    "expiresAt" DATETIME,
    "needsReconnect" BOOLEAN NOT NULL DEFAULT false,
    "checkedAt" DATETIME,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE INDEX "OAuthState_sessionHash_idx" ON "OAuthState"("sessionHash");

