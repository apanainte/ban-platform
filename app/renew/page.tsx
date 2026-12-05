import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { formatUtcDate } from "@/lib/messages";
import { startCheckoutAction } from "@/app/pay/actions";

export default function RenewPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Renew searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Renew({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await connection();
  const session = await requireStates(["expired"]);
  const params = await searchParams;
  const ended = session.endsAt ? formatUtcDate(session.endsAt) : "";
  return (
    <>
      <AccountNav session={session} />
      <h1>Renew</h1>
      <p>Your membership ended on {ended}.</p>
      {params.error === "price" ? (
        <p className="error">The membership price is not set up yet.</p>
      ) : null}
      {params.error === "checkout" ? (
        <p className="error">The payment page could not be opened. Try again in a moment.</p>
      ) : null}
      <form action={startCheckoutAction}>
        <button type="submit">Renew</button>
      </form>
    </>
  );
}
