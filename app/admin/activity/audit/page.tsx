import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { auditPageNumber, loadAuditPage } from "@/lib/admin-audit";
import { formatUtcDateTime } from "@/lib/messages";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { ActivityTabs } from "../activity-tabs";

export default function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  return (
    <main>
      <h1>Activity</h1>
      <ActivityTabs current="/admin/activity/audit" />
      <p>Every admin action: who did what, to whom, and when.</p>
      <Suspense fallback={<p>Loading the audit log…</p>}>
        <Audit searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Audit({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await connection();
  await requireAdminPage();
  const params = await searchParams;
  const page = auditPageNumber(params.page);
  const { entries, hasOlder } = await loadAuditPage(await createSupabaseServerClient(), page);

  return (
    <>
      {entries.length === 0 ? <p>No rows on this page.</p> : null}
      {entries.length > 0 ? (
        <table>
          <thead>
            <tr>
              <th>When (UTC)</th>
              <th>Who</th>
              <th>Action</th>
              <th>On whom</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td>{formatUtcDateTime(new Date(entry.at))}</td>
                <td>{entry.actorName ?? "System"}</td>
                <td>{entry.action}</td>
                <td>{entry.targetName ?? ""}</td>
                <td>{entry.details ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {page > 1 || hasOlder ? (
        <p>
          {page > 1 ? (
            <Link href={page === 2 ? "/admin/activity/audit" : `/admin/activity/audit?page=${page - 1}`}>
              Newer
            </Link>
          ) : null}{" "}
          {hasOlder ? <Link href={`/admin/activity/audit?page=${page + 1}`}>Older</Link> : null}
        </p>
      ) : null}
    </>
  );
}
