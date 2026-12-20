import Link from "next/link";
import { ApplyForm } from "./apply-form";

export default function ApplyPage() {
  return (
    <main>
      <h1>Join BEST Alumni Network</h1>
      <p className="muted">
        One form, a few minutes. There is no payment on this form: an admin
        reviews your application first, and you pay the €10 yearly fee once it
        is accepted.
      </p>
      <ApplyForm />
      <p>
        Already a member? <Link href="/sign-in">Sign in</Link>
      </p>
    </main>
  );
}
