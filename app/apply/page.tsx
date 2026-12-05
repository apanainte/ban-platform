import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { listLocalGroups } from "@/lib/groups";
import { ApplyForm } from "./apply-form";

export default function ApplyPage() {
  return (
    <main>
      <h1>Apply for membership</h1>
      <p>There is no payment on this form. An admin reviews the application first.</p>
      <Suspense fallback={<p>Loading the form…</p>}>
        <ApplyFields />
      </Suspense>
      <p>
        <Link href="/">Back</Link>
      </p>
    </main>
  );
}

async function ApplyFields() {
  await connection();
  const groups = await listLocalGroups();
  return <ApplyForm groups={groups} />;
}
