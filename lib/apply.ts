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

export const alreadyAppliedGapMs = 24 * 60 * 60 * 1000;

type SubmitRow = {
  outcome: "created" | "known";
  person_id: string;
  first_name?: string | null;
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

  const received = applicationReceivedEmail(value.firstName);
  const { data, error } = await secret.rpc("submit_application", {
    p_first_name: value.firstName,
    p_surname: value.surname,
    p_city: value.city,
    p_country: value.country,
    p_birth_day: value.birthDay,
    p_birth_month: value.birthMonth,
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
  const already = alreadyAppliedEmail(row.first_name ?? value.firstName, place, now);

  // R47: at most one such email per address a day, however often the form
  // is sent with it. The page answers the same either way (R3).
  const { data: recent, error: recentError } = await secret
    .from("outbox")
    .select("id")
    .eq("to_address", value.email)
    .eq("template", "already_applied")
    .gt("created_at", new Date(now.getTime() - alreadyAppliedGapMs).toISOString())
    .limit(1);
  if (recentError) {
    throw recentError;
  }
  if (recent && recent.length > 0) {
    return "known";
  }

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
