import Link from "next/link";
import { Suspense } from "react";
import { SignInForm } from "./sign-in-form";

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main className="sign-in">
      <h1>Sign in to BAN</h1>
      <p className="muted">
        No password: we email you a sign-in link. Use any email BAN knows.
      </p>
      <Suspense fallback={null}>
        <SignInNotice searchParams={searchParams} />
      </Suspense>
      <SignInForm />
      <p>
        Not a member yet? <Link href="/apply">Join BAN</Link>
      </p>
    </main>
  );
}

async function SignInNotice({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  if (!params.error) {
    return null;
  }
  return (
    <p className="error" role="alert">
      This sign-in link is not valid or has expired.
    </p>
  );
}
