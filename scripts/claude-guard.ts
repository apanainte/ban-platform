// Claude Code PreToolUse hook (see .claude/settings.json). Reads the tool
// call from stdin; exit code 2 refuses it and stderr tells Claude why.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { guardToolCall, type ToolCall } from "../lib/claude-guard.ts";

function git(args: string[]): string | null {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

function mergedMigrations(): Set<string> {
  for (const ref of ["origin/main", "main"]) {
    const list = git(["ls-tree", "-r", "--name-only", ref, "--", "supabase/migrations"]);
    if (list !== null) return new Set(list.split("\n").filter(Boolean));
  }
  return new Set();
}

const call = JSON.parse(readFileSync(0, "utf8")) as ToolCall;
const reason = guardToolCall(call, {
  currentBranch: git(["rev-parse", "--abbrev-ref", "HEAD"]),
  mergedMigrations: mergedMigrations(),
  repoRoot: git(["rev-parse", "--show-toplevel"]) ?? process.cwd(),
});
if (reason) {
  console.error(reason);
  process.exit(2);
}
