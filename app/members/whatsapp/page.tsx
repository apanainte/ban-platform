import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { loadInviteOpenedAt, whatsappInviteUrl } from "@/lib/member-area";
import { formatUtcDate } from "@/lib/messages";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { openWhatsAppAction } from "../actions";

export default function WhatsAppPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <WhatsApp searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function WhatsApp({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await connection();
  const session = await requireStates(["active"]);
  const params = await searchParams;
  const opened = await loadInviteOpenedAt(await createSupabaseServerClient(), session.personId);
  // Only whether the link is set reaches the page, never the link itself.
  const linkIsSet = whatsappInviteUrl() !== null;

  return (
    <>
      <AccountNav session={session} />
      <h1>WhatsApp community</h1>
      {params.error ? (
        <p className="error">The invite could not be opened. Try again in a moment.</p>
      ) : null}
      <p>BAN&apos;s WhatsApp community is for active members.</p>
      {opened ? <p>You first opened the invite on {formatUtcDate(opened)}.</p> : null}
      {linkIsSet ? (
        <form action={openWhatsAppAction}>
          <button type="submit">Join the WhatsApp community</button>
        </form>
      ) : (
        <p>The invite link is not set yet.</p>
      )}
    </>
  );
}
