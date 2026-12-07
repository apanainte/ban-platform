import type { SupabaseClient } from "@supabase/supabase-js";
import { toCsv } from "./csv";

// The CSV exports of the admin area (R18, R20). An export is recorded in
// the audit log before the file is sent. If the row can't be written, the
// answer is 500 and no file leaves.
export async function recordedCsvResponse(
  supabase: SupabaseClient,
  input: {
    actorId: string;
    action: string;
    details: string;
    fileName: string;
    header: readonly string[];
    rows: readonly (readonly string[])[];
  },
): Promise<Response> {
  const { error } = await supabase.from("audit_log").insert({
    actor_id: input.actorId,
    action: input.action,
    target_person_id: null,
    details: input.details,
  });
  if (error) {
    console.error(`${input.action} was not recorded`, error.message);
    return new Response("The export could not be recorded.", { status: 500 });
  }

  return new Response(toCsv(input.header, input.rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${input.fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
