BEGIN;

-- CreateEnum
CREATE TYPE "OrderCompletionStatus" AS ENUM ('PENDING', 'COMPLETED');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "completedAt" TIMESTAMPTZ(3),
ADD COLUMN     "completionStatus" "OrderCompletionStatus" NOT NULL DEFAULT 'PENDING';

-- CreateTable
CREATE TABLE "AdminSession" (
    "tokenHash" CHAR(64) NOT NULL,
    "credentialFingerprint" CHAR(64) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AdminSession_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "AdminLoginThrottle" (
    "id" VARCHAR(32) NOT NULL,
    "windowStartedAt" TIMESTAMPTZ(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "blockedUntil" TIMESTAMPTZ(3),

    CONSTRAINT "AdminLoginThrottle_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdminSession_expiresAt_idx" ON "AdminSession"("expiresAt");

-- CreateIndex
CREATE INDEX "Order_createdAt_id_idx" ON "Order"("createdAt", "id");

-- SQL invariants that Prisma's schema language cannot express.
ALTER TABLE "Order"
  ADD CONSTRAINT "Order_completion_timestamp_check" CHECK (
    ("completionStatus" = 'COMPLETED') = ("completedAt" IS NOT NULL)
  );

ALTER TABLE "AdminSession"
  ADD CONSTRAINT "AdminSession_token_hash_format_check" CHECK ("tokenHash" ~ '^[0-9a-f]{64}$'),
  ADD CONSTRAINT "AdminSession_credential_fingerprint_format_check" CHECK ("credentialFingerprint" ~ '^[0-9a-f]{64}$'),
  ADD CONSTRAINT "AdminSession_expiry_check" CHECK ("expiresAt" > "createdAt");

ALTER TABLE "AdminLoginThrottle"
  ADD CONSTRAINT "AdminLoginThrottle_singleton_check" CHECK ("id" = 'admin-login'),
  ADD CONSTRAINT "AdminLoginThrottle_attempts_bounds_check" CHECK ("attempts" BETWEEN 0 AND 5),
  ADD CONSTRAINT "AdminLoginThrottle_block_window_check" CHECK (
    "blockedUntil" IS NULL OR "blockedUntil" > "windowStartedAt"
  );

COMMIT;
