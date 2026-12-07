import { connection } from "next/server";
import {
  activeMemberHeader,
  activeMemberRows,
  activeMembersFileName,
  loadMembers,
} from "@/lib/admin-members";
import { toCsv } from "@/lib/csv";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

// R20. Record the export before sending the file. A failed audit row
// answers 500 and sends nothing.
export async function GET() {
  await connection();
  const admin = await requireAdminPage();
  const now = new Date();
  const supabase = await createSupabaseServerClient();
  const rows = activeMemberRows(await loadMembers(supabase, now));
  const { error } = await supabase.from("audit_log").insert({
    actor_id: admin.personId,
    action: "export_active_members",
    target_person_id: null,
    details: `${rows.length} rows`,
  });
  if (error) {
    console.error("active members export was not recorded", error.message);
    return new Response("The export could not be recorded.", { status: 500 });
  }

  return new Response(toCsv(activeMemberHeader, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${activeMembersFileName(now)}"`,
      "Cache-Control": "no-store",
    },
  });
}
