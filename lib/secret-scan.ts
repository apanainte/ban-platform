export type SecretFinding = {
  line: number;
  kind: string;
};

// A prefix on its own is not a key. docs/ADR.md (ADR-007) names these prefixes, and
// .env.example keeps the values empty. A hit needs key material after the prefix.
const patterns: { kind: string; regex: RegExp }[] = [
  { kind: "sk_live_", regex: /sk_live_[A-Za-z0-9]/ },
  { kind: "sk_test_", regex: /sk_test_[A-Za-z0-9]/ },
  { kind: "rk_live_", regex: /rk_live_[A-Za-z0-9]/ },
  { kind: "rk_test_", regex: /rk_test_[A-Za-z0-9]/ },
  { kind: "whsec_", regex: /whsec_[A-Za-z0-9]/ },
  { kind: "sb_secret_", regex: /sb_secret_[A-Za-z0-9]/ },
];

const jwtPattern = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;

function isServiceRoleJwt(token: string): boolean {
  const payload = token.split(".")[1];
  if (!payload) {
    return false;
  }

  try {
    const json = Buffer.from(payload, "base64url").toString("utf8");
    return /"role"\s*:\s*"service_role"/.test(json);
  } catch {
    return false;
  }
}

export function findSecretsInText(text: string): SecretFinding[] {
  const findings: SecretFinding[] = [];
  const lines = text.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";

    for (const pattern of patterns) {
      if (pattern.regex.test(line)) {
        findings.push({ line: index + 1, kind: pattern.kind });
      }
    }

    jwtPattern.lastIndex = 0;
    const jwts = line.match(jwtPattern) ?? [];
    for (const token of jwts) {
      if (isServiceRoleJwt(token)) {
        findings.push({ line: index + 1, kind: "supabase_service_role" });
      }
    }
  }

  return findings;
}
