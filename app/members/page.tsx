import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { formatUtcDate } from "@/lib/messages";

export default function MembersPage() {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Member />
      </Suspense>
    </main>
  );
}

async function Member() {
  await connection();
  const session = await requireStates(["active"]);
  const until = session.endsAt ? formatUtcDate(session.endsAt) : "";
  return (
    <>
      <AccountNav session={session} />
      <h1>Membership</h1>
      <p>You are a member until {until}.</p>
    </>
  );
}
