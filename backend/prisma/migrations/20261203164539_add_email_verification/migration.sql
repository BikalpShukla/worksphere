CREATE TABLE "email_verification_tokens" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "consumedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "email_verification_tokens_pkey"
        PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "email_verification_tokens_email_key"
ON "email_verification_tokens"("email");
CREATE UNIQUE INDEX "email_verification_tokens_tokenHash_key"
ON "email_verification_tokens"("tokenHash");
CREATE INDEX "email_verification_tokens_expiresAt_idx"
ON "email_verification_tokens"("expiresAt");