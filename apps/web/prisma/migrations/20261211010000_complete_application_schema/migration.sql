BEGIN;

CREATE TYPE "WidgetRefreshMode" AS ENUM ('STATIC', 'SCHEDULED');

CREATE TABLE "Workspace" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WorkspaceMember" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'EDITOR',
    CONSTRAINT "WorkspaceMember_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WorkspaceMember_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WorkspaceMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "Form" ADD CONSTRAINT "Form_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Form" DROP COLUMN "isAnonymous";
ALTER TABLE "Response" ADD COLUMN "verifiedEmail" TEXT;

CREATE TABLE "EmailOtpChallenge" (
    "id" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EmailOtpChallenge_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DashboardWidget" (
    "id" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "componentType" TEXT NOT NULL,
    "querySpec" JSONB NOT NULL,
    "uiSpec" JSONB NOT NULL,
    "refreshMode" "WidgetRefreshMode" NOT NULL DEFAULT 'STATIC',
    "refreshIntervalSec" INTEGER,
    "cachedSnapshot" JSONB,
    "lastRefreshedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "position" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "DashboardWidget_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DashboardWidget_formId_fkey" FOREIGN KEY ("formId") REFERENCES "Form"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "ResponseAttachment" RENAME COLUMN "name" TO "fileName";
ALTER TABLE "ResponseAttachment"
    ADD COLUMN "fieldId" TEXT,
    ADD COLUMN "storageKey" TEXT,
    ADD COLUMN "mimeType" TEXT,
    ADD COLUMN "sizeBytes" INTEGER,
    ALTER COLUMN "content" DROP NOT NULL;

UPDATE "ResponseAttachment"
SET "fieldId" = COALESCE((
        SELECT answer.key FROM "Response" AS response
        CROSS JOIN LATERAL jsonb_each_text(
            CASE WHEN jsonb_typeof(response."answers") = 'object' THEN response."answers" ELSE '{}'::jsonb END
        ) AS answer
        WHERE response."id" = "ResponseAttachment"."responseId"
          AND answer.value = '/api/uploads/' || "ResponseAttachment"."id"
        LIMIT 1
    ), ''),
    "storageKey" = 'legacy/' || "id",
    "mimeType" = 'application/octet-stream',
    "sizeBytes" = octet_length("content");

ALTER TABLE "ResponseAttachment"
    ALTER COLUMN "fieldId" SET NOT NULL,
    ALTER COLUMN "storageKey" SET NOT NULL,
    ALTER COLUMN "mimeType" SET NOT NULL,
    ALTER COLUMN "sizeBytes" SET NOT NULL;

CREATE TABLE "LocalUpload" (
    "storageKey" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "content" BYTEA NOT NULL,
    CONSTRAINT "LocalUpload_pkey" PRIMARY KEY ("storageKey"),
    CONSTRAINT "LocalUpload_formId_fkey" FOREIGN KEY ("formId") REFERENCES "Form"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Workspace_slug_key" ON "Workspace"("slug");
CREATE UNIQUE INDEX "WorkspaceMember_workspaceId_userId_key" ON "WorkspaceMember"("workspaceId", "userId");
CREATE INDEX "EmailOtpChallenge_formId_email_idx" ON "EmailOtpChallenge"("formId", "email");
CREATE INDEX "DashboardWidget_formId_position_idx" ON "DashboardWidget"("formId", "position");
CREATE INDEX "Response_formId_submittedAt_idx" ON "Response"("formId", "submittedAt");
CREATE INDEX "LocalUpload_formId_idx" ON "LocalUpload"("formId");

CREATE SCHEMA "formly_legacy";
ALTER TABLE "AiConnection" SET SCHEMA "formly_legacy";
CREATE TABLE "formly_legacy"."AiPreference" (
    "userId" TEXT PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "provider" TEXT NOT NULL
);
INSERT INTO "formly_legacy"."AiPreference" ("userId", "provider")
SELECT "id", "preferredAiProvider" FROM "User" WHERE "preferredAiProvider" IS NOT NULL;
ALTER TABLE "User" DROP COLUMN "preferredAiProvider";

COMMIT;
