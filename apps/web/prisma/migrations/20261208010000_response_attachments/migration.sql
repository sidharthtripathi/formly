CREATE TABLE "ResponseAttachment" (
    "id" TEXT NOT NULL,
    "responseId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "content" BYTEA NOT NULL,

    CONSTRAINT "ResponseAttachment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ResponseAttachment_responseId_idx" ON "ResponseAttachment"("responseId");

ALTER TABLE "ResponseAttachment" ADD CONSTRAINT "ResponseAttachment_responseId_fkey"
    FOREIGN KEY ("responseId") REFERENCES "Response"("id") ON DELETE CASCADE ON UPDATE CASCADE;
