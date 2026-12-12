BEGIN;

ALTER TYPE "Plan" RENAME TO "PlanTier";
ALTER TYPE "PlanTier" RENAME VALUE 'free' TO 'FREE';
ALTER TYPE "PlanTier" RENAME VALUE 'pro' TO 'PRO';

ALTER TABLE "User" RENAME COLUMN "aiCreditsUsed" TO "aiActionsThisMonth";
ALTER TABLE "User" RENAME COLUMN "aiCreditsResetAt" TO "aiUsageResetAt";
ALTER TABLE "User" ADD COLUMN "monthlyAiSoftCap" INTEGER NOT NULL DEFAULT 500;

CREATE UNIQUE INDEX "User_stripeCustomerId_key" ON "User"("stripeCustomerId");

CREATE TYPE "FormAccessMode" AS ENUM ('ANONYMOUS', 'EMAIL_OTP', 'AUTHENTICATED');

ALTER TABLE "Form"
    ADD COLUMN "accessMode" "FormAccessMode" NOT NULL DEFAULT 'ANONYMOUS',
    ADD COLUMN "domainProfile" JSONB,
    ADD COLUMN "workspaceId" TEXT;

-- Preserve sign-in requirements on forms that were already created.
UPDATE "Form" SET "accessMode" = 'AUTHENTICATED' WHERE NOT "isAnonymous";

COMMIT;
