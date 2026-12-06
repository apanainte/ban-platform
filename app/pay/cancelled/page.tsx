import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { pageFor } from "@/lib/person-state";

export default function PayCancelledPage() {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Cancelled />
      </Suspense>
    </main>
  );
}

async function Cancelled() {
  await connection();
  const session = await requireStates(["accepted", "expired", "active"]);
  const back = pageFor(session);
  return (
    <>
      <AccountNav session={session} />
      <h1>Payment</h1>
      <p>The payment was not completed.</p>
      {session.state !== "active" ? <p><Link href={back}>Try again</Link></p> : null}
    </>
  );
}
