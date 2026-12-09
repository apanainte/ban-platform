// Members-list import (R23). Without --write it only prints the report.
// With --write it writes one person at a time, and only to the local stack.

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import {
  formatImportReport,
  formatWriteReport,
  isLocalSupabaseUrl,
  parseCsv,
  readMembersList,
  writeImportPlan,
} from "../lib/member-import.ts";

function requireLocalTarget(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  if (!isLocalSupabaseUrl(url)) {
    console.log("--write only writes to the local stack.");
    process.exit(1);
  }
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) {
    console.log("SUPABASE_SECRET_KEY is missing.");
    process.exit(1);
  }
  return { url, key };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const write = args.includes("--write");
  const filePath = args.find((arg) => !arg.startsWith("-"));
  if (!filePath) {
    console.error("Usage: npm run import:members -- <path to csv>");
    process.exit(1);
  }

  const target = write ? requireLocalTarget() : null;

  let text: string;
  try {
    text = readFileSync(filePath, "utf8");
  } catch {
    console.error("Could not read the members list.");
    process.exit(1);
  }

  const today = new Date();
  const result = readMembersList(parseCsv(text), today);
  if ("missingHeaders" in result) {
    console.log(["Missing headers:", ...result.missingHeaders].join("\n"));
    process.exit(1);
  }

  process.stdout.write(formatImportReport(result, today));
  if (!target) {
    return;
  }

  const supabase = createClient(target.url, target.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const written = await writeImportPlan(supabase, result);
  process.stdout.write(formatWriteReport(written));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Import failed.";
  console.log(message);
  process.exit(1);
});
