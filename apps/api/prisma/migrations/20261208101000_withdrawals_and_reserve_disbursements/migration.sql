ALTER TYPE "WalletTransactionType" ADD VALUE 'WITHDRAWAL_HOLD';
ALTER TYPE "WalletTransactionType" ADD VALUE 'WITHDRAWAL_REFUND';
ALTER TYPE "WalletTransactionType" ADD VALUE 'RESERVE_DISBURSEMENT';
ALTER TYPE "WalletTransactionType" ADD VALUE 'FULFILLMENT_DISBURSEMENT';

CREATE TYPE "WithdrawalStatus" AS ENUM ('PENDING', 'APPROVED', 'PAID', 'REJECTED');

CREATE TABLE "WithdrawalRequest" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "walletId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "iban" VARCHAR(26) NOT NULL,
    "accountHolderName" TEXT NOT NULL,
    "status" "WithdrawalStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedByUserId" UUID,
    "reviewNoteFa" TEXT,
    "referenceCode" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WithdrawalRequest_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WithdrawalRequest_amount_positive" CHECK ("amount" > 0),
    CONSTRAINT "WithdrawalRequest_iban_format" CHECK ("iban" ~ '^IR[0-9]{24}$'),
    CONSTRAINT "WithdrawalRequest_paid_reference_check" CHECK ("status" <> 'PAID' OR "referenceCode" IS NOT NULL)
);

CREATE UNIQUE INDEX "WithdrawalRequest_referenceCode_key" ON "WithdrawalRequest"("referenceCode");
CREATE UNIQUE INDEX "WithdrawalRequest_userId_idempotencyKey_key" ON "WithdrawalRequest"("userId", "idempotencyKey");
CREATE INDEX "WithdrawalRequest_walletId_userId_createdAt_idx" ON "WithdrawalRequest"("walletId", "userId", "createdAt");
CREATE INDEX "WithdrawalRequest_reviewedByUserId_idx" ON "WithdrawalRequest"("reviewedByUserId");
CREATE INDEX "WithdrawalRequest_status_createdAt_idx" ON "WithdrawalRequest"("status", "createdAt");

ALTER TABLE "WithdrawalRequest" ADD CONSTRAINT "WithdrawalRequest_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WithdrawalRequest" ADD CONSTRAINT "WithdrawalRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WithdrawalRequest" ADD CONSTRAINT "WithdrawalRequest_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
