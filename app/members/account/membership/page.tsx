import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { loadProfile, type MemberPayment } from "@/lib/member-area";
import { formatUtcDate } from "@/lib/messages";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { openPortalAction } from "../../actions";
import { AccountTabs } from "../account-tabs";

const methods: Record<string, string> = {
  stripe: "Card (Stripe)",
  bank_transfer: "Bank transfer",
  cash: "Cash",
  waived: "Waived by the board",
  manual: "Recorded by the board",
};

// My Account, second tab (R32): the membership, its end date, the payments
// and the way to Stripe to change the card or stop the renewal.
export default function MembershipPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Membership searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Membership({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await connection();
  const session = await requireStates(["active"]);
  const { error } = await searchParams;
  const profile = await loadProfile(await createSupabaseServerClient(), session.personId);
  const until = session.endsAt ? formatUtcDate(session.endsAt) : "";
  return (
    <>
      <AccountNav session={session} />
      <AccountTabs current="Membership and payments" />
      {error === "portal" ? (
        <p className="error">The payment page could not be opened. Try again in a moment.</p>
      ) : null}
      <p className="meta">
        <span className="chip chip-green">Active</span>
        <span>You are a member until {until}.</span>
      </p>
      <dl>
        <dt>Member number</dt>
        <dd>{profile.memberNumber ?? "not set"}</dd>
        <dt>BEST alumnus</dt>
        <dd>{profile.bestAlumnus ? "yes" : "no"}</dd>
      </dl>

      <h2>Payments</h2>
      <Payments payments={profile.payments} />
      {profile.hasStripeCustomer ? (
        <form action={openPortalAction}>
          <p>Change your card, see your invoices or stop the yearly renewal on Stripe.</p>
          <button type="submit">Manage payment and renewal</button>
        </form>
      ) : null}
    </>
  );
}

function Payments({ payments }: { payments: MemberPayment[] }) {
  if (payments.length === 0) {
    return <p>No payments are recorded.</p>;
  }
  return (
    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Amount</th>
          <th>Method</th>
        </tr>
      </thead>
      <tbody>
        {payments.map((payment, index) => (
          <tr key={`${payment.paidOn}-${index}`}>
            <td>{formatUtcDate(new Date(`${payment.paidOn}T00:00:00Z`))}</td>
            <td>
              {payment.amount} {payment.currency}
            </td>
            <td>{methods[payment.method] ?? payment.method}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
