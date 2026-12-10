import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const port = Number(process.env.PORT || 10000);
const privatePort = port === 13001 ? 13002 : 13001;
const host = "127.0.0.1";

// Validate without logging the URI, which contains the database password.
let url;
try {
  url = new URL(process.env.DATABASE_URL);
} catch {
  throw Error("DATABASE_URL doit contenir l’URI de la base PostgreSQL dédiée à Aimée.");
}
if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.password)
  throw Error("Adresse PostgreSQL incomplète.");
if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
  url.searchParams.set("sslmode", "verify-full");
}
const apiEnv = {
  ...process.env,
  DATABASE_URL: url.href,
  NODE_ENV: "production",
  DEMO_MODE: "false",
  AIMEE_PRIVATE_SCHEMA: "true",
};
const children = new Set();
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill("SIGTERM");
}
process.on("SIGTERM", () => stop(0));
process.on("SIGINT", () => stop(0));
function launch(args, env) {
  const child = spawn(process.execPath, args, { env, stdio: "inherit" });
  children.add(child);
  child.once("exit", () => children.delete(child));
  return child;
}
async function prepare(args) {
  const [code] = await once(launch(args, apiEnv), "exit");
  if (!stopping && code !== 0)
    throw Error("La préparation de la base Aimée a échoué.");
}
await prepare(["scripts/migrate.mjs"]);
if (!stopping)
  await prepare(["apps/api/dist/scripts/initialize.js", "--if-empty"]);
if (!stopping) {
  delete apiEnv.INITIAL_ADMIN_EMAIL;
  delete apiEnv.INITIAL_ADMIN_PASSWORD;
  const webEnv = {
    ...apiEnv,
    PORT: String(port),
    API_ORIGIN: "http://" + host + ":" + privatePort,
  };
  delete webEnv.DATABASE_URL;
  const api = launch(["apps/api/dist/apps/api/src/main.js"], {
    ...apiEnv,
    PORT: String(privatePort),
    API_BIND_HOST: host,
  });
  const web = launch(
    [
      require.resolve("next/dist/bin/next"),
      "start",
      "apps/web",
      "-H",
      "0.0.0.0",
      "-p",
      String(port),
    ],
    webEnv,
  );
  for (const child of [api, web]) {
    child.once("exit", (code) => stop(code || 1));
    child.once("error", () => stop(1));
  }
}
