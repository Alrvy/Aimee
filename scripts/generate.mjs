import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
// Client generation uses the WebAssembly schema parser bundled in the locked Prisma package.
const cmd = spawnSync(
  process.execPath,
  ["node_modules/prisma/build/index.js", "generate"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      PRISMA_SCHEMA_ENGINE_BINARY: resolve(
        "node_modules/prisma/build/schema_engine_bg.wasm",
      ),
    },
  },
);
process.exit(cmd.status ?? 1);
