ALTER TABLE "FeeSchedule" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'scolarite';
ALTER TABLE "InvoiceLine" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'scolarite';
CREATE TABLE "PaymentAllocation" (
  "paymentId" TEXT NOT NULL REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "invoiceLineId" TEXT NOT NULL REFERENCES "InvoiceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "amount" INTEGER NOT NULL CHECK ("amount" <> 0),
  PRIMARY KEY ("paymentId", "invoiceLineId")
);
CREATE INDEX "PaymentAllocation_invoiceLineId_idx" ON "PaymentAllocation"("invoiceLineId");
