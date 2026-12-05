import { connection } from "next/server";
import { Suspense } from "react";
import { loadOutbox } from "@/lib/review";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export default function OutboxPage() {
  return (
    <main>
      <h1>Outbox</h1>
      <p>These emails are stored here. Nothing is sent.</p>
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
      <p>{formatWhen(email.createdAt)} UTC</p>
      <p className="email-body">{email.body}</p>
    </article>
  ));
}

function formatWhen(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}
