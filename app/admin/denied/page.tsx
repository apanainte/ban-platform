import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { loadSession } from "@/lib/guard";
import { pageFor } from "@/lib/person-state";

export default function AdminDeniedPage() {
  return (
    <Suspense fallback={null}>
      <Denied />
    </Suspense>
  );
}

async function Denied() {
  await connection();
  const session = await loadSession();
  if (!session.signedIn) {
    redirect("/sign-in");
  }
  redirect(session.isAdmin ? "/admin" : pageFor(session));
  return null;
}
