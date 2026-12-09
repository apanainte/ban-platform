import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { signOutAction } from "@/app/auth/actions";
import { loadSession } from "@/lib/guard";
import { pageFor } from "@/lib/person-state";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={null}>
        <AdminNav />
      </Suspense>
      {children}
    </>
  );
}

async function AdminNav() {
  await connection();
  const session = await loadSession();
  if (!session.signedIn || !session.isAdmin) {
    return null;
  }

  return (
    <nav>
      <Link href="/admin/dashboard">Dashboard</Link>
      <Link href="/admin">Review queue</Link>
      <Link href="/admin/people">People</Link>
      <Link href="/admin/members">Members</Link>
      <Link href="/admin/todo">To do</Link>
      <Link href="/admin/outbox">Outbox</Link>
      <Link href="/admin/audit">Audit</Link>
      <Link href={pageFor(session)}>
        {session.state === "accepted" ? "Pay" : session.state === "expired" ? "Renew" : "Membership"}
      </Link>
      <form action={signOutAction}>
        <button type="submit">Sign out</button>
      </form>
    </nav>
  );
}
