import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { listLocalGroups } from "@/lib/groups";
import { requireStates } from "@/lib/guard";
import { loadProfile, type MemberProfile } from "@/lib/member-area";
import { emailRemoval } from "@/lib/member-profile";
import { contactEmail, formatUtcDate } from "@/lib/messages";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  openPortalAction,
  removeEmailAction,
  setPrimaryEmailAction,
  updateProfileAction,
} from "../actions";

type Params = { error?: string; saved?: string };

const errors: Record<string, string> = {
  name: "Enter your full name (at most 200 characters).",
  whatsapp: "Enter a WhatsApp number with the country code, for example +34 600 000 001.",
  groups: "Choose at least one local BEST group.",
  save: "Your changes could not be saved. Try again in a moment.",
  email: "That email could not be changed. Try again in a moment.",
  last: "You need at least one email, so this one stays.",
  signed_in: "You are signed in with this email, so it stays. Sign in with another one to remove it.",
  portal: "The payment page could not be opened. Try again in a moment.",
};

const saved: Record<string, string> = {
  profile: "Your profile is saved.",
  primary: "Your primary email is changed.",
  removed: "The email is removed. It can no longer sign in.",
};

const methods: Record<string, string> = {
  stripe: "Card (Stripe)",
  bank_transfer: "Bank transfer",
  manual: "Recorded by the board",
};

export default function ProfilePage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Profile searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Profile({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const session = await requireStates(["active"]);
  const params = await searchParams;
  const [profile, groups] = await Promise.all([
    loadProfile(await createSupabaseServerClient(), session.personId),
    listLocalGroups(),
  ]);
  const until = session.endsAt ? formatUtcDate(session.endsAt) : "";
  const error = params.error ? errors[params.error] : undefined;
  const notice = params.saved ? saved[params.saved] : undefined;

  return (
    <>
      <AccountNav session={session} />
      <h1>Profile</h1>
      {error ? <p className="error">{error}</p> : null}
      {notice ? <p>{notice}</p> : null}
      <p>
        Member number: {profile.memberNumber ?? "not set"}. BEST alumnus:{" "}
        {profile.bestAlumnus ? "yes" : "no"}. You are a member until {until}.
      </p>

      <form action={updateProfileAction}>
        <label>
          Full name
          <input name="fullName" defaultValue={profile.fullName} autoComplete="name" required />
        </label>
        <label>
          WhatsApp number
          <input name="whatsapp" defaultValue={profile.whatsapp} autoComplete="tel" required />
        </label>
        <fieldset>
          <legend>Local BEST group(s)</legend>
          {groups.map((group) => (
            <label key={group.id}>
              <input
                type="checkbox"
                name="localGroupIds"
                value={group.id}
                defaultChecked={profile.localGroupIds.includes(group.id)}
              />{" "}
              {group.name}
            </label>
          ))}
        </fieldset>
        <p>
          <button type="submit">Save</button>
        </p>
      </form>

      <h2>Emails</h2>
      <Emails profile={profile} signedInAddress={session.email} />
      <p>To add an address, write to {contactEmail}.</p>

      <h2>Payments</h2>
      <Payments profile={profile} />
      {profile.hasStripeCustomer ? (
        <form action={openPortalAction}>
          <p>Change your card, see your invoices or stop the yearly renewal on Stripe.</p>
          <button type="submit">Manage payment and renewal</button>
        </form>
      ) : null}
    </>
  );
}

function Emails({ profile, signedInAddress }: { profile: MemberProfile; signedInAddress: string }) {
  return (
    <ul>
      {profile.emails.map((email) => (
        <li key={email.id}>
          {email.address}
          {email.isPrimary ? " (primary)" : null}
          {email.address === signedInAddress ? " (you are signed in with this one)" : null}
          {email.isPrimary ? null : (
            <form action={setPrimaryEmailAction}>
              <input type="hidden" name="emailId" value={email.id} />
              <button type="submit">Make primary</button>
            </form>
          )}
          {emailRemoval(profile.emails, email.id, signedInAddress) === "ok" ? (
            <form action={removeEmailAction}>
              <input type="hidden" name="emailId" value={email.id} />
              <button type="submit">Remove</button>
            </form>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function Payments({ profile }: { profile: MemberProfile }) {
  if (profile.payments.length === 0) {
    return <p>No payments are recorded.</p>;
  }
  return (
    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Amount</th>
          <th>Method</th>
        </tr>
      </thead>
      <tbody>
        {profile.payments.map((payment, index) => (
          <tr key={`${payment.paidOn}-${index}`}>
            <td>{formatUtcDate(new Date(`${payment.paidOn}T00:00:00Z`))}</td>
            <td>
              {payment.amount} {payment.currency}
            </td>
            <td>{methods[payment.method] ?? payment.method}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
