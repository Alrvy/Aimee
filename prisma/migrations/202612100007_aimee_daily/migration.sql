CREATE TABLE "DailyCare" (
  "id" TEXT PRIMARY KEY,
  "enrollmentId" TEXT NOT NULL REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "date" TEXT NOT NULL, "meal" TEXT, "rest" TEXT, "observation" TEXT,
  "recordedBy" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "DailyCare_enrollmentId_date_key" ON "DailyCare"("enrollmentId","date");
