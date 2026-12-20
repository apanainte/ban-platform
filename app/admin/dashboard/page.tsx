import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import {
  buildDashboard,
  formatMoney,
  incomeSince,
  loadIncome,
  loadLeftEvents,
  monthStartUtc,
} from "@/lib/admin-dashboard";
import { loadMembers, type MemberRow } from "@/lib/admin-members";
import { buildTodo, loadPendingRemovals } from "@/lib/admin-todo";
import { formatUtcDate } from "@/lib/messages";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { TodoLists } from "./todo-lists";

type Params = { error?: string; saved?: string };

export default function DashboardPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <main>
      <h1>Dashboard</h1>
      <Suspense fallback={<p>Loading the dashboard…</p>}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Dashboard({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  await requireAdminPage();
  const params = await searchParams;
  const now = new Date();
  const supabase = await createSupabaseServerClient();
  const [members, events, pending, income] = await Promise.all([
    loadMembers(supabase, now),
    loadLeftEvents(supabase, monthStartUtc(now)),
    loadPendingRemovals(supabase),
    loadIncome(supabase, now),
  ]);
  const dashboard = buildDashboard(members, events, now);
  const month = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(now);
  const { counts } = dashboard;

  return (
    <>
      <h2>People by state</h2>
      <ul className="stats">
        <li><Link href="/admin">Applications to review: {counts.applied}</Link></li>
        <li><Link href="/admin/members?state=accepted">Accepted, not paid yet: {counts.accepted}</Link></li>
        <li><Link href="/admin/members?state=active">Active: {counts.active}</Link></li>
        <li><Link href="/admin/members?state=expired">Expired: {counts.expired}</Link></li>
        <li><Link href="/admin/members?state=suspended">Suspended: {counts.suspended}</Link></li>
      </ul>
      <h2>Income in the last 12 months</h2>
      <p className="meta">
        Every payment recorded from {formatUtcDate(new Date(`${incomeSince(now)}T00:00:00.000Z`))} to today, by
        Stripe or by hand. Waived years are not counted, and refunds made in Stripe are not taken off.
      </p>
      {income.length === 0 ? <p>No payments.</p> : null}
      <ul className="stats">
        {income.map((total) => (
          <li key={total.currency} className="stat">
            <strong>{formatMoney(total)}</strong> from {total.payments}{" "}
            {total.payments === 1 ? "payment" : "payments"}
          </li>
        ))}
      </ul>
      <h2>Joined in {month}</h2>
      <SimpleTable
        headings={["Name", "Joined"]}
        rows={dashboard.joined.map((row) => ({
          id: row.member.id,
          cells: [personName(row.member), formatUtcDate(row.at)],
        }))}
      />
      <h2>Left in {month}</h2>
      <SimpleTable
        headings={["Name", "Why", "Date"]}
        rows={dashboard.left.map((row) => ({
          id: row.member.id,
          cells: [personName(row.member), row.why, formatUtcDate(row.at)],
        }))}
      />
      <h2>Expiring in the next 30 days</h2>
      <SimpleTable
        headings={["Name", "End date"]}
        rows={dashboard.expiringSoon.map((member) => ({
          id: member.id,
          cells: [personName(member), member.endsAt ? formatUtcDate(member.endsAt) : ""],
        }))}
      />
      <TodoLists sections={buildTodo(members, pending)} saved={params.saved} error={params.error} />
    </>
  );
}

function SimpleTable({
  headings,
  rows,
}: {
  headings: string[];
  rows: { id: string; cells: ReactNode[] }[];
}) {
  return (
    <table>
      <thead>
        <tr>
          {headings.map((heading) => <th key={heading}>{heading}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td colSpan={headings.length}>Nobody.</td>
          </tr>
        ) : (
          rows.map((row) => (
            <tr key={row.id}>
              {row.cells.map((cell, index) => <td key={headings[index]}>{cell}</td>)}
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

function personName(member: MemberRow) {
  return <Link href={`/admin/members/${member.id}`}>{member.fullName}</Link>;
}
