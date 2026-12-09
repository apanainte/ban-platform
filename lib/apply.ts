import type { SupabaseClient } from "@supabase/supabase-js";
import { isBanEmail, personalEmailError, type ValidApplication } from "./application";
import {
  alreadyAppliedEmail,
  applicationReceivedEmail,
  consentVersion,
  storedConsent,
  type KnownPlace,
} from "./messages";

export type SubmitOutcome = "created" | "known";

type SubmitRow = {
  outcome: "created" | "known";
  person_id: string;
  full_name?: string | null;
  application_status?: "applied" | "accepted" | "rejected" | null;
  membership_status?: "member" | "suspended" | "cancelled" | null;
  membership_end?: string | null;
};

export async function submitApplication(
  secret: SupabaseClient,
  value: ValidApplication,
  now = new Date(),
): Promise<SubmitOutcome> {
  if (isBanEmail(value.email)) {
    throw new Error(personalEmailError);
  }

  const received = applicationReceivedEmail(value.fullName);
  const { data, error } = await secret.rpc("submit_application", {
    p_full_name: value.fullName,
    p_email: value.email,
    p_whatsapp: value.whatsapp,
    p_best_alumnus: value.bestAlumnus,
    p_connection_note: value.connectionNote,
    p_linkedin_url: value.linkedinUrl,
    p_private_area_url: value.privateAreaUrl,
    p_local_group_names: value.localGroupNames,
    p_comments: value.comments,
    p_consent_statement: storedConsent,
    p_consent_version: consentVersion,
    p_received_subject: received.subject,
    p_received_body: received.body,
  });

  if (error) {
    throw error;
  }

  const row = data as SubmitRow;
  if (row.outcome === "created") {
    return "created";
  }

  const place: KnownPlace = {
    applicationStatus: row.application_status ?? null,
    membershipStatus: row.membership_status ?? null,
    membershipEnd: row.membership_end ? new Date(row.membership_end) : null,
  };
  const already = alreadyAppliedEmail(row.full_name ?? value.fullName, place, now);

  const { error: outboxError } = await secret.from("outbox").insert({
    person_id: row.person_id,
    to_address: value.email,
    template: "already_applied",
    subject: already.subject,
    body: already.body,
  });

  if (outboxError) {
    throw outboxError;
  }

  return "known";
}
