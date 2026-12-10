CREATE TABLE "HistoricalFinanceBatch" (
  "id" TEXT PRIMARY KEY,
  "yearId" TEXT NOT NULL REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "source" TEXT NOT NULL, "fingerprint" TEXT NOT NULL, "workbookHash" TEXT NOT NULL, "approvedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "reversedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "HistoricalFinanceBatch_yearId_source_key" ON "HistoricalFinanceBatch"("yearId","source");
CREATE UNIQUE INDEX "HistoricalFinanceBatch_yearId_workbookHash_key" ON "HistoricalFinanceBatch"("yearId","workbookHash");
CREATE TABLE "HistoricalFinanceEntry" (
  "id" TEXT PRIMARY KEY, "batchId" TEXT NOT NULL REFERENCES "HistoricalFinanceBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "enrollmentId" TEXT REFERENCES "Enrollment"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "sheet" TEXT NOT NULL, "coordinate" TEXT NOT NULL, "period" TEXT, "category" TEXT NOT NULL,
  "amount" INTEGER NOT NULL CHECK ("amount" > 0), "date" TIMESTAMP(3),
  "description" TEXT, "person" TEXT, "destination" TEXT, "quantity" INTEGER, "unitPrice" INTEGER
);
CREATE UNIQUE INDEX "HistoricalFinanceEntry_batchId_sheet_coordinate_key" ON "HistoricalFinanceEntry"("batchId","sheet","coordinate");
