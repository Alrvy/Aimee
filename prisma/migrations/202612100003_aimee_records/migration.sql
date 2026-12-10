ALTER TABLE "Student" ADD COLUMN "sex" TEXT, ADD COLUMN "address" TEXT,
  ADD COLUMN "postalCode" TEXT, ADD COLUMN "city" TEXT;
CREATE TABLE "LegalGuardian" (
  "id" TEXT PRIMARY KEY, "studentId" TEXT NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "relationship" TEXT NOT NULL, "firstName" TEXT NOT NULL, "lastName" TEXT NOT NULL,
  "address" TEXT, "postalCode" TEXT, "municipality" TEXT, "homePhone" TEXT, "mobilePhone" TEXT, "workPhone" TEXT
);
CREATE INDEX "LegalGuardian_studentId_idx" ON "LegalGuardian"("studentId");
ALTER TABLE "Expense" ADD COLUMN "eventDate" TIMESTAMP(3), ADD COLUMN "quantity" INTEGER,
  ADD COLUMN "unitPrice" INTEGER, ADD COLUMN "recordedBy" TEXT;
CREATE TABLE "CashTransfer" (
  "id" TEXT PRIMARY KEY, "date" TIMESTAMP(3) NOT NULL, "reason" TEXT NOT NULL, "person" TEXT NOT NULL,
  "destination" TEXT NOT NULL, "amount" INTEGER NOT NULL,
  "yearId" TEXT NOT NULL REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "CashTransfer_yearId_date_idx" ON "CashTransfer"("yearId", "date");
