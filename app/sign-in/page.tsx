import Link from "next/link";
import { Suspense } from "react";
import { SignInForm } from "./sign-in-form";

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main>
      <h1>Sign in</h1>
      <Suspense fallback={null}>
        <SignInNotice searchParams={searchParams} />
      </Suspense>
      <SignInForm />
      <p>
        <Link href="/">Back</Link>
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
  return <p>This sign-in link is not valid or has expired.</p>;
}
