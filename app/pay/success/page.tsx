import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { formatUtcDate } from "@/lib/messages";

export default function PaySuccessPage() {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Success />
      </Suspense>
    </main>
  );
}

async function Success() {
  await connection();
  const session = await requireStates(["accepted", "expired", "active"]);
  return (
    <>
      <AccountNav session={session} />
      <h1>Payment</h1>
      <p>The payment is being confirmed. We will write to you when it is done.</p>
      {session.state === "active" && session.endsAt ? (
        <p>You are a member until {formatUtcDate(session.endsAt)}.</p>
      ) : null}
      {session.state === "active" ? (
        <p>
          <Link href="/members/account/membership">Go to your membership</Link>
        </p>
      ) : (
        <p>
          This takes a few seconds. <Link href="/pay/success">Check again</Link>
        </p>
      )}
    </>
  );
}
