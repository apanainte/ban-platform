import { connection } from "next/server";
import { requireStates } from "@/lib/guard";
import { myDataFileName } from "@/lib/my-data";
import { createSupabaseServerClient } from "@/lib/supabase-server";

// R13: everything stored about the member, as a JSON file. The database
// function finds the person from the session.
export async function GET() {
  await connection();
  await requireStates(["active"]);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("member_export_data");
  if (error) {
    console.error("member data download failed", error.message);
    return new Response("Your data could not be read. Try again in a moment.", { status: 500 });
  }
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${myDataFileName(new Date())}"`,
      "Cache-Control": "no-store",
    },
  });
}
