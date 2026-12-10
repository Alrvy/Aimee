import "dotenv/config";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const children = [
  spawn(
    process.execPath,
    [
      require.resolve("tsx/cli"),
      "watch",
      "--tsconfig",
      "apps/api/tsconfig.json",
      "apps/api/src/main.ts",
    ],
    { stdio: "inherit" },
  ),
  spawn(
    process.execPath,
    [
      require.resolve("next/dist/bin/next"),
      "dev",
      "apps/web",
      "--webpack",
      "-H",
      "0.0.0.0",
      "-p",
      "3000",
    ],
    { stdio: "inherit" },
  ),
];
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (child.exitCode === null) child.kill();
  process.exitCode = code;
}
for (const child of children) {
  child.on("exit", (code) => stop(code ?? 0));
  child.on("error", () => stop(1));
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop(0));
