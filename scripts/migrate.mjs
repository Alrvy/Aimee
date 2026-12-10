import "dotenv/config";
import pg from "pg";
import { readFile, readdir } from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(48712011)");
  if (process.env.AIMEE_PRIVATE_SCHEMA === "true") {
    await client.query("CREATE SCHEMA IF NOT EXISTS aimee");
    await client.query("REVOKE ALL ON SCHEMA aimee FROM PUBLIC");
    await client.query("SET LOCAL search_path TO aimee");
  }
  await client.query(
    'CREATE TABLE IF NOT EXISTS "_prisma_migrations" (id varchar(36) PRIMARY KEY, checksum varchar(64) NOT NULL, finished_at timestamptz, migration_name varchar(255) NOT NULL, logs text, rolled_back_at timestamptz, started_at timestamptz NOT NULL DEFAULT now(), applied_steps_count int NOT NULL DEFAULT 0)',
  );
  for (const name of (
    await readdir("prisma/migrations", { withFileTypes: true })
  )
    .filter((x) => x.isDirectory())
    .map((x) => x.name)
    .sort()) {
    const sql = await readFile(
      "prisma/migrations/" + name + "/migration.sql",
      "utf8",
    );
    const checksum = createHash("sha256").update(sql).digest("hex");
    const rec = await client.query(
      'SELECT checksum,finished_at FROM "_prisma_migrations" WHERE migration_name=$1 AND rolled_back_at IS NULL',
      [name],
    );
    if (rec.rowCount) {
      if (rec.rows[0].checksum !== checksum || !rec.rows[0].finished_at)
        throw Error("Migration incohérente : " + name);
      continue;
    }
    await client.query(sql);
    await client.query(
      'INSERT INTO "_prisma_migrations" (id,checksum,migration_name,finished_at,applied_steps_count) VALUES ($1,$2,$3,now(),1)',
      [randomUUID(), checksum, name],
    );
    console.log(name);
  }
  await client.query("COMMIT");
} catch (e) {
  await client.query("ROLLBACK");
  throw e;
} finally {
  await client.end();
}
