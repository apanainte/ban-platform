import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { signOutAction } from "@/app/auth/actions";
import { adminMenu } from "@/lib/admin-menu";
import { loadSession } from "@/lib/guard";
import { pageFor } from "@/lib/person-state";

// Every admin page shares the menu on the left (R29).
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="admin-shell">
      <Suspense fallback={null}>
        <AdminMenu />
      </Suspense>
      <div className="admin-main">{children}</div>
    </div>
  );
}

async function AdminMenu() {
  await connection();
  const session = await loadSession();
  if (!session.signedIn || !session.isAdmin) {
    return null;
  }

  return (
    <nav className="admin-menu" aria-label="Admin">
      {adminMenu.map((item) => (
        <Link key={item.href} href={item.href}>
          {item.label}
        </Link>
      ))}
      <hr />
      <Link href={pageFor(session)}>
        {session.state === "accepted" ? "Pay" : session.state === "expired" ? "Renew" : "Membership"}
      </Link>
      <form action={signOutAction}>
        <button type="submit" className="secondary">
          Sign out
        </button>
      </form>
    </nav>
  );
}
