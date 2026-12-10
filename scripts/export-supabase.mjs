import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";

const parts = [
  `-- Aimée • Installation pour Supabase SQL Editor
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
);`,
];
const migrations = (await readdir("prisma/migrations", { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
for (const name of migrations) {
  if (!/^\d+_[a-z0-9_]+$/.test(name)) throw Error("Nom de migration invalide");
  const sql = await readFile(
    "prisma/migrations/" + name + "/migration.sql",
    "utf8",
  );
  const checksum = createHash("sha256").update(sql).digest("hex");
  if (sql.includes("$aimee_migration$"))
    throw Error("Délimiteur SQL déjà utilisé");
  parts.push(`-- ${name}
DO $aimee_migration$
BEGIN
  IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '${name}' AND rolled_back_at IS NULL) THEN
    IF EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '${name}'
               AND rolled_back_at IS NULL AND (checksum <> '${checksum}' OR finished_at IS NULL)) THEN
      RAISE EXCEPTION 'Historique incohérent pour ${name}';
    END IF;
  ELSE
${sql
  .trimEnd()
  .split("\n")
  .map((line) => (line ? "    " + line : ""))
  .join("\n")}
    INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count)
    VALUES (gen_random_uuid()::text, '${checksum}', '${name}', now(), 1);
  END IF;
END;
$aimee_migration$;`);
}
parts.push(`COMMIT;

SELECT 'aimee' AS schema_aimee,
       count(*) AS migrations_appliquees
FROM aimee."_prisma_migrations"
WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;`);
await writeFile(
  "docs/supabase/01-installation-aimee.sql",
  parts.join("\n\n") + "\n",
);
