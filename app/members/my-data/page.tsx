import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { deleteAccountAction, turnOffListsAction } from "../actions";

type Params = { error?: string; saved?: string };

const errors: Record<string, string> = {
  save: "Your lists could not be changed. Try again in a moment.",
  confirm: "Tick the box to confirm that you want to delete your account.",
  stripe: "Your account could not be deleted. Please try again later.",
  delete: "Your account could not be deleted. Please try again later.",
  admin: "Ask another admin to remove your admin role first.",
};

export default function MyDataPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <MyData searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function MyData({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const session = await requireStates(["active"]);
  const params = await searchParams;
  const error = params.error ? errors[params.error] : undefined;

  return (
    <>
      <AccountNav session={session} />
      <h1>My data</h1>
      {error ? <p className="error">{error}</p> : null}
      {params.saved === "all_off" ? <p>Every list is off.</p> : null}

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
        <input type="hidden" name="from" value="my-data" />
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
