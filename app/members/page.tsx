import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { formatUtcDate } from "@/lib/messages";

// The member home page. The mock-up's cards for the mailing lists and the
// WhatsApp community come next (step 6 of the mock-up merge); the
// membership and payments are in My Account (R32).
export default function MembersPage() {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Home />
      </Suspense>
    </main>
  );
}

async function Home() {
  await connection();
  const session = await requireStates(["active"]);
  const until = session.endsAt ? formatUtcDate(session.endsAt) : "";
  return (
    <>
      <AccountNav session={session} />
      <h1>Good to see you, {session.firstName}</h1>
      <p className="meta">
        <span className="chip chip-green">Active</span>
        <span>You are a member until {until}.</span>
      </p>
      <ul>
        <li>
          <Link href="/members/lists">Mailing lists</Link>: choose the lists you want.
        </li>
        <li>
          <Link href="/members/whatsapp">WhatsApp community</Link>: the invite link.
        </li>
        <li>
          <Link href="/members/account">My Account</Link>: your details, your membership and
          payments, your emails and your data.
        </li>
      </ul>
    </>
  );
}
