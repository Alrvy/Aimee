ALTER TABLE "User" ADD COLUMN "directionScope" TEXT;
ALTER TABLE "User" ADD CONSTRAINT "User_directionScope_check" CHECK (
  "directionScope" IS NULL OR ("role" = 'director' AND "directionScope" IN ('maternelle', 'primaire-college'))
);
ALTER TABLE "GradeLevel" ALTER COLUMN "fee" SET DEFAULT 0;
ALTER TABLE "FeeSchedule" ADD COLUMN "validated" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Payment" ADD COLUMN "payer" TEXT;
