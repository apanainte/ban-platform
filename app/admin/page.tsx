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
      <h1>Applications to review</h1>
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
      {applications.length === 0 ? <p>No applications are waiting.</p> : null}
      {applications.map((application) => (
        <ApplicationCard key={application.id} application={application} />
      ))}
    </>
  );
}

function ApplicationCard({ application }: { application: ReviewApplication }) {
  return (
    <article>
      {!application.bestAlumnus ? <p className="mark">Not a BEST alumnus</p> : null}
      <h2>{application.fullName}</h2>
      <p>Applied {formatUtcDateTime(new Date(application.appliedAt))}</p>
      <p>Email: {application.email}</p>
      <p>Lives in: {application.location}</p>
      <p>Birthday: {application.birthday}</p>
      <p>WhatsApp: {application.whatsapp ?? "—"}</p>
      <p>BEST alumnus: {application.bestAlumnus ? "Yes" : "No"}</p>
      {application.connectionNote ? (
        <p>How they are connected: {application.connectionNote}</p>
      ) : null}
      <p>Local groups: {application.localGroups.join(", ") || "—"}</p>
      <p>
        LinkedIn:{" "}
        {application.linkedinUrl ? (
          <a href={application.linkedinUrl}>{application.linkedinUrl}</a>
        ) : (
          "—"
        )}
      </p>
      <p>
        BEST Private Area:{" "}
        {application.privateAreaUrl ? (
          <a href={application.privateAreaUrl}>{application.privateAreaUrl}</a>
        ) : (
          "—"
        )}
      </p>
      {application.comments ? <p>Comments: {application.comments}</p> : null}
      <form action={acceptApplicationAction}>
        <input type="hidden" name="applicationId" value={application.id} />
        <button type="submit">Accept</button>
      </form>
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
    </article>
  );
}
