ALTER TYPE "OrderState" ADD VALUE 'DISPUTED';

ALTER TABLE "ServiceOrder" ADD COLUMN "assignedAt" TIMESTAMP(3);

UPDATE "ServiceOrder" AS orders
SET "assignedAt" = COALESCE((
    SELECT MAX(transition."createdAt") FROM "OrderStateTransition" AS transition
    WHERE transition."orderId" = orders."id" AND transition."toState" = 'EXPERT_ASSIGNED'
), orders."updatedAt")
WHERE orders."state" = 'EXPERT_ASSIGNED';

CREATE INDEX "ServiceOrder_state_assignedAt_idx" ON "ServiceOrder"("state", "assignedAt");
