import Link from "next/link";

// Shown after a member deletes their account (R13). Nobody is signed in here.
export default function AccountDeletedPage() {
  return (
    <main>
      <h1>Your account is deleted.</h1>
      <p>
        Your personal data is removed. Your payments stay in our records for accounting, without
        your name, email or phone.
      </p>
      <p>
        <Link href="/">Home</Link>
      </p>
    </main>
  );
}
