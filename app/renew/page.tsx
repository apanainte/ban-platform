import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { formatUtcDate } from "@/lib/messages";
import { renewalIsRetrying } from "@/lib/renewal-retry";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { startCheckoutAction } from "@/app/pay/actions";
import { openPortalAction } from "@/app/members/actions";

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
  // R43: while Stripe retries the card, a new payment would charge twice;
  // the member updates the card instead.
  if (await renewalIsRetrying(await createSupabaseServerClient(), session.personId)) {
    return (
      <>
        <AccountNav session={session} />
        <h1>Your renewal payment failed</h1>
        <p>
          Your membership ended on {ended} because the yearly payment did not go through. Stripe will try
          your card again over the next days. Update your card and the next try renews your membership.
        </p>
        {params.error === "portal" ? (
          <p className="error">The card page could not be opened. Try again in a moment.</p>
        ) : null}
        <form action={openPortalAction}>
          <button type="submit">Update your card</button>
        </form>
      </>
    );
  }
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
