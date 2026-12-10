CREATE TABLE "ServiceAssignment" (
  "id" TEXT PRIMARY KEY,
  "enrollmentId" TEXT NOT NULL REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "scheduleId" TEXT NOT NULL REFERENCES "FeeSchedule"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "invoiceLineId" TEXT NOT NULL REFERENCES "InvoiceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "fulfilledAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "ServiceAssignment_invoiceLineId_key" ON "ServiceAssignment"("invoiceLineId");
CREATE UNIQUE INDEX "ServiceAssignment_enrollmentId_scheduleId_key" ON "ServiceAssignment"("enrollmentId","scheduleId");
