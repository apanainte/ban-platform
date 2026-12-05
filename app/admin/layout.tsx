import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { readAdmin } from "@/lib/admin-session";
import { createSecretClient } from "@/lib/supabase-secret";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { signOutAction } from "./actions";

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
  const session = await readAdmin(await createSupabaseServerClient(), createSecretClient());
  if (!session.ok) {
    return null;
  }

  return (
    <nav>
      <Link href="/admin">Review queue</Link>
      <Link href="/admin/outbox">Outbox</Link>
      <form action={signOutAction}>
        <button type="submit">Sign out</button>
      </form>
    </nav>
  );
}
