import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { loadSession } from "@/lib/guard";
import { pageFor } from "@/lib/person-state";

export default function Home() {
  return (
    <Suspense fallback={<main><h1>BAN members platform</h1></main>}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  await connection();
  const session = await loadSession();
  if (session.signedIn) {
    redirect(session.isAdmin ? "/admin" : pageFor(session));
  }

  return (
    <main>
      <h1>BAN members platform</h1>
      <p>
        The members platform of the BEST Alumni Network. Apply here: an admin reviews your
        application, and once it is accepted you pay the yearly fee of €10 and become a member.
        Members sign in with a link sent by email, choose their mailing lists and join the
        WhatsApp community.
      </p>
      <p>
        <Link href="/apply">Apply for membership</Link>
      </p>
      <p>
        <Link href="/sign-in">Sign in</Link>
      </p>
    </main>
  );
}
