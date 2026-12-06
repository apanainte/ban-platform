import Link from "next/link";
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
      <ul>
        <li>
          <Link href="/members/profile">Profile</Link>: your name, WhatsApp number, local groups,
          emails and payments.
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
    </>
  );
}
