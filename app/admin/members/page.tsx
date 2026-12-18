import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  filterMembers,
  loadMembers,
  parseMemberQuery,
  type MemberRow,
} from "@/lib/admin-members";
import { formatUtcDate } from "@/lib/messages";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export default function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; state?: string; sort?: string }>;
}) {
  return (
    <main>
      <h1>Members</h1>
      <p>
        <Link href="/admin/people">Find a person by email, or add a member</Link>
      </p>
      <p>
        <a href="/admin/members/active.csv">Active members CSV</a>
      </p>
      <Suspense fallback={<p>Loading members…</p>}>
        <Members searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Members({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; state?: string; sort?: string }>;
}) {
  await connection();
  await requireAdminPage();
  const query = parseMemberQuery(await searchParams);
  const members = await loadMembers(await createSupabaseServerClient(), new Date());
  const shown = filterMembers(members, query);
  const listNames = members[0]?.lists.map((list) => list.name) ?? [];

  return (
    <>
      <form method="get" key={`${query.q}\0${query.state}\0${query.sort}`}>
        <label>
          Name or email
          <input name="q" type="search" defaultValue={query.q} />
        </label>
        <label>
          State
          <select name="state" defaultValue={query.state}>
            <option value="all">All</option>
            <option value="applied">Applied</option>
            <option value="accepted">Accepted</option>
            <option value="rejected">Rejected</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="suspended">Suspended</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
        <label>
          Sort
          <select name="sort" defaultValue={query.sort}>
            <option value="soonest">End date, soonest first</option>
            <option value="latest">End date, latest first</option>
          </select>
        </label>
        <button type="submit">Show</button>
      </form>
      <p>
        {shown.length} {shown.length === 1 ? "person" : "people"}
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Emails</th>
              <th>WhatsApp number</th>
              <th>Local groups</th>
              <th>State</th>
              <th>End date</th>
              <th>Last payment</th>
              {listNames.map((name) => (
                <th key={name}>{name}</th>
              ))}
              <th>WhatsApp</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((member) => (
              <tr key={member.id}>
                <td>
                  <PersonName member={member} />
                </td>
                <td>{member.emails.join(", ")}</td>
                <td>{member.whatsappNumber ?? ""}</td>
                <td>{member.localGroups.join(", ")}</td>
                <td>{member.state}</td>
                <td>{member.endsAt ? formatUtcDate(member.endsAt) : ""}</td>
                <td>{paymentText(member)}</td>
                {member.lists.map((list) => (
                  <td key={list.name}>
                    wants it: {list.wantsIt ? "yes" : "no"}
                    <br />
                    in group: {list.inGroup ? "yes" : "no"}
                  </td>
                ))}
                <td>
                  invite opened: {member.whatsapp.inviteOpenedAt ? formatUtcDate(member.whatsapp.inviteOpenedAt) : "no"}
                  <br />
                  in community: {member.whatsapp.inCommunityAt ? formatUtcDate(member.whatsapp.inCommunityAt) : "no"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function PersonName({ member }: { member: MemberRow }) {
  const email = member.emails[0];
  if (!email) {
    return member.fullName;
  }
  return <Link href={`/admin/people?email=${encodeURIComponent(email)}`}>{member.fullName}</Link>;
}

function paymentText(member: MemberRow): string {
  const payment = member.lastPayment;
  if (!payment) {
    return "";
  }
  const date = formatUtcDate(new Date(`${payment.paidOn}T00:00:00.000Z`));
  return `${date}, ${payment.amount} ${payment.currency}`;
}
