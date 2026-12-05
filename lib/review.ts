import type { SupabaseClient } from "@supabase/supabase-js";
import { acceptedEmailBody, rejectedEmailBody } from "./messages";

export type ReviewApplication = {
  id: string;
  appliedAt: string;
  fullName: string;
  email: string;
  whatsapp: string | null;
  bestAlumnus: boolean;
  connectionNote: string | null;
  linkedinUrl: string | null;
  privateAreaUrl: string | null;
  localGroups: string[];
};

export type OutboxEmail = {
  id: string;
  toAddress: string;
  template: string;
  body: string;
  createdAt: string;
};

type QueueRow = {
  id: string;
  applied_at: string;
  people: {
    full_name: string;
    whatsapp_number: string | null;
    best_alumnus: boolean;
    connection_note: string | null;
    linkedin_url: string | null;
    private_area_url: string | null;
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
        whatsapp_number,
        best_alumnus,
        connection_note,
        linkedin_url,
        private_area_url,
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
        email: primary?.address ?? "",
        whatsapp: person.whatsapp_number,
        bestAlumnus: person.best_alumnus,
        connectionNote: person.connection_note,
        linkedinUrl: person.linkedin_url,
        privateAreaUrl: person.private_area_url,
        localGroups: person.person_local_groups
          .map((link) => link.local_groups?.name)
          .filter((name): name is string => Boolean(name))
          .sort((a, b) => a.localeCompare(b)),
      },
    ];
  });
}

export async function loadOutbox(supabase: SupabaseClient): Promise<OutboxEmail[]> {
  const { data, error } = await supabase
    .from("outbox")
    .select("id, to_address, template, body, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    toAddress: row.to_address,
    template: row.template,
    body: row.body,
    createdAt: row.created_at,
  }));
}

export async function decideApplication(
  supabase: SupabaseClient,
  applicationId: string,
  decision: "accepted" | "rejected",
  reason: string | null,
  siteUrl: string | null,
): Promise<void> {
  const { data: admin, error: adminError } = await supabase.rpc("is_admin");
  if (adminError) {
    throw adminError;
  }
  if (admin !== true) {
    throw new Error("not admin");
  }

  const body = decision === "accepted" ? acceptedEmailBody(siteUrl) : rejectedEmailBody();
  const { error } = await supabase.rpc("review_application", {
    p_application_id: applicationId,
    p_decision: decision,
    p_reason: reason,
    p_body: body,
  });

  if (error) {
    throw error;
  }
}
