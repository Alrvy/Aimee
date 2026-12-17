-- Keep existing invoices unchanged. Only invoices opened by the receipt
-- workflow explicitly opt in to reconciliation with historical receipts.
ALTER TABLE "Invoice" ADD COLUMN "reconcileHistorical" BOOLEAN NOT NULL DEFAULT false;
