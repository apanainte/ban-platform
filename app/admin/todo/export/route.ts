import { connection, type NextRequest } from "next/server";
import { recordedCsvResponse } from "@/lib/admin-export";
import { loadMembers } from "@/lib/admin-members";
import {
  buildTodo,
  loadPendingRemovals,
  parseTodoKind,
  todoCsvHeader,
  todoCsvRows,
  todoFileName,
} from "@/lib/admin-todo";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

// R18. One to-add or to-remove list as a CSV: name and email for a mailing
// list, name and number for WhatsApp. The export is recorded before the
// file is sent (recordedCsvResponse).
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
  return recordedCsvResponse(supabase, {
    actorId: admin.personId,
    action: kind === "add" ? "export_to_add" : "export_to_remove",
    details: `${section.name}, ${rows.length} rows`,
    fileName: todoFileName(section, kind, now),
    header: todoCsvHeader(section),
    rows,
  });
}
