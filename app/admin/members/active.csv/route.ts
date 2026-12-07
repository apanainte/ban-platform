import { connection } from "next/server";
import { recordedCsvResponse } from "@/lib/admin-export";
import {
  activeMemberHeader,
  activeMemberRows,
  activeMembersFileName,
  loadMembers,
} from "@/lib/admin-members";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

// R20. The export is recorded before the file is sent (recordedCsvResponse).
export async function GET() {
  await connection();
  const admin = await requireAdminPage();
  const now = new Date();
  const supabase = await createSupabaseServerClient();
  const rows = activeMemberRows(await loadMembers(supabase, now));
  return recordedCsvResponse(supabase, {
    actorId: admin.personId,
    action: "export_active_members",
    details: `${rows.length} rows`,
    fileName: activeMembersFileName(now),
    header: activeMemberHeader,
    rows,
  });
}
