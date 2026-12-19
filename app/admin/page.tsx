import { connection } from "next/server";
import { Suspense } from "react";
import { formatUtcDateTime } from "@/lib/messages";
import { loadReviewQueue, type ReviewApplication } from "@/lib/review";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { acceptApplicationAction, rejectApplicationAction } from "./actions";

export default function ReviewQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main>
      <h1>Applications</h1>
      <Suspense fallback={<p>Loading the queue…</p>}>
        <Queue searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Queue({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await connection();
  await requireAdminPage();
  const params = await searchParams;
  const applications = await loadReviewQueue(await createSupabaseServerClient());

  return (
    <>
      {params.error === "reason" ? (
        <p className="error">A rejection needs a reason. Only admins can see it.</p>
      ) : null}
      {params.error === "1" ? (
        <p className="error">That application is no longer waiting for review.</p>
      ) : null}
      <p className="meta">
        {applications.length === 0
          ? "No applications are waiting."
          : `${applications.length} waiting for review, oldest first. Nobody is turned away by the platform: an admin decides each one.`}
      </p>
      {applications.map((application) => (
        <ApplicationCard key={application.id} application={application} />
      ))}
    </>
  );
}

// One waiting application (R4), as a card in the board mock-up's style
// (ADR-027): the name with a chip that marks a BEST alumnus or not, how a
// non-alumnus is connected, every field, then Accept and Reject. Reject
// opens to ask for the reason, which only admins see.
function ApplicationCard({ application }: { application: ReviewApplication }) {
  return (
    <article className="application">
      <div className="application-head">
        <h2>{application.fullName}</h2>
        <span className={`chip ${application.bestAlumnus ? "chip-green" : "chip-yellow"}`}>
          {application.bestAlumnus ? "BEST alumnus" : "Not a BEST alumnus"}
        </span>
      </div>
      <p className="meta">Applied {formatUtcDateTime(new Date(application.appliedAt))}</p>
      {application.connectionNote ? (
        <p className="connection">
          <strong>How they are connected:</strong> {application.connectionNote}
        </p>
      ) : null}
      <dl>
        <dt>Email</dt>
        <dd>{application.email}</dd>
        <dt>WhatsApp</dt>
        <dd>{application.whatsapp ?? "—"}</dd>
        <dt>Lives in</dt>
        <dd>{application.location}</dd>
        <dt>Birthday</dt>
        <dd>{application.birthday}</dd>
        <dt>Local groups</dt>
        <dd>{application.localGroups.join(", ") || "—"}</dd>
        <dt>BEST alumnus</dt>
        <dd>{application.bestAlumnus ? "Yes" : "No"}</dd>
        <dt>LinkedIn</dt>
        <dd>
          {application.linkedinUrl ? <a href={application.linkedinUrl}>{application.linkedinUrl}</a> : "—"}
        </dd>
        <dt>BEST Private Area</dt>
        <dd>
          {application.privateAreaUrl ? (
            <a href={application.privateAreaUrl}>{application.privateAreaUrl}</a>
          ) : (
            "—"
          )}
        </dd>
        {application.comments ? (
          <>
            <dt>Comments</dt>
            <dd>{application.comments}</dd>
          </>
        ) : null}
      </dl>
      <div className="application-actions">
        <form action={acceptApplicationAction}>
          <input type="hidden" name="applicationId" value={application.id} />
          <button type="submit">Accept</button>
        </form>
        <details>
          <summary>Reject…</summary>
          <form action={rejectApplicationAction}>
            <input type="hidden" name="applicationId" value={application.id} />
            <label>
              Reason for rejecting (admins only, not sent to the applicant)
              <textarea name="reason" required rows={3} />
            </label>
            <button type="submit" className="danger">
              Reject
            </button>
          </form>
        </details>
      </div>
    </article>
  );
}
