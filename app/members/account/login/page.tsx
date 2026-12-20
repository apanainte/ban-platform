import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { loadProfile, type MemberProfile } from "@/lib/member-area";
import { emailRemoval } from "@/lib/member-profile";
import { addEmailRequestedMessage } from "@/lib/messages";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  addEmailAction,
  deleteAccountAction,
  removeEmailAction,
  setPrimaryEmailAction,
  turnOffListsAction,
} from "../../actions";
import { AccountTabs } from "../account-tabs";

type Params = { error?: string; saved?: string };

const errors: Record<string, string> = {
  save: "Your lists could not be changed. Try again in a moment.",
  email: "That email could not be changed. Try again in a moment.",
  last: "You need at least one email, so this one stays.",
  signed_in: "You are signed in with this email, so it stays. Sign in with another one to remove it.",
  add_email: "Something went wrong. Try again in a moment.",
  add_email_invalid: "Enter an email address, for example name@example.com.",
  add_email_too_many: "You asked for 5 links today. Try again tomorrow.",
  confirm: "Tick the box to confirm that you want to delete your account.",
  stripe: "Your account could not be deleted. Please try again later.",
  delete: "Your account could not be deleted. Please try again later.",
  admin: "Ask another admin to remove your admin role first.",
};

const saved: Record<string, string> = {
  all_off: "Every list is off.",
  primary: "Your primary email is changed.",
  removed: "The email is removed. It can no longer sign in.",
  add_email: addEmailRequestedMessage,
};

// My Account, third tab (R32): the emails you sign in with (R10, R33), then
// your data: download it or delete the account (R13).
export default function LoginPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Login searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Login({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const session = await requireStates(["active"]);
  const params = await searchParams;
  const profile = await loadProfile(await createSupabaseServerClient(), session.personId);
  const error = params.error ? errors[params.error] : undefined;
  const notice = params.saved ? saved[params.saved] : undefined;

  return (
    <>
      <AccountNav session={session} />
      <AccountTabs current="Login, email and data" />
      {error ? <p className="error">{error}</p> : null}
      {notice ? <p className="notice">{notice}</p> : null}

      <h2>Emails</h2>
      <p>You can sign in with any of these.</p>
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

      <h2>Download my data</h2>
      <p>
        One JSON file with everything we store about you: your profile, emails, local groups,
        application, memberships, payments, consents, mailing lists, WhatsApp and the emails we
        wrote to you.
      </p>
      <p>
        <a href="/members/my-data/download" download>
          Download my data
        </a>
      </p>

      <h2>Mailing lists</h2>
      <form action={turnOffListsAction}>
        <input type="hidden" name="from" value="login" />
        <p>
          <button type="submit" className="secondary">
            Turn off every list
          </button>
        </p>
      </form>

      <h2>Delete my account</h2>
      <p>Deleting your account:</p>
      <ul>
        <li>cancels your yearly renewal in Stripe at once, with no refund;</li>
        <li>
          removes your name, emails, WhatsApp number, local groups, mailing list choices and the
          emails we wrote to you;
        </li>
        <li>keeps your payments for accounting, without your name, email or phone;</li>
        <li>
          keeps your primary email for each mailing list group you are in, and your WhatsApp
          number if you are in the community, only until an admin has removed you from them;
        </li>
        <li>signs you out, and none of your emails can sign in again.</li>
      </ul>
      {session.isAdmin ? (
        <p>You are an admin. Ask another admin to remove your admin role first.</p>
      ) : (
        <form action={deleteAccountAction}>
          <p>
            <label>
              <input type="checkbox" name="confirm" value="yes" required /> I understand this
              cannot be undone
            </label>
          </p>
          <p>
            <button type="submit" className="danger">
              Delete my account
            </button>
          </p>
        </form>
      )}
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
