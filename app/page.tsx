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
        <Link href="/apply">Apply for membership</Link>
      </p>
      <p>
        <Link href="/sign-in">Sign in</Link>
      </p>
    </main>
  );
}
