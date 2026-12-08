ALTER TABLE "SupplyFulfillment"
    ADD COLUMN "deliveryConfirmedByUserId" UUID,
    ADD COLUMN "deliveredAt" TIMESTAMP(3);

CREATE INDEX "SupplyFulfillment_deliveryConfirmedByUserId_idx" ON "SupplyFulfillment"("deliveryConfirmedByUserId");

ALTER TABLE "SupplyFulfillment" ADD CONSTRAINT "SupplyFulfillment_deliveryConfirmedByUserId_fkey"
    FOREIGN KEY ("deliveryConfirmedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
