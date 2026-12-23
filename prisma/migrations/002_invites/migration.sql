CREATE TABLE "Access" (
 "digest" TEXT PRIMARY KEY, "workspace" TEXT NOT NULL, "member" TEXT NOT NULL,
 "scope" TEXT NOT NULL, "generation" INTEGER NOT NULL, "issued" INTEGER NOT NULL,
 "expires" TIMESTAMP(3) NOT NULL, "invitation" BOOLEAN NOT NULL
);
CREATE INDEX "Access_workspace_member_idx" ON "Access" ("workspace","member");