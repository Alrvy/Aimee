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
