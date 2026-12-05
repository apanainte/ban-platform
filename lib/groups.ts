import { createSupabaseClient } from "./supabase";

export type LocalGroupOption = {
  id: string;
  name: string;
};

export async function listLocalGroups(): Promise<LocalGroupOption[]> {
  const supabase = createSupabaseClient();
  const { data, error } = await supabase
    .from("local_groups")
    .select("id, name")
    .order("name");

  if (error) {
    throw error;
  }

  return data ?? [];
}
