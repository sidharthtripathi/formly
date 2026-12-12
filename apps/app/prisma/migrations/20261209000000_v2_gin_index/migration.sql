-- CreateIndex: GIN index on Response.answers for fast JSONB analytics queries
CREATE INDEX IF NOT EXISTS "Response_answers_gin_idx" ON "Response" USING GIN ("answers");
