import "dotenv/config";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import pg from "pg";
const [mode, file] = process.argv.slice(2);
if (
  !["backup", "restore"].includes(mode) ||
  !file ||
  !/^[a-f0-9]{64}$/i.test(process.env.BACKUP_KEY || "")
)
  throw Error("backup|restore <file> and a 32-byte hex BACKUP_KEY required");
const key = Buffer.from(process.env.BACKUP_KEY, "hex");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const quote = (s) => '"' + s.replaceAll('"', '""') + '"';
try {
  await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
  if (process.env.AIMEE_PRIVATE_SCHEMA === "true")
    await db.query("SET LOCAL search_path TO aimee");
  const names = (
    await db.query(
      "SELECT tablename FROM pg_tables WHERE schemaname=current_schema() AND tablename NOT IN ('_prisma_migrations','Session') ORDER BY tablename",
    )
  ).rows.map((x) => x.tablename);
  const deps = (
    await db.query(
      "SELECT r.relname AS child,p.relname AS parent FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_class p ON p.oid=c.confrelid WHERE c.contype='f' AND c.connamespace=current_schema()::regnamespace",
    )
  ).rows;
  const order = [];
  while (order.length < names.length) {
    const n = names.find(
      (n) =>
        !order.includes(n) &&
        deps
          .filter((d) => d.child === n && d.parent !== n)
          .every((d) => order.includes(d.parent)),
    );
    if (!n) throw Error("Unexpected schema cycle");
    order.push(n);
  }
  const version = (
    await db.query(
      'SELECT checksum FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY migration_name',
    )
  ).rows
    .map((x) => x.checksum)
    .join(",");
  if (mode === "backup") {
    const tables = {};
    for (const n of order)
      tables[n] = (
        await db.query("SELECT row_to_json(t) AS r FROM " + quote(n) + " t")
      ).rows.map((x) => x.r);
    const iv = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify({ version, tables }), "utf8"),
      cipher.final(),
    ]);
    await writeFile(
      file,
      Buffer.concat([Buffer.from("AMEE1"), iv, cipher.getAuthTag(), encrypted]),
      { flag: "wx", mode: 0o600 },
    );
  } else {
    const buf = await readFile(file);
    if (buf.subarray(0, 5).toString() !== "AMEE1")
      throw Error("Unknown backup format");
    const decipher = createDecipheriv("aes-256-gcm", key, buf.subarray(5, 17));
    decipher.setAuthTag(buf.subarray(17, 33));
    const snapshot = JSON.parse(
      Buffer.concat([
        decipher.update(buf.subarray(33)),
        decipher.final(),
      ]).toString(),
    );
    if (snapshot.version !== version)
      throw Error("Restore requires the same migrations");
    for (const n of order) {
      if (
        !Array.isArray(snapshot.tables[n]) ||
        (await db.query("SELECT 1 FROM " + quote(n) + " LIMIT 1")).rowCount
      )
        throw Error("Restore requires an empty, matching schema");
      await db.query(
        "INSERT INTO " +
          quote(n) +
          " SELECT * FROM json_populate_recordset(NULL::" +
          quote(n) +
          ",$1)",
        [JSON.stringify(snapshot.tables[n])],
      );
    }
  }
  await db.query("COMMIT");
  console.log(mode + " OK");
} catch (e) {
  await db.query("ROLLBACK");
  throw e;
} finally {
  await db.end();
}
