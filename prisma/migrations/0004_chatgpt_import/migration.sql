-- CreateTable
CREATE TABLE "ReelScript" (
    "contentId" TEXT NOT NULL PRIMARY KEY,
    "hook" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "ReelScript_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReelScene" (
    "contentId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "narration" TEXT NOT NULL DEFAULT '',
    "onScreenText" TEXT NOT NULL DEFAULT '',
    "visual" TEXT NOT NULL DEFAULT '',
    "seconds" REAL,

    PRIMARY KEY ("contentId", "position"),
    CONSTRAINT "ReelScene_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "ReelScript" ("contentId") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ContentImport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "importKey" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "formatVersion" INTEGER NOT NULL,
    "original" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "contentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContentImport_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- Written by hand. Prisma would rebuild both tables; adding columns is simpler
-- and leaves every existing row as it is.
ALTER TABLE "Content" ADD COLUMN "format" TEXT NOT NULL DEFAULT 'POST';
ALTER TABLE "Content" ADD COLUMN "language" TEXT NOT NULL DEFAULT 'EN';
ALTER TABLE "Content" ADD COLUMN "origin" TEXT NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "Content" ADD COLUMN "fingerprint" TEXT;
ALTER TABLE "MediaAsset" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'IMAGE';
ALTER TABLE "MediaAsset" ADD COLUMN "durationMs" INTEGER;

-- CreateIndex
CREATE INDEX "Content_fingerprint_idx" ON "Content"("fingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "ContentImport_contentId_key" ON "ContentImport"("contentId");

-- CreateIndex
CREATE INDEX "ContentImport_fingerprint_idx" ON "ContentImport"("fingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "ContentImport_importKey_position_key" ON "ContentImport"("importKey", "position");

