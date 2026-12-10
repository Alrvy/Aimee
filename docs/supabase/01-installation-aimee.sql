-- Aimée • Installation pour Supabase SQL Editor
-- Exécuter le fichier entier dans le projet destiné à l'école.
-- Les tables sont créées dans le schéma privé aimee. Aucun mot de passe à saisir.
BEGIN;
SELECT pg_advisory_xact_lock(48712011);
CREATE SCHEMA IF NOT EXISTS aimee;
REVOKE ALL ON SCHEMA aimee FROM PUBLIC;
SET LOCAL search_path TO aimee;

CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
  id varchar(36) PRIMARY KEY,
  checksum varchar(64) NOT NULL,
  finished_at timestamptz,
  migration_name varchar(255) NOT NULL,
  logs text,
  rolled_back_at timestamptz,
  started_at timestamptz NOT NULL DEFAULT now(),
  applied_steps_count int NOT NULL DEFAULT 0
);

-- 202612020001_initial
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612020001_initial' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612020001_initial'
               AND rolled_back_at IS NULL AND (checksum <> 'bea896dbc1410405243f24bf742c202356b0b51686d17b62a6bb2487ef620235' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour 202612020001_initial';
    END IF;
  ELSE
    CREATE TABLE "Organization" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "name" TEXT NOT NULL,
      "address" TEXT NOT NULL,
      "phone" TEXT NOT NULL,
      "settings" JSONB NOT NULL
    );

    CREATE TABLE "User" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "email" TEXT NOT NULL UNIQUE,
      "name" TEXT NOT NULL,
      "hash" TEXT NOT NULL,
      "role" TEXT NOT NULL,
      "active" BOOLEAN NOT NULL DEFAULT true,
      "mustChange" BOOLEAN NOT NULL DEFAULT true,
      "demo" BOOLEAN NOT NULL DEFAULT false,
      "orgId" TEXT NOT NULL
    );

    CREATE TABLE "Session" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "token" TEXT NOT NULL UNIQUE,
      "userId" TEXT NOT NULL,
      "expires" TIMESTAMP(3) NOT NULL
    );

    CREATE TABLE "AuditLog" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "actor" TEXT NOT NULL,
      "action" TEXT NOT NULL,
      "resource" TEXT NOT NULL
    );

    CREATE TABLE "AcademicYear" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "name" TEXT NOT NULL UNIQUE,
      "active" BOOLEAN NOT NULL DEFAULT false,
      "orgId" TEXT NOT NULL
    );

    CREATE TABLE "AcademicPeriod" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "name" TEXT NOT NULL,
      "start" TIMESTAMP(3) NOT NULL,
      "end" TIMESTAMP(3) NOT NULL,
      "yearId" TEXT NOT NULL
    );

    CREATE TABLE "GradeLevel" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "name" TEXT NOT NULL UNIQUE,
      "cycle" TEXT NOT NULL,
      "fee" INTEGER NOT NULL DEFAULT 25000
    );

    CREATE TABLE "Classroom" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "name" TEXT NOT NULL,
      "levelId" TEXT NOT NULL,
      "yearId" TEXT NOT NULL,
      "capacity" INTEGER
    );

    CREATE TABLE "Student" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "matricule" TEXT NOT NULL UNIQUE,
      "firstName" TEXT NOT NULL,
      "lastName" TEXT NOT NULL,
      "birthDate" TIMESTAMP(3) NOT NULL,
      "contact" TEXT,
      "archived" BOOLEAN NOT NULL DEFAULT false,
      "userId" TEXT UNIQUE
    );

    CREATE TABLE "StudentParent" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "studentId" TEXT NOT NULL,
      "parentId" TEXT NOT NULL
    );

    CREATE TABLE "Enrollment" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "studentId" TEXT NOT NULL,
      "classId" TEXT NOT NULL,
      "yearId" TEXT NOT NULL,
      "active" BOOLEAN NOT NULL DEFAULT true
    );

    CREATE TABLE "TeachingAssignment" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "teacherId" TEXT NOT NULL,
      "classId" TEXT NOT NULL,
      "subject" TEXT NOT NULL
    );

    CREATE TABLE "Timetable" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "assignmentId" TEXT NOT NULL,
      "room" TEXT NOT NULL,
      "day" INTEGER NOT NULL,
      "start" INTEGER NOT NULL,
      "end" INTEGER NOT NULL,
      "published" BOOLEAN NOT NULL DEFAULT true
    );

    CREATE TABLE "Attendance" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "enrollmentId" TEXT NOT NULL,
      "date" TEXT NOT NULL,
      "slot" TEXT NOT NULL,
      "status" TEXT NOT NULL,
      "reason" TEXT
    );

    CREATE TABLE "Assessment" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "title" TEXT NOT NULL,
      "assignmentId" TEXT NOT NULL,
      "periodId" TEXT NOT NULL,
      "scale" DOUBLE PRECISION NOT NULL,
      "weight" DOUBLE PRECISION NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'draft'
    );

    CREATE TABLE "Grade" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "assessmentId" TEXT NOT NULL,
      "enrollmentId" TEXT NOT NULL,
      "score" DOUBLE PRECISION,
      "state" TEXT NOT NULL,
      "comment" TEXT
    );

    CREATE TABLE "ReportCard" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "enrollmentId" TEXT NOT NULL,
      "periodId" TEXT NOT NULL,
      "snapshot" JSONB NOT NULL,
      "revision" INTEGER NOT NULL
    );

    CREATE TABLE "Invoice" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "enrollmentId" TEXT NOT NULL UNIQUE,
      "amount" INTEGER NOT NULL,
      "discount" INTEGER NOT NULL DEFAULT 0,
      "due" TIMESTAMP(3)
    );

    CREATE TABLE "Payment" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "invoiceId" TEXT NOT NULL,
      "amount" INTEGER NOT NULL,
      "method" TEXT NOT NULL,
      "requestKey" TEXT NOT NULL UNIQUE,
      "reference" TEXT NOT NULL UNIQUE,
      "reversalOf" TEXT UNIQUE
    );

    CREATE TABLE "Expense" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "title" TEXT NOT NULL,
      "category" TEXT NOT NULL,
      "amount" INTEGER NOT NULL,
      "yearId" TEXT NOT NULL
    );

    CREATE TABLE "Announcement" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "title" TEXT NOT NULL,
      "body" TEXT NOT NULL,
      "classId" TEXT,
      "cycle" TEXT
    );

    CREATE TABLE "Notification" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "announcementId" TEXT NOT NULL,
      "userId" TEXT NOT NULL,
      "read" BOOLEAN NOT NULL DEFAULT false
    );

    CREATE TABLE "Message" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "senderId" TEXT NOT NULL,
      "recipientId" TEXT NOT NULL,
      "body" TEXT NOT NULL
    );

    CREATE TABLE "Homework" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      "assignmentId" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "body" TEXT NOT NULL,
      "due" TIMESTAMP(3) NOT NULL
    );

    ALTER TABLE "User" ADD CONSTRAINT "User_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog" ("createdAt");

    ALTER TABLE "AcademicYear" ADD CONSTRAINT "AcademicYear_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "AcademicPeriod" ADD CONSTRAINT "AcademicPeriod_yearId_fkey" FOREIGN KEY ("yearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Classroom" ADD CONSTRAINT "Classroom_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "GradeLevel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Classroom" ADD CONSTRAINT "Classroom_yearId_fkey" FOREIGN KEY ("yearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    CREATE UNIQUE INDEX "Classroom_yearId_name_key" ON "Classroom" ("yearId", "name");

    ALTER TABLE "Student" ADD CONSTRAINT "Student_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    ALTER TABLE "StudentParent" ADD CONSTRAINT "StudentParent_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "StudentParent" ADD CONSTRAINT "StudentParent_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    CREATE UNIQUE INDEX "StudentParent_studentId_parentId_key" ON "StudentParent" ("studentId", "parentId");

    ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    CREATE UNIQUE INDEX "Enrollment_studentId_classId_key" ON "Enrollment" ("studentId", "classId");

    CREATE INDEX "Enrollment_studentId_yearId_idx" ON "Enrollment" ("studentId", "yearId");

    ALTER TABLE "TeachingAssignment" ADD CONSTRAINT "TeachingAssignment_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "TeachingAssignment" ADD CONSTRAINT "TeachingAssignment_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    CREATE UNIQUE INDEX "TeachingAssignment_teacherId_classId_subject_key" ON "TeachingAssignment" ("teacherId", "classId", "subject");

    ALTER TABLE "Timetable" ADD CONSTRAINT "Timetable_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "TeachingAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    CREATE UNIQUE INDEX "Attendance_enrollmentId_date_slot_key" ON "Attendance" ("enrollmentId", "date", "slot");

    ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "TeachingAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "AcademicPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Grade" ADD CONSTRAINT "Grade_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Grade" ADD CONSTRAINT "Grade_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    CREATE UNIQUE INDEX "Grade_assessmentId_enrollmentId_key" ON "Grade" ("assessmentId", "enrollmentId");

    ALTER TABLE "ReportCard" ADD CONSTRAINT "ReportCard_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "ReportCard" ADD CONSTRAINT "ReportCard_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "AcademicPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    CREATE UNIQUE INDEX "ReportCard_enrollmentId_periodId_revision_key" ON "ReportCard" ("enrollmentId", "periodId", "revision");

    ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Payment" ADD CONSTRAINT "Payment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    ALTER TABLE "Notification" ADD CONSTRAINT "Notification_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "Announcement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    CREATE UNIQUE INDEX "Notification_announcementId_userId_key" ON "Notification" ("announcementId", "userId");

    ALTER TABLE "Message" ADD CONSTRAINT "Message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Message" ADD CONSTRAINT "Message_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Homework" ADD CONSTRAINT "Homework_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "TeachingAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    CREATE UNIQUE INDEX "Enrollment_active_year" ON "Enrollment" ("studentId","yearId") WHERE active;
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, 'bea896dbc1410405243f24bf742c202356b0b51686d17b62a6bb2487ef620235', '202612020001_initial', now(), 1);
  END IF;
END;
$aimee_migration$;

-- 202612020002_files_staff
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612020002_files_staff' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612020002_files_staff'
               AND rolled_back_at IS NULL AND (checksum <> 'c1e4c03d2e0e484ea53a9f685f30a532cda85574015032a4d6f7b9b6b3751ad0' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour 202612020002_files_staff';
    END IF;
  ELSE
    CREATE TABLE "PrivateFile" (
     "id" TEXT PRIMARY KEY,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
     "kind" TEXT NOT NULL,"ownerId" TEXT NOT NULL,"title" TEXT NOT NULL,"mime" TEXT NOT NULL,"bytes" BYTEA NOT NULL
    );
    CREATE INDEX "PrivateFile_kind_ownerId_idx" ON "PrivateFile" ("kind","ownerId");
    CREATE TABLE "StaffProfile" (
     "id" TEXT PRIMARY KEY, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,
     "userId" TEXT NOT NULL UNIQUE REFERENCES "User"(id),"contract" TEXT NOT NULL,"availability" TEXT NOT NULL
    );
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, 'c1e4c03d2e0e484ea53a9f685f30a532cda85574015032a4d6f7b9b6b3751ad0', '202612020002_files_staff', now(), 1);
  END IF;
END;
$aimee_migration$;

-- 202612020003_fee_schedules
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612020003_fee_schedules' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612020003_fee_schedules'
               AND rolled_back_at IS NULL AND (checksum <> '22f82ada1c1477dc6d307912368c5440f0979fa5607b72ac65645b65b1b15a3a' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour 202612020003_fee_schedules';
    END IF;
  ELSE
    CREATE TABLE "FeeSchedule" (id TEXT PRIMARY KEY, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP(3) NOT NULL,
    "levelId" TEXT NOT NULL REFERENCES "GradeLevel"(id),"yearId" TEXT NOT NULL REFERENCES "AcademicYear"(id),title TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>=0),due TIMESTAMP(3) NOT NULL,UNIQUE("levelId","yearId",title));
    CREATE TABLE "InvoiceLine" (id TEXT PRIMARY KEY, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP(3) NOT NULL,
    "invoiceId" TEXT NOT NULL REFERENCES "Invoice"(id),title TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>=0),due TIMESTAMP(3) NOT NULL);
    CREATE INDEX "InvoiceLine_invoiceId_idx" ON "InvoiceLine"("invoiceId");
    CREATE TABLE "Salary" (id TEXT PRIMARY KEY, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP(3) NOT NULL,
    "staffId" TEXT NOT NULL REFERENCES "User"(id),month TEXT NOT NULL,"expenseId" TEXT NOT NULL UNIQUE REFERENCES "Expense"(id),UNIQUE("staffId",month));
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, '22f82ada1c1477dc6d307912368c5440f0979fa5607b72ac65645b65b1b15a3a', '202612020003_fee_schedules', now(), 1);
  END IF;
END;
$aimee_migration$;

-- 202612020004_permissions
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612020004_permissions' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612020004_permissions'
               AND rolled_back_at IS NULL AND (checksum <> 'b1a59920f023cfa53e915fa817cc252ed6ca56765559a402906ebe2e78976a24' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour 202612020004_permissions';
    END IF;
  ELSE
    CREATE TABLE "PermissionOverride" (id TEXT PRIMARY KEY, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP(3) NOT NULL,
    role TEXT NOT NULL, capability TEXT NOT NULL, denied BOOLEAN NOT NULL DEFAULT true, UNIQUE(role,capability));
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, 'b1a59920f023cfa53e915fa817cc252ed6ca56765559a402906ebe2e78976a24', '202612020004_permissions', now(), 1);
  END IF;
END;
$aimee_migration$;

-- 202612030001_report_attainment
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612030001_report_attainment' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612030001_report_attainment'
               AND rolled_back_at IS NULL AND (checksum <> 'd204a45d2dde6a7c83a8724ac00cf254a55776443e9061f958dd46ddfc97131e' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour 202612030001_report_attainment';
    END IF;
  ELSE
    ALTER TABLE "Grade" ADD COLUMN acquisition TEXT;
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, 'd204a45d2dde6a7c83a8724ac00cf254a55776443e9061f958dd46ddfc97131e', '202612030001_report_attainment', now(), 1);
  END IF;
END;
$aimee_migration$;

-- 202612030002_school_access
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612030002_school_access' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612030002_school_access'
               AND rolled_back_at IS NULL AND (checksum <> 'f915bb6682eca1b264156ecde8c409548d440dfc775c50ae82c27a89b730f18c' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour 202612030002_school_access';
    END IF;
  ELSE
    ALTER TABLE "Announcement" ADD COLUMN "orgId" TEXT REFERENCES "Organization"(id);
    UPDATE "Announcement" a SET "orgId" = y."orgId"
    FROM "Classroom" c JOIN "AcademicYear" y ON y.id = c."yearId"
    WHERE a."classId" = c.id;
    -- Older general notices belong to the installation's school when it is unambiguous.
    UPDATE "Announcement" SET "orgId" = (SELECT min(id) FROM "Organization")
    WHERE "orgId" IS NULL AND (SELECT count(*) FROM "Organization") = 1;
    CREATE INDEX "Announcement_orgId_idx" ON "Announcement"("orgId");

    -- Existing role overrides applied to every school. Preserve that policy on upgrade.
    ALTER TABLE "PermissionOverride" ADD COLUMN "orgId" TEXT REFERENCES "Organization"(id);
    ALTER TABLE "PermissionOverride" DROP CONSTRAINT "PermissionOverride_role_capability_key";
    UPDATE "PermissionOverride" SET "orgId" = (SELECT min(id) FROM "Organization");
    INSERT INTO "PermissionOverride" (id, "orgId", role, capability, denied, "createdAt", "updatedAt")
    SELECT gen_random_uuid()::text, org.id, rule.role, rule.capability, rule.denied, rule."createdAt", rule."updatedAt"
    FROM "PermissionOverride" rule JOIN "Organization" org ON org.id <> rule."orgId";
    ALTER TABLE "PermissionOverride" ALTER COLUMN "orgId" SET NOT NULL;
    ALTER TABLE "PermissionOverride" ADD CONSTRAINT "PermissionOverride_orgId_role_capability_key" UNIQUE ("orgId", role, capability);
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, 'f915bb6682eca1b264156ecde8c409548d440dfc775c50ae82c27a89b730f18c', '202612030002_school_access', now(), 1);
  END IF;
END;
$aimee_migration$;

-- 202612100001_management
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100001_management' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100001_management'
               AND rolled_back_at IS NULL AND (checksum <> 'edd6a30c26151a667220d5eb927edd267b2e2e67382232b3d0ce7002c4cf26c6' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour 202612100001_management';
    END IF;
  ELSE
    ALTER TABLE "User" ADD COLUMN "deletedAt" TIMESTAMP(3);
    ALTER TABLE "Organization" ADD COLUMN "useOriginalLogo" BOOLEAN NOT NULL DEFAULT false;
    -- Deleting a class must never turn a targeted announcement into a school-wide one.
    ALTER TABLE "Announcement" DROP CONSTRAINT "Announcement_classId_fkey";
    ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, 'edd6a30c26151a667220d5eb927edd267b2e2e67382232b3d0ce7002c4cf26c6', '202612100001_management', now(), 1);
  END IF;
END;
$aimee_migration$;

-- 202612100002_aimee
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100002_aimee' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100002_aimee'
               AND rolled_back_at IS NULL AND (checksum <> '89fcf64d5fa3875084fb7c57009d6310e27a2a3625e5fc8c2c91e40b3ecc64c7' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour 202612100002_aimee';
    END IF;
  ELSE
    ALTER TABLE "User" ADD COLUMN "directionScope" TEXT;
    ALTER TABLE "User" ADD CONSTRAINT "User_directionScope_check" CHECK (
      "directionScope" IS NULL OR ("role" = 'director' AND "directionScope" IN ('maternelle', 'primaire-college'))
    );
    ALTER TABLE "GradeLevel" ALTER COLUMN "fee" SET DEFAULT 0;
    ALTER TABLE "FeeSchedule" ADD COLUMN "validated" BOOLEAN NOT NULL DEFAULT false;
    ALTER TABLE "Payment" ADD COLUMN "payer" TEXT;
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, '89fcf64d5fa3875084fb7c57009d6310e27a2a3625e5fc8c2c91e40b3ecc64c7', '202612100002_aimee', now(), 1);
  END IF;
END;
$aimee_migration$;

-- 202612100003_aimee_records
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100003_aimee_records' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100003_aimee_records'
               AND rolled_back_at IS NULL AND (checksum <> '452b21592b86b30467a6b6603269c53736caa2d914d5ebb2b290c999fe84ffcd' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour 202612100003_aimee_records';
    END IF;
  ELSE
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
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, '452b21592b86b30467a6b6603269c53736caa2d914d5ebb2b290c999fe84ffcd', '202612100003_aimee_records', now(), 1);
  END IF;
END;
$aimee_migration$;

-- 202612100004_aimee_allocations
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100004_aimee_allocations' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100004_aimee_allocations'
               AND rolled_back_at IS NULL AND (checksum <> 'abf7efd527dbd3f5c78c2a43de4ba65196b4cc14f4108782e680c14de4bfb5e7' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour 202612100004_aimee_allocations';
    END IF;
  ELSE
    ALTER TABLE "FeeSchedule" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'scolarite';
    ALTER TABLE "InvoiceLine" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'scolarite';
    CREATE TABLE "PaymentAllocation" (
      "paymentId" TEXT NOT NULL REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
      "invoiceLineId" TEXT NOT NULL REFERENCES "InvoiceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
      "amount" INTEGER NOT NULL CHECK ("amount" <> 0),
      PRIMARY KEY ("paymentId", "invoiceLineId")
    );
    CREATE INDEX "PaymentAllocation_invoiceLineId_idx" ON "PaymentAllocation"("invoiceLineId");
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, 'abf7efd527dbd3f5c78c2a43de4ba65196b4cc14f4108782e680c14de4bfb5e7', '202612100004_aimee_allocations', now(), 1);
  END IF;
END;
$aimee_migration$;

-- 202612100005_aimee_services
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100005_aimee_services' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100005_aimee_services'
               AND rolled_back_at IS NULL AND (checksum <> '0c63b034280c64b20c181303bd30362c23afb40e2ae21016295c6c5924c08155' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour 202612100005_aimee_services';
    END IF;
  ELSE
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
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, '0c63b034280c64b20c181303bd30362c23afb40e2ae21016295c6c5924c08155', '202612100005_aimee_services', now(), 1);
  END IF;
END;
$aimee_migration$;

-- 202612100006_aimee_import
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100006_aimee_import' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100006_aimee_import'
               AND rolled_back_at IS NULL AND (checksum <> '6965e0b69341ac50012e2c951caaaf43777ea0e23ccc83c5b6e9e25686c24b9a' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour 202612100006_aimee_import';
    END IF;
  ELSE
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
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, '6965e0b69341ac50012e2c951caaaf43777ea0e23ccc83c5b6e9e25686c24b9a', '202612100006_aimee_import', now(), 1);
  END IF;
END;
$aimee_migration$;

-- 202612100007_aimee_daily
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100007_aimee_daily' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '202612100007_aimee_daily'
               AND rolled_back_at IS NULL AND (checksum <> '698c6dc65e4454e59aa5748d357003a07b2e72cb995aa3fdde4334c4b930d035' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour 202612100007_aimee_daily';
    END IF;
  ELSE
    CREATE TABLE "DailyCare" (
      "id" TEXT PRIMARY KEY,
      "enrollmentId" TEXT NOT NULL REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
      "date" TEXT NOT NULL, "meal" TEXT, "rest" TEXT, "observation" TEXT,
      "recordedBy" TEXT NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL
    );
    CREATE UNIQUE INDEX "DailyCare_enrollmentId_date_key" ON "DailyCare"("enrollmentId","date");
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, '698c6dc65e4454e59aa5748d357003a07b2e72cb995aa3fdde4334c4b930d035', '202612100007_aimee_daily', now(), 1);
  END IF;
END;
$aimee_migration$;

COMMIT;

SELECT 'aimee' AS schema_aimee,
       count(*) AS migrations_appliquees
FROM aimee."_prisma_migrations"
WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;
