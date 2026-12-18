import type { SupabaseClient } from "@supabase/supabase-js";
import { isPersonId } from "./admin-membership";
import { formatBirthday, formatLocation } from "./location-birthday";

// What the member page (R31) shows besides AdminPerson: the profile and the
// payments. Read with the admin's own session; row-level security lets an
// admin read every person.

export type MemberDetails = {
  firstName: string;
  surname: string;
  memberNumber: number | null;
  whatsapp: string | null;
  location: string;
  birthday: string;
  bestAlumnus: boolean;
  connectionNote: string | null;
  localGroups: string[];
};

export type AdminPayment = {
  paidOn: string;
  amount: string;
  currency: string;
  method: string;
  bankReference: string | null;
};

type GroupLink = { local_groups: { name: string } | { name: string }[] | null };

export async function loadMemberDetails(
  supabase: SupabaseClient,
  personId: string,
): Promise<MemberDetails | null> {
  if (!isPersonId(personId)) {
    return null;
  }
  const { data, error } = await supabase
    .from("people")
    .select(
      `first_name, surname, member_number, whatsapp_number, location_city, location_country,
       birth_day, birth_month, best_alumnus, connection_note, person_local_groups (local_groups (name))`,
    )
    .eq("id", personId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    return null;
  }
  const links = (data.person_local_groups ?? []) as GroupLink[];
  return {
    firstName: data.first_name,
    surname: data.surname,
    memberNumber: data.member_number,
    whatsapp: data.whatsapp_number,
    location: formatLocation(data.location_city, data.location_country),
    birthday: formatBirthday(data.birth_day, data.birth_month),
    bestAlumnus: data.best_alumnus === true,
    connectionNote: data.connection_note,
    localGroups: links
      .flatMap((link) =>
        Array.isArray(link.local_groups) ? link.local_groups : link.local_groups ? [link.local_groups] : [],
      )
      .map((group) => group.name)
      .sort((a, b) => a.localeCompare(b, "en")),
  };
}

export async function loadPayments(
  supabase: SupabaseClient,
  personId: string,
): Promise<AdminPayment[]> {
  if (!isPersonId(personId)) {
    return [];
  }
  const { data, error } = await supabase
    .from("payments")
    .select("paid_on, amount, currency, method, bank_reference")
    .eq("person_id", personId)
    .order("paid_on", { ascending: false });
  if (error) {
    throw error;
  }
  return (data ?? []).map((row) => ({
    paidOn: row.paid_on,
    amount: Number(row.amount).toFixed(2),
    currency: row.currency,
    method: row.method,
    bankReference: row.bank_reference,
  }));
}
