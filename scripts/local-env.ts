// npm run env:local: writes .env.local for the local stack (lib/local-env.ts).
// Leaves an existing .env.local alone and never prints the values.

import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { localEnvFile } from "../lib/local-env.ts";

const target = join(process.cwd(), ".env.local");
if (existsSync(target)) {
  console.log(".env.local already exists; left as it is.");
  process.exit(0);
}
const output = execFileSync(join(process.cwd(), "node_modules", ".bin", "supabase"), ["status", "-o", "json"], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "ignore"],
});
const json = output.slice(output.indexOf("{"), output.lastIndexOf("}") + 1);
writeFileSync(target, localEnvFile(JSON.parse(json)), { mode: 0o600 });
console.log("Wrote .env.local for the local stack.");
