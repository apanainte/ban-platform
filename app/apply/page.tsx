import Link from "next/link";
import { ApplyForm } from "./apply-form";

export default function ApplyPage() {
  return (
    <main>
      <h1>Apply for membership</h1>
      <p>There is no payment on this form. An admin reviews the application first.</p>
      <ApplyForm />
      <p>
        <Link href="/">Back</Link>
      </p>
    </main>
  );
}
