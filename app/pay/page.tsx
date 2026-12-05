import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { startCheckoutAction } from "./actions";

export default function PayPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Pay searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Pay({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await connection();
  const session = await requireStates(["accepted"]);
  const params = await searchParams;
  return (
    <>
      <AccountNav session={session} />
      <h1>Pay</h1>
      <p>One step is left to become a member: the yearly fee of €10.</p>
      {params.error === "price" ? (
        <p className="error">The membership price is not set up yet.</p>
      ) : null}
      {params.error === "checkout" ? (
        <p className="error">The payment page could not be opened. Try again in a moment.</p>
      ) : null}
      <form action={startCheckoutAction}>
        <button type="submit">Pay the yearly fee</button>
      </form>
    </>
  );
}
