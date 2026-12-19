import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  countByState,
  filterMembers,
  loadMembers,
  memberStates,
  membersHref,
  pageOf,
  parseMemberQuery,
  stateLabels,
  type MemberQuery,
  type MemberRow,
  type MemberStateFilter,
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
      <div className="page-head">
        <h1>Members</h1>
        <p className="actions">
          <a className="button secondary" href="/admin/members/active.csv">
            Active members CSV
          </a>
          <Link className="button" href="/admin/members/new">
            Add a member
          </Link>
        </p>
      </div>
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

  return (
    <>
      <StateChips query={query} counts={countByState(members, query.q)} />
      <form method="get" className="inline" key={`${query.q}\0${query.state}\0${query.sort}`}>
        <input type="hidden" name="state" value={query.state} />
        <label>
          Name or email
          <input name="q" type="search" defaultValue={query.q} />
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
        <table className="fits">
          <thead>
            <tr>
              <th>Name</th>
              <th>Emails</th>
              <th>Local groups</th>
              <th>End date</th>
              <th>State</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((member) => (
              <tr key={member.id}>
                <td className="nowrap">
                  <PersonName member={member} />
                </td>
                <td>{member.emails.join(", ")}</td>
                <td>{member.localGroups.join(", ")}</td>
                <td className="nowrap">{member.endsAt ? formatUtcDate(member.endsAt) : ""}</td>
                <td>
                  <StateChip state={member.state} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// R30: one chip per state, with the board's words and how many people
// match the search; the chip of the list shown is marked.
function StateChips({ query, counts }: { query: MemberQuery; counts: Record<MemberStateFilter, number> }) {
  return (
    <nav aria-label="Filter by state" className="filters">
      {memberStates.map((state) => (
        <Link
          key={state}
          href={membersHref({ ...query, state })}
          aria-current={state === query.state ? "page" : undefined}
        >
          {state === "all" ? "All" : stateLabels[state]} <span className="count">{counts[state]}</span>
          <span className="visually-hidden">{counts[state] === 1 ? " person" : " people"}</span>
        </Link>
      ))}
    </nav>
  );
}

function PageLinks({ query, page, pages }: { query: MemberQuery; page: number; pages: number }) {
  if (pages <= 1) {
    return null;
  }
  const href = (to: number) => membersHref(query, to);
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
