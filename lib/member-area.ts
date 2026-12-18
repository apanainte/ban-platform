import type { SupabaseClient } from "@supabase/supabase-js";
import type { MemberEmail } from "./member-profile";

// Reads for the member pages. The client is the member's own session, so
// row-level security limits every read to their rows; each query still
// names the person, because an admin can read everyone.

export type MemberPayment = {
  paidOn: string;
  amount: string;
  currency: string;
  method: string;
};

export type MemberProfile = {
  firstName: string;
  surname: string;
  city: string;
  country: string;
  birthDay: number | null;
  birthMonth: number | null;
  linkedinUrl: string;
  privateAreaUrl: string;
  whatsapp: string;
  memberNumber: number | null;
  bestAlumnus: boolean;
  localGroups: string[];
  emails: MemberEmail[];
  payments: MemberPayment[];
  hasStripeCustomer: boolean;
};

export async function loadProfile(client: SupabaseClient, personId: string): Promise<MemberProfile> {
  const [person, groups, emails, payments, customer] = await Promise.all([
    client
      .from("people")
      .select(
        "first_name, surname, whatsapp_number, member_number, best_alumnus, location_city, location_country, birth_day, birth_month, linkedin_url, private_area_url",
      )
      .eq("id", personId)
      .single(),
    client.from("person_local_groups").select("local_groups (name)").eq("person_id", personId),
    client
      .from("emails")
      .select("id, address, is_primary")
      .eq("person_id", personId)
      .order("is_primary", { ascending: false })
      .order("address"),
    client
      .from("payments")
      .select("paid_on, amount, currency, method")
      .eq("person_id", personId)
      .order("paid_on", { ascending: false }),
    loadStripeCustomer(client, personId),
  ]);
  const failed = groups.error ?? emails.error ?? payments.error;
  if (person.error || failed) {
    throw person.error ?? failed;
  }
  return {
    firstName: person.data.first_name,
    surname: person.data.surname,
    city: person.data.location_city ?? "",
    country: person.data.location_country ?? "",
    birthDay: person.data.birth_day,
    birthMonth: person.data.birth_month,
    linkedinUrl: person.data.linkedin_url ?? "",
    privateAreaUrl: person.data.private_area_url ?? "",
    whatsapp: person.data.whatsapp_number ?? "",
    memberNumber: person.data.member_number,
    bestAlumnus: person.data.best_alumnus === true,
    localGroups: (groups.data ?? [])
      .flatMap((row) => {
        const group = row.local_groups as unknown as { name: string } | { name: string }[] | null;
        return Array.isArray(group) ? group.map((one) => one.name) : group ? [group.name] : [];
      })
      .sort((a, b) => a.localeCompare(b)),
    emails: (emails.data ?? []).map((row) => ({
      id: row.id,
      address: row.address,
      isPrimary: row.is_primary === true,
    })),
    payments: (payments.data ?? []).map((row) => ({
      paidOn: row.paid_on,
      amount: Number(row.amount).toFixed(2),
      currency: row.currency,
      method: row.method,
    })),
    hasStripeCustomer: customer !== null,
  };
}

// The webhook stores the customer on the membership; the first Pay click
// stores it on the person. Either one opens the portal.
export async function loadStripeCustomer(
  client: SupabaseClient,
  personId: string,
): Promise<string | null> {
  const [membership, person] = await Promise.all([
    client
      .from("memberships")
      .select("stripe_customer_id")
      .eq("person_id", personId)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    client.from("people").select("stripe_customer_id").eq("id", personId).single(),
  ]);
  if (membership.error) {
    throw membership.error;
  }
  if (person.error) {
    throw person.error;
  }
  return membership.data?.stripe_customer_id ?? person.data.stripe_customer_id ?? null;
}

// Every Stripe customer stored for the person, for account deletion: the
// one on the person and the ones on each membership.
export async function loadStripeCustomerIds(
  client: SupabaseClient,
  personId: string,
): Promise<string[]> {
  const [memberships, person] = await Promise.all([
    client.from("memberships").select("stripe_customer_id").eq("person_id", personId),
    client.from("people").select("stripe_customer_id").eq("id", personId).single(),
  ]);
  if (memberships.error) {
    throw memberships.error;
  }
  if (person.error) {
    throw person.error;
  }
  const ids = [
    person.data.stripe_customer_id,
    ...(memberships.data ?? []).map((row) => row.stripe_customer_id),
  ].filter((id): id is string => typeof id === "string" && id.length > 0);
  return [...new Set(ids)];
}

export async function loadMemberEmails(
  client: SupabaseClient,
  personId: string,
): Promise<MemberEmail[]> {
  const { data, error } = await client
    .from("emails")
    .select("id, address, is_primary")
    .eq("person_id", personId);
  if (error) {
    throw error;
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    address: row.address,
    isPrimary: row.is_primary === true,
  }));
}

export type MemberList = {
  id: string;
  name: string;
  groupAddress: string;
  description: string;
  wantsIt: boolean;
};

export async function loadLists(client: SupabaseClient, personId: string): Promise<MemberList[]> {
  const [lists, subscriptions] = await Promise.all([
    client.from("mailing_lists").select("id, name, group_address, description").order("name"),
    client
      .from("list_subscriptions")
      .select("mailing_list_id, wants_it")
      .eq("person_id", personId),
  ]);
  if (lists.error) {
    throw lists.error;
  }
  if (subscriptions.error) {
    throw subscriptions.error;
  }
  const wanted = new Set(
    (subscriptions.data ?? []).filter((row) => row.wants_it).map((row) => row.mailing_list_id),
  );
  return (lists.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    groupAddress: row.group_address,
    description: row.description,
    wantsIt: wanted.has(row.id),
  }));
}

export async function loadInviteOpenedAt(
  client: SupabaseClient,
  personId: string,
): Promise<Date | null> {
  const { data, error } = await client
    .from("whatsapp")
    .select("invite_opened_at")
    .eq("person_id", personId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data?.invite_opened_at ? new Date(data.invite_opened_at) : null;
}

// The invite link is read only on the server and never put in a page.
export function whatsappInviteUrl(value = process.env.WHATSAPP_INVITE_URL): string | null {
  const url = value?.trim() ?? "";
  return /^https:\/\/\S+$/.test(url) ? url : null;
}
