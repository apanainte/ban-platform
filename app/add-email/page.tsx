import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { confirmAddEmailAction } from "./actions";

type Params = { token?: string; result?: string };

// R33. Opened from the link in the add-email message. Nobody needs to be
// signed in: the token proves the address.
export default function AddEmailPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <main>
      <h1>Add an email</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <AddEmail searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AddEmail({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const params = await searchParams;

  if (params.result === "added") {
    return (
      <p>
        The email is added to your account. You can now sign in with it. Go to{" "}
        <Link href="/members/account">My Account</Link>.
      </p>
    );
  }
  if (params.result === "invalid" || !params.token) {
    return (
      <p>
        This link no longer works. It can be used once, for 24 hours. Ask for a new one in{" "}
        <Link href="/members/account">My Account</Link>.
      </p>
    );
  }
  return (
    <form action={confirmAddEmailAction}>
      <input type="hidden" name="token" value={params.token} />
      <p>Press the button to add this address to your BEST Alumni Network account.</p>
      <p>
        <button type="submit">Add this email</button>
      </p>
    </form>
  );
}
