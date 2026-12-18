import { connection } from "next/server";
import { Suspense } from "react";
import { LocationBirthdayFields } from "@/app/location-birthday-fields";
import { findPersonByEmail, type AdminPerson } from "@/lib/admin-membership";
import { loadPersonGroups, type PersonGroups } from "@/lib/admin-todo";
import { formatUtcDate } from "@/lib/messages";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { setInCommunityAction, setInGroupAction } from "../todo/actions";
import {
  addMemberAction,
  reactivateAction,
  recordPaymentAction,
  setEndDateAction,
  suspendAction,
} from "./actions";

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
  const supabase = await createSupabaseServerClient();
  const person = email ? await findPersonByEmail(supabase, email) : null;
  const groups = person ? await loadPersonGroups(supabase, person.id) : null;

  return (
    <>
      <form method="get">
        <label>
          Email
          <input name="email" type="email" defaultValue={email} required />
        </label>
        <button type="submit">Find</button>
      </form>
      <Notice error={params.error} saved={params.saved} active={person?.state === "active"} />
      {email && !person ? <p>No person has this email.</p> : null}
      {person && groups ? (
        <PersonForms
          personId={person.id}
          email={person.emails[0] ?? email}
          person={person}
          groups={groups}
        />
      ) : null}
      <AddMemberForm />
    </>
  );
}

function Notice({ error, saved, active }: { error?: string; saved?: string; active: boolean }) {
  if (saved === "suspend") {
    return <p>The member is suspended. Any Stripe renewal they had is cancelled.</p>;
  }
  if (saved === "reactivate") {
    return active ? (
      <p>The member is active again.</p>
    ) : (
      <p>The person is a member again, but their end date has passed. They can renew themselves.</p>
    );
  }
  if (saved === "added" || saved === "removed") {
    return <p>The tick is saved.</p>;
  }
  if (error === "reason") {
    return <p className="error">A reason is needed.</p>;
  }
  if (error === "stripe") {
    return (
      <p className="error">Stripe could not cancel the renewal. Nothing was changed. Try again later.</p>
    );
  }
  if (error === "suspend_refused") {
    return <p className="error">This person can&apos;t be suspended. Nothing was changed.</p>;
  }
  if (error === "suspend_failed") {
    return (
      <p className="error">
        The member could not be suspended. If they had a Stripe renewal, it is already cancelled.
        Try again.
      </p>
    );
  }
  if (error === "reactivate") {
    return <p className="error">The member could not be reactivated.</p>;
  }
  if (error === "tick") {
    return <p className="error">The tick could not be saved.</p>;
  }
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
  groups,
}: {
  personId: string;
  email: string;
  person: AdminPerson;
  groups: PersonGroups;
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
      <SuspendForms personId={personId} email={email} person={person} />
      <GroupTicks personId={personId} email={email} groups={groups} />
    </article>
  );
}

// R19. The form shown follows the status of the latest membership, the
// same thing the database function checks.
function SuspendForms({
  personId,
  email,
  person,
}: {
  personId: string;
  email: string;
  person: AdminPerson;
}) {
  if (person.membershipStatus === "suspended") {
    return (
      <>
        <h3>Reactivate</h3>
        <p>Suspended. Reason: {person.membershipNote ?? "none recorded"}</p>
        <p>
          Reactivating brings back the same end date. It starts no Stripe renewal: after the end
          date the member renews themselves.
        </p>
        <form action={reactivateAction}>
          <input type="hidden" name="personId" value={personId} />
          <input type="hidden" name="email" value={email} />
          <label>
            Reason
            <textarea name="reason" required rows={3} />
          </label>
          <button type="submit">Reactivate</button>
        </form>
      </>
    );
  }
  if (person.membershipStatus !== "member") {
    return null;
  }
  if (person.isAdmin) {
    return (
      <>
        <h3>Suspend</h3>
        <p>This person is an admin. An admin can&apos;t be suspended: remove the admin role first.</p>
      </>
    );
  }
  return (
    <>
      <h3>Suspend</h3>
      <p>
        Suspending cancels their Stripe renewal at once, with no refund. They can&apos;t use the
        member area until they are reactivated, and they appear under &quot;to remove&quot;.
      </p>
      <form action={suspendAction}>
        <input type="hidden" name="personId" value={personId} />
        <input type="hidden" name="email" value={email} />
        <label>
          Reason
          <textarea name="reason" required rows={3} />
        </label>
        <button type="submit">Suspend</button>
      </form>
    </>
  );
}

// R18. The same ticks as on the To do page, for one person, in both
// directions: a tick set by mistake is put right here.
function GroupTicks({
  personId,
  email,
  groups,
}: {
  personId: string;
  email: string;
  groups: PersonGroups;
}) {
  return (
    <>
      <h3>Groups and community</h3>
      <p>Tick only after you added or removed the person by hand.</p>
      <table>
        <thead>
          <tr>
            <th>Where</th>
            <th>Wants it</th>
            <th>Is in</th>
            <th>Tick</th>
          </tr>
        </thead>
        <tbody>
          {groups.lists.map((list) => (
            <tr key={list.id}>
              <td>{list.name}</td>
              <td>{list.wantsIt ? "yes" : "no"}</td>
              <td>{list.inGroup ? "yes" : "no"}</td>
              <td>
                <form action={setInGroupAction}>
                  <input type="hidden" name="from" value="people" />
                  <input type="hidden" name="email" value={email} />
                  <input type="hidden" name="personId" value={personId} />
                  <input type="hidden" name="listId" value={list.id} />
                  <input type="hidden" name="inGroup" value={list.inGroup ? "no" : "yes"} />
                  <button type="submit">
                    {list.inGroup ? "Mark as not in the group" : "Mark as in the group"}
                  </button>
                </form>
              </td>
            </tr>
          ))}
          <tr>
            <td>WhatsApp community</td>
            <td>{groups.whatsapp.inviteOpenedAt ? "invite opened" : "no"}</td>
            <td>{groups.whatsapp.inCommunityAt ? "yes" : "no"}</td>
            <td>
              <form action={setInCommunityAction}>
                <input type="hidden" name="from" value="people" />
                <input type="hidden" name="email" value={email} />
                <input type="hidden" name="personId" value={personId} />
                <input
                  type="hidden"
                  name="inCommunity"
                  value={groups.whatsapp.inCommunityAt ? "no" : "yes"}
                />
                <button type="submit">
                  {groups.whatsapp.inCommunityAt
                    ? "Mark as not in the community"
                    : "Mark as in the community"}
                </button>
              </form>
            </td>
          </tr>
        </tbody>
      </table>
    </>
  );
}

function AddMemberForm() {
  return (
    <article>
      <h2>Add a member who never applied</h2>
      <form action={addMemberAction}>
        <label>
          First name
          <input name="firstName" type="text" required />
        </label>
        <label>
          Surname
          <input name="surname" type="text" required />
        </label>
        <LocationBirthdayFields />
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
