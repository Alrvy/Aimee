import { existsSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
if (!existsSync(".env")) {
  const secret = () => randomBytes(24).toString("hex");
  writeFileSync(
    ".env",
    `DATABASE_URL=postgresql://aimee:${secret()}@127.0.0.1:5542/aimee\nDEMO_MODE=true\nDEMO_PASSWORD=${secret()}\n`,
    { mode: 0o600, flag: "wx" },
  );
}
