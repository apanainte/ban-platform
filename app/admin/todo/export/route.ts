import { connection, type NextRequest } from "next/server";
import { loadMembers } from "@/lib/admin-members";
import {
  buildTodo,
  loadPendingRemovals,
  parseTodoKind,
  todoCsvHeader,
  todoCsvRows,
  todoFileName,
} from "@/lib/admin-todo";
import { toCsv } from "@/lib/csv";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

// R18. One to-add or to-remove list as a CSV: name and email for a mailing
// list, name and number for WhatsApp. As with the active members export,
// the audit row is written first; if that fails, no file is sent.
export async function GET(request: NextRequest) {
  await connection();
  const admin = await requireAdminPage();
  const kind = parseTodoKind(request.nextUrl.searchParams.get("kind"));
  const list = request.nextUrl.searchParams.get("list");
  if (!kind || !list) {
    return new Response("Unknown list.", { status: 404 });
  }
  const now = new Date();
  const supabase = await createSupabaseServerClient();
  const [members, pending] = await Promise.all([
    loadMembers(supabase, now),
    loadPendingRemovals(supabase),
  ]);
  const section = buildTodo(members, pending).find((item) => item.key === list);
  if (!section) {
    return new Response("Unknown list.", { status: 404 });
  }
  const rows = todoCsvRows(kind === "add" ? section.toAdd : section.toRemove);
  const { error } = await supabase.from("audit_log").insert({
    actor_id: admin.personId,
    action: kind === "add" ? "export_to_add" : "export_to_remove",
    target_person_id: null,
    details: `${section.name}, ${rows.length} rows`,
  });
  if (error) {
    console.error("to-do export was not recorded", error.message);
    return new Response("The export could not be recorded.", { status: 500 });
  }

  return new Response(toCsv(todoCsvHeader(section), rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${todoFileName(section, kind, now)}"`,
      "Cache-Control": "no-store",
    },
  });
}
