CREATE TABLE "PermissionOverride" (id TEXT PRIMARY KEY, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP(3) NOT NULL,
role TEXT NOT NULL, capability TEXT NOT NULL, denied BOOLEAN NOT NULL DEFAULT true, UNIQUE(role,capability));
