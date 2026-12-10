CREATE TABLE "FeeSchedule" (id TEXT PRIMARY KEY, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP(3) NOT NULL,
"levelId" TEXT NOT NULL REFERENCES "GradeLevel"(id),"yearId" TEXT NOT NULL REFERENCES "AcademicYear"(id),title TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>=0),due TIMESTAMP(3) NOT NULL,UNIQUE("levelId","yearId",title));
CREATE TABLE "InvoiceLine" (id TEXT PRIMARY KEY, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP(3) NOT NULL,
"invoiceId" TEXT NOT NULL REFERENCES "Invoice"(id),title TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>=0),due TIMESTAMP(3) NOT NULL);
CREATE INDEX "InvoiceLine_invoiceId_idx" ON "InvoiceLine"("invoiceId");
CREATE TABLE "Salary" (id TEXT PRIMARY KEY, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP(3) NOT NULL,
"staffId" TEXT NOT NULL REFERENCES "User"(id),month TEXT NOT NULL,"expenseId" TEXT NOT NULL UNIQUE REFERENCES "Expense"(id),UNIQUE("staffId",month));
