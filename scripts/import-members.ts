// Dry run of the members-list import (R23). Prints a report and writes nothing.

import { readFileSync } from "node:fs";
import { formatImportReport, parseCsv, readMembersList } from "../lib/member-import.ts";

function main(): void {
  const args = process.argv.slice(2);
  if (args.includes("--write")) {
    console.log("--write comes in M6 part 2.");
    process.exit(1);
  }

  const filePath = args.find((arg) => !arg.startsWith("-"));
  if (!filePath) {
    console.error("Usage: npm run import:members -- <path to csv>");
    process.exit(1);
  }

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
}

main();
