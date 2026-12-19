import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { LocationBirthdayFields } from "@/app/location-birthday-fields";
import { localGroupsHint } from "@/lib/application";
import { requireStates } from "@/lib/guard";
import { loadProfile, type MemberProfile } from "@/lib/member-area";
import { emailRemoval } from "@/lib/member-profile";
import { addEmailRequestedMessage } from "@/lib/messages";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  addEmailAction,
  removeEmailAction,
  setPrimaryEmailAction,
  updateProfileAction,
} from "../actions";

type Params = { error?: string; saved?: string };

const errors: Record<string, string> = {
  name: "Enter your first name and surname (at most 100 characters each).",
  whatsapp: "Enter a WhatsApp number with the country code, for example +34 600 000 001.",
  groups: "Write at least one local BEST group.",
  group_list: "Write at most 10 local groups, separated by commas.",
  save: "Your changes could not be saved. Try again in a moment.",
  email: "That email could not be changed. Try again in a moment.",
  last: "You need at least one email, so this one stays.",
  signed_in: "You are signed in with this email, so it stays. Sign in with another one to remove it.",
  place: "Enter the city and country you live in, and the day and month of your birthday.",
  linkedin: "Enter a LinkedIn profile URL (linkedin.com/in/…), or leave it empty.",
  private_area: "Enter a link starting with http:// or https://, or leave it empty.",
  add_email: "Something went wrong. Try again in a moment.",
  add_email_invalid: "Enter an email address, for example name@example.com.",
  add_email_too_many: "You asked for 5 links today. Try again tomorrow.",
};

const saved: Record<string, string> = {
  profile: "Your account is saved.",
  primary: "Your primary email is changed.",
  removed: "The email is removed. It can no longer sign in.",
  add_email: addEmailRequestedMessage,
};

export default function AccountPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Account searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Account({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const session = await requireStates(["active"]);
  const params = await searchParams;
  const profile = await loadProfile(await createSupabaseServerClient(), session.personId);
  const error = params.error ? errors[params.error] : undefined;
  const notice = params.saved ? saved[params.saved] : undefined;

  return (
    <>
      <AccountNav session={session} />
      <h1>My Account</h1>
      {error ? <p className="error">{error}</p> : null}
      {notice ? <p>{notice}</p> : null}
      <p>
        Member number: {profile.memberNumber ?? "not set"}. BEST alumnus:{" "}
        {profile.bestAlumnus ? "yes" : "no"}.
      </p>

      <form action={updateProfileAction}>
        <label>
          First name
          <input
            name="firstName"
            defaultValue={profile.firstName}
            autoComplete="given-name"
            required
          />
        </label>
        <label>
          Surname
          <input name="surname" defaultValue={profile.surname} autoComplete="family-name" required />
        </label>
        <label>
          WhatsApp number
          <input name="whatsapp" defaultValue={profile.whatsapp} autoComplete="tel" required />
        </label>
        <label>
          Local BEST group(s)
          <input name="localGroups" defaultValue={profile.localGroups.join(", ")} />
        </label>
        <p>{localGroupsHint}</p>
        <LocationBirthdayFields
          values={{
            city: profile.city,
            country: profile.country,
            birthDay: profile.birthDay,
            birthMonth: profile.birthMonth,
          }}
        />
        <label>
          LinkedIn profile (optional)
          <input name="linkedinUrl" type="url" defaultValue={profile.linkedinUrl} />
        </label>
        <label>
          BEST Private Area link (optional)
          <input name="privateAreaUrl" type="url" defaultValue={profile.privateAreaUrl} />
        </label>
        <p>
          <button type="submit">Save</button>
        </p>
      </form>

      <h2>Emails</h2>
      <Emails profile={profile} signedInAddress={session.email} />
      <form action={addEmailAction}>
        <label>
          Add an email
          <input name="address" type="email" required autoComplete="email" />
        </label>
        <p>We send a link to it. The address can sign in once you open the link.</p>
        <p>
          <button type="submit">Send the link</button>
        </p>
      </form>

      <p>
        Your membership, its end date and your payments are on the{" "}
        <Link href="/members">Membership</Link> page.
      </p>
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
              <button type="submit" className="secondary">
                Make primary
              </button>
            </form>
          )}
          {emailRemoval(profile.emails, email.id, signedInAddress) === "ok" ? (
            <form action={removeEmailAction}>
              <input type="hidden" name="emailId" value={email.id} />
              <button type="submit" className="danger">
                Remove
              </button>
            </form>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
