import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  filterMembers,
  loadMembers,
  memberStates,
  pageOf,
  parseMemberQuery,
  stateLabels,
  type MemberQuery,
  type MemberRow,
} from "@/lib/admin-members";
import { formatUtcDate } from "@/lib/messages";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { StateChip } from "./state-chip";

export default function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; state?: string; sort?: string; page?: string }>;
}) {
  return (
    <main>
      <h1>Members</h1>
      <p>
        <Link href="/admin/members/new">Add a member who never applied</Link>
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
  searchParams: Promise<{ q?: string; state?: string; sort?: string; page?: string }>;
}) {
  await connection();
  await requireAdminPage();
  const query = parseMemberQuery(await searchParams);
  const members = await loadMembers(await createSupabaseServerClient(), new Date());
  const matching = filterMembers(members, query);
  const { rows: shown, page, pages } = pageOf(matching, query.page);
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
            {memberStates
              .filter((state) => state !== "all")
              .map((state) => (
                <option key={state} value={state}>
                  {stateLabels[state]}
                </option>
              ))}
          </select>
        </label>
        <label>
          Sort
          <select name="sort" defaultValue={query.sort}>
            <option value="soonest">End date, soonest first</option>
            <option value="latest">End date, latest first</option>
          </select>
        </label>
        <button type="submit" className="secondary">
          Show
        </button>
      </form>
      <p>
        {matching.length} {matching.length === 1 ? "person" : "people"}
        {pages > 1 ? `, page ${page} of ${pages}` : ""}
      </p>
      <PageLinks query={query} page={page} pages={pages} />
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
                <td>
                  <StateChip state={member.state} />
                </td>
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

function PageLinks({ query, page, pages }: { query: MemberQuery; page: number; pages: number }) {
  if (pages <= 1) {
    return null;
  }
  const href = (to: number) =>
    `/admin/members?${new URLSearchParams({ q: query.q, state: query.state, sort: query.sort, page: String(to) })}`;
  return (
    <nav>
      {page > 1 ? <Link href={href(page - 1)}>Previous 50</Link> : null}
      {page < pages ? <Link href={href(page + 1)}>Next 50</Link> : null}
    </nav>
  );
}

function PersonName({ member }: { member: MemberRow }) {
  return <Link href={`/admin/members/${member.id}`}>{member.fullName}</Link>;
}

function paymentText(member: MemberRow): string {
  const payment = member.lastPayment;
  if (!payment) {
    return "";
  }
  const date = formatUtcDate(new Date(`${payment.paidOn}T00:00:00.000Z`));
  return `${date}, ${payment.amount} ${payment.currency}`;
}
