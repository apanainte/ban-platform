import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { findSecretsInText } from "../lib/secret-scan.ts";

function listFiles(): string[] {
  const output = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { encoding: "buffer" },
  );

  return output.toString("utf8").split("\0").filter((file) => file.length > 0);
}

const findings: { file: string; line: number; kind: string }[] = [];

for (const file of listFiles()) {
  const buffer = readFileSync(file);
  if (buffer.includes(0)) {
    continue;
  }

  for (const finding of findSecretsInText(buffer.toString("utf8"))) {
    findings.push({ file, ...finding });
  }
}

if (findings.length > 0) {
  console.error("Secret scan failed:");
  for (const finding of findings) {
    console.error(`${finding.file}:${finding.line}: looks like ${finding.kind}`);
  }
  process.exit(1);
}

console.log("Secret scan passed.");
