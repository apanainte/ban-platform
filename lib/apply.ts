import type { SupabaseClient } from "@supabase/supabase-js";
import { isBanEmail, type ValidApplication } from "./application";
import {
  alreadyAppliedEmail,
  applicationReceivedEmail,
  consentStatement,
  consentVersion,
  type KnownPlace,
} from "./messages";

export type SubmitOutcome = "created" | "known" | "ignored";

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
  siteUrl: string | null,
  now = new Date(),
): Promise<SubmitOutcome> {
  const received = applicationReceivedEmail(value.fullName);
  const { data, error } = await secret.rpc("submit_application", {
    p_full_name: value.fullName,
    p_email: value.email,
    p_whatsapp: value.whatsapp,
    p_best_alumnus: value.bestAlumnus,
    p_connection_note: value.connectionNote,
    p_linkedin_url: value.linkedinUrl,
    p_private_area_url: value.privateAreaUrl,
    p_local_group_ids: value.localGroupIds,
    p_consent_statement: consentStatement,
    p_consent_version: consentVersion,
    p_received_subject: received.subject,
    p_received_body: received.body,
  });

  if (error) {
    // A brand-new @bestalumni.net address cannot be stored as a personal
    // email. The page stays the same, and nothing is written.
    if (isBanEmail(value.email) && /ban address/i.test(error.message)) {
      return "ignored";
    }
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
  const already = alreadyAppliedEmail(row.full_name ?? value.fullName, place, siteUrl, now);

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
