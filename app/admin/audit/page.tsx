import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { auditPageNumber, loadAuditPage } from "@/lib/admin-audit";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export default function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  return (
    <main>
      <h1>Audit</h1>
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
                <td>{formatWhen(entry.at)}</td>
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
            <Link href={page === 2 ? "/admin/audit" : `/admin/audit?page=${page - 1}`}>Newer</Link>
          ) : null}{" "}
          {hasOlder ? <Link href={`/admin/audit?page=${page + 1}`}>Older</Link> : null}
        </p>
      ) : null}
    </>
  );
}

function formatWhen(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}
