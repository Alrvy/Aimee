CREATE TABLE "PrivateFile" (
 "id" TEXT PRIMARY KEY,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
 "kind" TEXT NOT NULL,"ownerId" TEXT NOT NULL,"title" TEXT NOT NULL,"mime" TEXT NOT NULL,"bytes" BYTEA NOT NULL
);
CREATE INDEX "PrivateFile_kind_ownerId_idx" ON "PrivateFile" ("kind","ownerId");
CREATE TABLE "StaffProfile" (
 "id" TEXT PRIMARY KEY, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
 "userId" TEXT NOT NULL UNIQUE REFERENCES "User"(id),"contract" TEXT NOT NULL,"availability" TEXT NOT NULL
);
