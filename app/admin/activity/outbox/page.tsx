import { connection } from "next/server";
import { Suspense } from "react";
import { formatUtcDateTime } from "@/lib/messages";
import { loadOutbox } from "@/lib/review";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { ActivityTabs } from "../activity-tabs";

export default function OutboxPage() {
  return (
    <main>
      <h1>Activity</h1>
      <ActivityTabs current="/admin/activity/outbox" />
      <p>
        Every email the platform writes is stored here. When sending is on, new
        emails are also sent; each shows whether it was.
      </p>
      <Suspense fallback={<p>Loading the outbox…</p>}>
        <OutboxList />
      </Suspense>
    </main>
  );
}

async function OutboxList() {
  await connection();
  await requireAdminPage();
  const emails = await loadOutbox(await createSupabaseServerClient());

  if (emails.length === 0) {
    return <p>No emails yet.</p>;
  }

  return emails.map((email) => (
    <article key={email.id}>
      <h2>{email.subject}</h2>
      <p>{email.template}</p>
      <p>To: {email.toAddress}</p>
      <p>{formatUtcDateTime(new Date(email.createdAt))} UTC</p>
      <p>
        Delivery: {email.delivery}
        {email.sentAt ? `, ${formatUtcDateTime(new Date(email.sentAt))} UTC` : ""}
      </p>
      <p className="email-body">{email.body}</p>
    </article>
  ));
}
