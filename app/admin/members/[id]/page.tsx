import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadMemberDetails, loadPayments, type MemberDetails } from "@/lib/admin-member-page";
import { loadPerson, type AdminPerson } from "@/lib/admin-membership";
import { loadPersonGroups, type PersonGroups } from "@/lib/admin-todo";
import { formatUtcDate } from "@/lib/messages";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { setInCommunityAction, setInGroupAction } from "../../todo/actions";
import { reactivateAction, setNameAction, suspendAction } from "../actions";
import { Notice } from "../notice";
import { StateChip } from "../state-chip";
import { PaymentsTable } from "./payments-table";

type Params = Promise<{ id: string }>;
type Search = Promise<{ error?: string; saved?: string }>;

// One person, opened from the members list (R31). All editing of a person
// happens here, except payments and the end date, which are on the
// payments page.
export default function MemberPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Member params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Member({ params, searchParams }: { params: Params; searchParams: Search }) {
  await connection();
  await requireAdminPage();
  const { id } = await params;
  const { error, saved } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const [person, details] = await Promise.all([loadPerson(supabase, id), loadMemberDetails(supabase, id)]);
  if (!person || !details) {
    notFound();
  }
  const [groups, payments] = await Promise.all([loadPersonGroups(supabase, id), loadPayments(supabase, id)]);

  return (
    <>
      <p>
        <Link href="/admin/members">Members</Link>
      </p>
      <h1>{person.fullName}</h1>
      <Notice error={error} saved={saved} active={person.state === "active"} />
      <Details person={person} details={details} />
      <NameForm personId={id} details={details} />
      <h2>Payments</h2>
      <PaymentsTable payments={payments} />
      <p>
        <Link href={`/admin/members/${id}/payments`}>Record a payment or set the end date</Link>
      </p>
      <SuspendForms person={person} />
      <GroupTicks personId={id} groups={groups} />
    </>
  );
}

function Details({ person, details }: { person: AdminPerson; details: MemberDetails }) {
  return (
    <dl>
      <dt>State</dt>
      <dd>
        <StateChip state={person.state} />
        {person.endsAt ? `, end date ${formatUtcDate(person.endsAt)}` : ""}
      </dd>
      <dt>Member number</dt>
      <dd>{details.memberNumber ?? "none"}</dd>
      <dt>Emails</dt>
      <dd>{person.emails.join(", ") || "none"}</dd>
      <dt>WhatsApp</dt>
      <dd>{details.whatsapp ?? "none"}</dd>
      <dt>Lives in</dt>
      <dd>{details.location}</dd>
      <dt>Birthday</dt>
      <dd>{details.birthday}</dd>
      <dt>Local groups</dt>
      <dd>{details.localGroups.join(", ") || "none"}</dd>
      <dt>BEST alumnus</dt>
      <dd>{details.bestAlumnus ? "yes" : "no"}</dd>
      {details.connectionNote ? (
        <>
          <dt>How they are connected</dt>
          <dd>{details.connectionNote}</dd>
        </>
      ) : null}
    </dl>
  );
}

// R26: names from before the split may be wrong; the admin corrects them.
function NameForm({ personId, details }: { personId: string; details: MemberDetails }) {
  return (
    <>
      <h2>Name</h2>
      <form action={setNameAction}>
        <input type="hidden" name="personId" value={personId} />
        <label>
          First name
          <input name="firstName" type="text" defaultValue={details.firstName} required />
        </label>
        <label>
          Surname
          <input name="surname" type="text" defaultValue={details.surname} required />
        </label>
        <button type="submit">Save the name</button>
      </form>
    </>
  );
}

// R19. The form shown follows the status of the latest membership, the
// same thing the database function checks.
function SuspendForms({ person }: { person: AdminPerson }) {
  if (person.membershipStatus === "suspended") {
    return (
      <>
        <h2>Reactivate</h2>
        <p>Suspended. Reason: {person.membershipNote ?? "none recorded"}</p>
        <p>
          Reactivating brings back the same end date. It starts no Stripe renewal: after the end
          date the member renews themselves.
        </p>
        <form action={reactivateAction}>
          <input type="hidden" name="personId" value={person.id} />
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
        <h2>Suspend</h2>
        <p>This person is an admin. An admin can&apos;t be suspended: remove the admin role first.</p>
      </>
    );
  }
  return (
    <>
      <h2>Suspend</h2>
      <p>
        Suspending cancels their Stripe renewal at once, with no refund. They can&apos;t use the
        member area until they are reactivated, and they appear under &quot;to remove&quot;.
      </p>
      <form action={suspendAction}>
        <input type="hidden" name="personId" value={person.id} />
        <label>
          Reason
          <textarea name="reason" required rows={3} />
        </label>
        <button type="submit" className="danger">
          Suspend
        </button>
      </form>
    </>
  );
}

// R18. The same ticks as on the To do page, for one person, in both
// directions: a tick set by mistake is put right here.
function GroupTicks({ personId, groups }: { personId: string; groups: PersonGroups }) {
  return (
    <>
      <h2>Groups and community</h2>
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
                  <input type="hidden" name="from" value="member" />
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
                <input type="hidden" name="from" value="member" />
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
