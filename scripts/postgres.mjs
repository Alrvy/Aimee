import "dotenv/config";
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== "127.0.0.1") throw Error("Local PostgreSQL only");
const pg = new EmbeddedPostgres({
  databaseDir: ".pgdata",
  user: url.username,
  password: url.password,
  port: Number(url.port || 5432),
  persistent: true,
  postgresFlags: ["-h", "127.0.0.1"],
});
const fresh = !existsSync(".pgdata/PG_VERSION");
if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase(url.pathname.slice(1));
console.log("PostgreSQL ready");
for (const sig of ["SIGINT", "SIGTERM"])
  process.once(sig, async () => {
    await pg.stop();
    process.exit();
  });
setInterval(() => {}, 60000);
