import { connection } from "next/server";
import { Suspense } from "react";
import { findPersonByEmail } from "@/lib/admin-membership";
import { formatUtcDate } from "@/lib/messages";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { addMemberAction, recordPaymentAction, setEndDateAction } from "./actions";

export default function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string; saved?: string }>;
}) {
  return (
    <main>
      <h1>People</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <People searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function People({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string; saved?: string }>;
}) {
  await connection();
  await requireAdminPage();
  const params = await searchParams;
  const email = params.email?.trim() ?? "";
  const person = email
    ? await findPersonByEmail(await createSupabaseServerClient(), email)
    : null;

  return (
    <>
      <form method="get">
        <label>
          Email
          <input name="email" type="email" defaultValue={email} required />
        </label>
        <button type="submit">Find</button>
      </form>
      <Notice error={params.error} saved={params.saved} />
      {email && !person ? <p>No person has this email.</p> : null}
      {person ? <PersonForms personId={person.id} email={person.emails[0] ?? email} person={person} /> : null}
      <AddMemberForm />
    </>
  );
}

function Notice({ error, saved }: { error?: string; saved?: string }) {
  if (saved === "end") {
    return <p>The end date is updated. No email was sent.</p>;
  }
  if (saved === "payment") {
    return <p>The payment is recorded.</p>;
  }
  if (saved === "add") {
    return <p>The member is added. A welcome email is in the outbox.</p>;
  }
  if (error === "end") {
    return <p className="error">The end date needs a date and a note.</p>;
  }
  if (error === "payment") {
    return <p className="error">The payment could not be recorded. Check the fields and the note.</p>;
  }
  if (error === "add") {
    return <p className="error">The member could not be added. Check the fields and the note.</p>;
  }
  return null;
}

function PersonForms({
  personId,
  email,
  person,
}: {
  personId: string;
  email: string;
  person: { fullName: string; emails: string[]; state: string; endsAt: Date | null };
}) {
  const endValue = person.endsAt ? person.endsAt.toISOString().slice(0, 10) : "";
  return (
    <article>
      <h2>{person.fullName}</h2>
      <p>Emails: {person.emails.join(", ")}</p>
      <p>
        State: {person.state}
        {person.endsAt ? `, end date ${formatUtcDate(person.endsAt)}` : ""}
      </p>
      <h3>Set the end date</h3>
      <p>A correction only. No email is sent.</p>
      <form action={setEndDateAction}>
        <input type="hidden" name="personId" value={personId} />
        <input type="hidden" name="email" value={email} />
        <label>
          End date
          <input name="endsAt" type="date" defaultValue={endValue} required />
        </label>
        <label>
          Note
          <textarea name="note" required rows={3} />
        </label>
        <button type="submit">Save the end date</button>
      </form>
      <h3>Record a payment</h3>
      <form action={recordPaymentAction}>
        <input type="hidden" name="personId" value={personId} />
        <input type="hidden" name="email" value={email} />
        <label>
          Method
          <select name="method" defaultValue="bank_transfer">
            <option value="bank_transfer">Bank transfer</option>
            <option value="manual">Manual</option>
          </select>
        </label>
        <label>
          Amount
          <input name="amount" type="number" min="0" step="0.01" required />
        </label>
        <label>
          Currency
          <input name="currency" type="text" defaultValue="EUR" maxLength={3} required />
        </label>
        <label>
          Date paid
          <input name="paidOn" type="date" required />
        </label>
        <label>
          Bank reference
          <input name="bankReference" type="text" />
        </label>
        <label>
          Membership end date
          <input name="endsAt" type="date" required />
        </label>
        <label>
          Note
          <textarea name="note" required rows={3} />
        </label>
        <button type="submit">Record the payment</button>
      </form>
    </article>
  );
}

function AddMemberForm() {
  return (
    <article>
      <h2>Add a member who never applied</h2>
      <form action={addMemberAction}>
        <label>
          Full name
          <input name="fullName" type="text" required />
        </label>
        <label>
          Email
          <input name="email" type="email" required />
        </label>
        <fieldset>
          <legend>BEST alumnus</legend>
          <label>
            <input name="bestAlumnus" type="radio" value="yes" required /> Yes
          </label>
          <label>
            <input name="bestAlumnus" type="radio" value="no" /> No
          </label>
        </fieldset>
        <label>
          How they are connected, if they are not a BEST alumnus
          <textarea name="connectionNote" rows={3} />
        </label>
        <label>
          End date
          <input name="endsAt" type="date" required />
        </label>
        <label>
          Note
          <textarea name="note" required rows={3} />
        </label>
        <button type="submit">Add the member</button>
      </form>
    </article>
  );
}
