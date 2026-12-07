import type { SupabaseClient } from "@supabase/supabase-js";
import type { MemberRow } from "./admin-members";

// The to-add and to-remove lists (R18), for each mailing list and for the
// WhatsApp community. An admin adds or removes the person by hand, then
// ticks the row. A deleted account leaves a pending removal: the address or
// the number, with no link to the person (R13).

export type PendingRemoval = {
  id: string;
  // Empty means the WhatsApp community.
  listId: string | null;
  contact: string;
};

export type TodoRow = {
  key: string;
  // One of the two is set: a person still stored, or a deleted account.
  personId: string | null;
  pendingId: string | null;
  name: string;
  // The primary email, for the link to the person. Empty for a deleted account.
  email: string | null;
  // The email for a mailing list, the number for WhatsApp. Empty when unknown.
  contact: string;
  // Only on "to remove".
  reason: string | null;
};

export type TodoSection = {
  // The mailing list id, or "whatsapp".
  key: string;
  listId: string | null;
  name: string;
  contactLabel: "email" | "WhatsApp";
  toAdd: TodoRow[];
  toRemove: TodoRow[];
};

export type TodoKind = "add" | "remove";

export const whatsappKey = "whatsapp";
const deletedName = "Deleted member";
const deletedReason = "account deleted";

// To add: an active member who wants in and is not in. To remove: someone
// who is in and is no longer active, or is active and no longer wants it.
// WhatsApp has no "wants it" to turn off. Opening the invite counts as
// wanting in, for "to add" only: an active member who is in the community
// stays in it, also one who never opened the invite here, such as a member
// who joined before the platform. So WhatsApp removes only who is not active.
// The reason on "to remove" is the state of the person, whatever it is:
// someone who never became a member can have been ticked in by mistake.
// The lists come from the first member, since every member carries one entry
// per mailing list.
export function buildTodo(
  members: readonly MemberRow[],
  pending: readonly PendingRemoval[],
): TodoSection[] {
  const lists = members[0]?.lists.map(({ id, name }) => ({ id, name })) ?? [];
  const sections: TodoSection[] = lists.map((list) => {
    const toAdd: TodoRow[] = [];
    const toRemove: TodoRow[] = [];
    for (const member of members) {
      const entry = member.lists.find((item) => item.id === list.id);
      if (!entry) {
        continue;
      }
      const active = member.state === "active";
      if (active && entry.wantsIt && !entry.inGroup) {
        toAdd.push(personRow(member, member.emails[0] ?? "", null));
      }
      if (entry.inGroup && !(active && entry.wantsIt)) {
        toRemove.push(personRow(member, member.emails[0] ?? "", removeReason(member)));
      }
    }
    return {
      key: list.id,
      listId: list.id,
      name: list.name,
      contactLabel: "email",
      toAdd: sorted(toAdd),
      toRemove: sorted([...toRemove, ...pendingRows(pending, list.id)]),
    };
  });

  const toAdd: TodoRow[] = [];
  const toRemove: TodoRow[] = [];
  for (const member of members) {
    const active = member.state === "active";
    const number = member.whatsappNumber?.trim() ?? "";
    if (active && member.whatsapp.inviteOpenedAt && !member.whatsapp.inCommunityAt) {
      toAdd.push(personRow(member, number, null));
    }
    if (member.whatsapp.inCommunityAt && !active) {
      toRemove.push(personRow(member, number, removeReason(member)));
    }
  }
  sections.push({
    key: whatsappKey,
    listId: null,
    name: "WhatsApp community",
    contactLabel: "WhatsApp",
    toAdd: sorted(toAdd),
    toRemove: sorted([...toRemove, ...pendingRows(pending, null)]),
  });
  return sections;
}

export function parseTodoKind(value: string | null | undefined): TodoKind | null {
  return value === "add" || value === "remove" ? value : null;
}

export function todoCsvHeader(section: TodoSection): string[] {
  return ["name", section.contactLabel];
}

// A row with no email or no number is left out: there is nothing to paste.
export function todoCsvRows(rows: readonly TodoRow[]): string[][] {
  return rows.filter((row) => row.contact.length > 0).map((row) => [row.name, row.contact]);
}

export function todoFileName(section: TodoSection, kind: TodoKind, now: Date): string {
  const slug = section.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `ban-to-${kind}-${slug || "list"}-${now.toISOString().slice(0, 10)}.csv`;
}

export async function loadPendingRemovals(supabase: SupabaseClient): Promise<PendingRemoval[]> {
  const { data, error } = await supabase
    .from("pending_removals")
    .select("id, mailing_list_id, contact")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) {
    throw error;
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    listId: row.mailing_list_id,
    contact: row.contact,
  }));
}

export type PersonGroups = {
  lists: { id: string; name: string; wantsIt: boolean; inGroup: boolean }[];
  whatsapp: { inviteOpenedAt: Date | null; inCommunityAt: Date | null };
};

// The ticks of one person, for the People page, where a wrong tick is put right.
export async function loadPersonGroups(
  supabase: SupabaseClient,
  personId: string,
): Promise<PersonGroups> {
  const [lists, subscriptions, whatsapp] = await Promise.all([
    supabase.from("mailing_lists").select("id, name").order("name"),
    supabase
      .from("list_subscriptions")
      .select("mailing_list_id, wants_it, in_group")
      .eq("person_id", personId),
    supabase
      .from("whatsapp")
      .select("invite_opened_at, in_community_at")
      .eq("person_id", personId)
      .maybeSingle(),
  ]);
  const failed = lists.error ?? subscriptions.error ?? whatsapp.error;
  if (failed) {
    throw failed;
  }
  const byList = new Map((subscriptions.data ?? []).map((row) => [row.mailing_list_id, row]));
  return {
    lists: (lists.data ?? []).map((list) => ({
      id: list.id,
      name: list.name,
      wantsIt: byList.get(list.id)?.wants_it === true,
      inGroup: byList.get(list.id)?.in_group === true,
    })),
    whatsapp: {
      inviteOpenedAt: whatsapp.data?.invite_opened_at
        ? new Date(whatsapp.data.invite_opened_at)
        : null,
      inCommunityAt: whatsapp.data?.in_community_at
        ? new Date(whatsapp.data.in_community_at)
        : null,
    },
  };
}

// The three ticks. Each database function checks the admin role and writes
// the audit row. A tick that changes nothing is not an error.
export async function setInGroup(
  supabase: SupabaseClient,
  input: { personId: string; listId: string; inGroup: boolean },
): Promise<void> {
  const { error } = await supabase.rpc("admin_set_in_group", {
    p_person_id: input.personId,
    p_mailing_list_id: input.listId,
    p_in_group: input.inGroup,
  });
  if (error) {
    throw error;
  }
}

export async function setInCommunity(
  supabase: SupabaseClient,
  input: { personId: string; inCommunity: boolean },
): Promise<void> {
  const { error } = await supabase.rpc("admin_set_in_community", {
    p_person_id: input.personId,
    p_in: input.inCommunity,
  });
  if (error) {
    throw error;
  }
}

export async function clearPendingRemoval(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.rpc("admin_clear_pending_removal", { p_id: id });
  if (error) {
    throw error;
  }
}

function personRow(member: MemberRow, contact: string, reason: string | null): TodoRow {
  return {
    key: member.id,
    personId: member.id,
    pendingId: null,
    name: member.fullName,
    email: member.emails[0] ?? null,
    contact,
    reason,
  };
}

function pendingRows(pending: readonly PendingRemoval[], listId: string | null): TodoRow[] {
  return pending
    .filter((row) => row.listId === listId)
    .map((row) => ({
      key: row.id,
      personId: null,
      pendingId: row.id,
      name: deletedName,
      email: null,
      contact: row.contact,
      reason: deletedReason,
    }));
}

function removeReason(member: MemberRow): string {
  return member.state === "active" ? "no longer wants it" : member.state;
}

function sorted(rows: TodoRow[]): TodoRow[] {
  return rows.sort(
    (a, b) =>
      a.name.localeCompare(b.name, "en") ||
      a.contact.localeCompare(b.contact, "en") ||
      a.key.localeCompare(b.key),
  );
}
