ALTER TABLE "User" ADD COLUMN "deletedAt" TIMESTAMP(3);
ALTER TABLE "Organization" ADD COLUMN "useOriginalLogo" BOOLEAN NOT NULL DEFAULT false;
-- Deleting a class must never turn a targeted announcement into a school-wide one.
ALTER TABLE "Announcement" DROP CONSTRAINT "Announcement_classId_fkey";
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Classroom"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
