import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { loadProfile, type MemberPayment } from "@/lib/member-area";
import { formatUtcDate } from "@/lib/messages";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { openPortalAction } from "./actions";

const methods: Record<string, string> = {
  stripe: "Card (Stripe)",
  bank_transfer: "Bank transfer",
  manual: "Recorded by the board",
};

// The membership, its end date and the payments (R32: they stay here, not in
// My Account).
export default function MembersPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Member searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Member({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await connection();
  const session = await requireStates(["active"]);
  const { error } = await searchParams;
  const profile = await loadProfile(await createSupabaseServerClient(), session.personId);
  const until = session.endsAt ? formatUtcDate(session.endsAt) : "";
  return (
    <>
      <AccountNav session={session} />
      <h1>Membership</h1>
      {error === "portal" ? (
        <p className="error">The payment page could not be opened. Try again in a moment.</p>
      ) : null}
      <p>You are a member until {until}.</p>
      <ul>
        <li>
          <Link href="/members/account">My Account</Link>: your name, location, birthday, WhatsApp
          number, local groups, links and emails.
        </li>
        <li>
          <Link href="/members/lists">Mailing lists</Link>: choose the lists you want.
        </li>
        <li>
          <Link href="/members/whatsapp">WhatsApp community</Link>: the invite link.
        </li>
        <li>
          <Link href="/members/my-data">My data</Link>: download your data, or delete your account.
        </li>
      </ul>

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
