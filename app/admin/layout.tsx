import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { signOutAction } from "@/app/auth/actions";
import { loadSession } from "@/lib/guard";
import { pageFor } from "@/lib/person-state";
import { countApplicationsToReview } from "@/lib/review";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { AdminMenuLinks } from "./admin-menu-links";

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
  // The badge is a help, not the page: if the count fails, the menu shows none.
  const toReview = await countApplicationsToReview(await createSupabaseServerClient()).catch((error: unknown) => {
    console.error("count of applications failed", error instanceof Error ? error.message : "error");
    return 0;
  });

  return (
    <nav className="admin-menu" aria-label="Admin">
      <AdminMenuLinks toReview={toReview} />
      <hr />
      <Link href={pageFor(session)}>
        {session.state === "accepted" ? "Pay" : session.state === "expired" ? "Renew" : "Members area"}
      </Link>
      <form action={signOutAction}>
        <button type="submit" className="secondary">
          Sign out
        </button>
      </form>
    </nav>
  );
}
