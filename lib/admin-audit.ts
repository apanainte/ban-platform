import type { SupabaseClient } from "@supabase/supabase-js";

// The audit view (R21). Newest first, 100 rows a page. actor and target both
// reference people, so each embed names its foreign key.

export type AuditEntry = {
  id: string;
  at: string;
  actorName: string | null;
  action: string;
  targetName: string | null;
  details: string | null;
};

const auditPageSize = 100;

const auditSelect = `
  id,
  created_at,
  action,
  details,
  actor:people!audit_log_actor_id_fkey (full_name),
  target:people!audit_log_target_person_id_fkey (full_name)
`;

type NameRow = { full_name: string };

type RawAudit = {
  id: string;
  created_at: string;
  action: string;
  details: string | null;
  actor: NameRow | NameRow[] | null;
  target: NameRow | NameRow[] | null;
};

export function auditPageNumber(value: string | undefined): number {
  if (!value || !/^[1-9]\d*$/.test(value)) {
    return 1;
  }
  const page = Number(value);
  return Number.isSafeInteger(page) ? page : 1;
}

export async function loadAuditPage(
  supabase: SupabaseClient,
  page: number,
): Promise<{ entries: AuditEntry[]; hasOlder: boolean }> {
  const current = Number.isSafeInteger(page) && page >= 1 ? page : 1;
  const from = (current - 1) * auditPageSize;
  // range is inclusive, so this asks for one row past the page.
  const { data, error } = await supabase
    .from("audit_log")
    .select(auditSelect)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, from + auditPageSize);
  if (error) {
    throw error;
  }
  const rows = (data ?? []) as unknown as RawAudit[];
  return {
    entries: rows.slice(0, auditPageSize).map(toAudit),
    hasOlder: rows.length > auditPageSize,
  };
}

function toAudit(row: RawAudit): AuditEntry {
  return {
    id: row.id,
    at: row.created_at,
    actorName: personName(row.actor),
    action: row.action,
    targetName: personName(row.target),
    details: row.details,
  };
}

function personName(value: NameRow | NameRow[] | null): string | null {
  const row = Array.isArray(value) ? value[0] : value;
  const name = row?.full_name?.trim() ?? "";
  return name.length > 0 ? name : null;
}
