import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

type Params = { token_hash?: string };

// R45. The sign-in link opens this page. Only the button signs in: some
// email systems open every link in an email to check it, and that must not
// use up the link or the code (ADR-028).
export default function ConfirmSignInPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <main>
      <h1>Sign in to BAN</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <Confirm searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Confirm({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const { token_hash: tokenHash } = await searchParams;
  if (!tokenHash) {
    return (
      <p>
        This sign-in link is not complete. <Link href="/sign-in">Ask for a new one</Link>.
      </p>
    );
  }
  return (
    <form action="/auth/confirm" method="post">
      <input type="hidden" name="token_hash" value={tokenHash} />
      <p>Press the button to sign in to your BEST Alumni Network account.</p>
      <p>
        <button type="submit">Sign in</button>
      </p>
    </form>
  );
}
