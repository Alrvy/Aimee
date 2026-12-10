import "dotenv/config";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
const base = new URL(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL);
const test = "aimee_test_" + randomBytes(6).toString("hex"),
  restored = test + "_restore";
const temp = await mkdtemp(join(tmpdir(), "aimee-test-"));
const root = new pg.Client({ connectionString: base.href });
await root.connect();
const url = (name) => {
  const u = new URL(base);
  u.pathname = "/" + name;
  return u.href;
};
const env = {
  ...process.env,
  NODE_ENV: "test",
  DEMO_MODE: "true",
  DEMO_PASSWORD: randomBytes(24).toString("hex"),
  DATABASE_URL: url(test),
  PORT: "3101",
  TEST_API: "http://127.0.0.1:3101/api/v1",
  BACKUP_KEY: randomBytes(32).toString("hex"),
};
const run = (args, withEnv = env) => {
  const r = spawnSync(process.execPath, args, {
    env: withEnv,
    stdio: "inherit",
  });
  if (r.status !== 0) throw Error(args[0] + " failed");
};
let server, web;
try {
  await root.query("CREATE DATABASE " + test);
  await root.query("CREATE DATABASE " + restored);
  run(["scripts/migrate.mjs"]);
  run(["--import", "tsx", "prisma/seed.ts"]);
  server = spawn(process.execPath, ["apps/api/dist/apps/api/src/main.js"], {
    env,
    stdio: ["ignore", "ignore", "inherit"],
  });
  let ready = false;
  for (let i = 0; i < 100 && !ready; i++) {
    if (server.exitCode !== null) throw Error("Test API exited");
    await new Promise((r) => setTimeout(r, 120));
    try {
      ready = (await fetch(env.TEST_API + "/auth/mode")).ok;
    } catch {}
  }
  if (!ready) throw Error("API startup timed out");
  run(["--import", "tsx", "--test", "tests/school.test.ts"]);
  if (process.argv.includes("--browser")) {
    web = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "apps/web",
        "-p",
        "3102",
        "-H",
        "127.0.0.1",
      ],
      {
        env: {
          ...env,
          NODE_ENV: "production",
          API_ORIGIN: "http://127.0.0.1:3101",
        },
        stdio: ["ignore", "ignore", "inherit"],
      },
    );
    let reachable = false;
    for (let i = 0; i < 100 && !reachable; i++) {
      if (web.exitCode !== null) throw Error("Test web exited");
      await new Promise((r) => setTimeout(r, 150));
      try {
        reachable = (await fetch("http://127.0.0.1:3102/api/v1/auth/mode")).ok;
      } catch {}
    }
    if (!reachable) throw Error("Test web failed readiness");
    run(["tests/browser.mjs"]);
  }
  const file = join(temp, "backup.enc");
  run(["scripts/snapshot.mjs", "backup", file]);
  const restoreEnv = { ...env, DATABASE_URL: url(restored) };
  run(["scripts/migrate.mjs"], restoreEnv);
  run(["scripts/snapshot.mjs", "restore", file], restoreEnv);
  for (const name of [test, restored]) {
    const c = new pg.Client({ connectionString: url(name) });
    await c.connect();
    const counts = (
      await c.query(
        'SELECT (SELECT count(*) FROM "Student") AS students,(SELECT count(*) FROM "ReportCard") AS bulletins,(SELECT sum(amount) FROM "Payment") AS payments',
      )
    ).rows[0];
    await c.end();
    if (name === test) env.EXPECT = JSON.stringify(counts);
    else if (JSON.stringify(counts) !== env.EXPECT)
      throw Error("Backup mismatch");
  }
  console.log("Encrypted restore verified");
} finally {
  web?.kill();
  server?.kill();
  for (const name of [test, restored])
    await root.query("DROP DATABASE IF EXISTS " + name + " WITH (FORCE)");
  await root.end();
  await rm(temp, { recursive: true, force: true });
}
