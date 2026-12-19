import type { SupabaseClient } from "@supabase/supabase-js";
import { formatBirthday, formatLocation } from "./location-birthday";
import { acceptedEmail, rejectedEmail } from "./messages";

export type ReviewApplication = {
  id: string;
  appliedAt: string;
  fullName: string;
  location: string;
  birthday: string;
  email: string;
  whatsapp: string | null;
  bestAlumnus: boolean;
  connectionNote: string | null;
  linkedinUrl: string | null;
  privateAreaUrl: string | null;
  comments: string | null;
  localGroups: string[];
};

export type OutboxEmail = {
  id: string;
  toAddress: string;
  template: string;
  subject: string;
  body: string;
  createdAt: string;
  delivery: string;
  sentAt: string | null;
};

type QueueRow = {
  id: string;
  applied_at: string;
  people: {
    full_name: string;
    location_city: string | null;
    location_country: string | null;
    birth_day: number | null;
    birth_month: number | null;
    whatsapp_number: string | null;
    best_alumnus: boolean;
    connection_note: string | null;
    linkedin_url: string | null;
    private_area_url: string | null;
    comments: string | null;
    emails: { address: string; is_primary: boolean }[];
    person_local_groups: { local_groups: { name: string } | null }[];
  } | null;
};

export async function loadReviewQueue(supabase: SupabaseClient): Promise<ReviewApplication[]> {
  const { data, error } = await supabase
    .from("applications")
    .select(
      `
      id,
      applied_at,
      people!applications_person_id_fkey (
        full_name,
        location_city,
        location_country,
        birth_day,
        birth_month,
        whatsapp_number,
        best_alumnus,
        connection_note,
        linkedin_url,
        private_area_url,
        comments,
        emails (address, is_primary),
        person_local_groups (local_groups (name))
      )
    `,
    )
    .eq("status", "applied")
    .order("applied_at", { ascending: true });

  if (error) {
    throw error;
  }

  return ((data ?? []) as unknown as QueueRow[]).flatMap((row) => {
    const person = row.people;
    if (!person) {
      return [];
    }
    const primary = person.emails.find((email) => email.is_primary) ?? person.emails[0];
    return [
      {
        id: row.id,
        appliedAt: row.applied_at,
        fullName: person.full_name,
        location: formatLocation(person.location_city, person.location_country),
        birthday: formatBirthday(person.birth_day, person.birth_month),
        email: primary?.address ?? "",
        whatsapp: person.whatsapp_number,
        bestAlumnus: person.best_alumnus,
        connectionNote: person.connection_note,
        linkedinUrl: person.linkedin_url,
        privateAreaUrl: person.private_area_url,
        comments: person.comments,
        localGroups: person.person_local_groups
          .map((link) => link.local_groups?.name)
          .filter((name): name is string => Boolean(name))
          .sort((a, b) => a.localeCompare(b)),
      },
    ];
  });
}

// The number beside Applications in the admin menu (R29).
export async function countApplicationsToReview(supabase: SupabaseClient): Promise<number> {
  const { count, error } = await supabase
    .from("applications")
    .select("id", { count: "exact", head: true })
    .eq("status", "applied");
  if (error) {
    throw error;
  }
  return count ?? 0;
}

export async function loadOutbox(supabase: SupabaseClient): Promise<OutboxEmail[]> {
  const { data, error } = await supabase
    .from("outbox")
    .select("id, to_address, template, subject, body, created_at, delivery, sent_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    toAddress: row.to_address,
    template: row.template,
    subject: row.subject,
    body: row.body,
    createdAt: row.created_at,
    delivery: row.delivery,
    sentAt: row.sent_at,
  }));
}

export async function decideApplication(
  supabase: SupabaseClient,
  applicationId: string,
  decision: "accepted" | "rejected",
  reason: string | null,
): Promise<void> {
  const { data: admin, error: adminError } = await supabase.rpc("is_admin");
  if (adminError) {
    throw adminError;
  }
  if (admin !== true) {
    throw new Error("not admin");
  }

  const name = await applicantName(supabase, applicationId);
  const email = decision === "accepted" ? acceptedEmail(name) : rejectedEmail(name);
  const { error } = await supabase.rpc("review_application", {
    p_application_id: applicationId,
    p_decision: decision,
    p_reason: reason,
    p_subject: email.subject,
    p_body: email.body,
  });

  if (error) {
    throw error;
  }
}

// Emails greet by first name (R26).
async function applicantName(supabase: SupabaseClient, applicationId: string): Promise<string> {
  const { data, error } = await supabase
    .from("applications")
    .select("people!applications_person_id_fkey(first_name)")
    .eq("id", applicationId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  const people = data?.people as { first_name: string } | { first_name: string }[] | null;
  const name = Array.isArray(people) ? people[0]?.first_name : people?.first_name;
  if (!name) {
    throw new Error("not awaiting review");
  }
  return name;
}
