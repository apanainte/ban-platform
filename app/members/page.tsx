import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import {
  loadInviteOpenedAt,
  loadLists,
  loadMemberEmails,
  whatsappInviteUrl,
} from "@/lib/member-area";
import { formatUtcDate } from "@/lib/messages";
import { homePostCount, loadPosts } from "@/lib/posts";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { openWhatsAppAction, setListAction } from "./actions";

// The member home page, as in the mock-up: the latest posts from the board
// (R46), then the WhatsApp community (R12) and the mailing lists (R11) as
// two cards. The membership, payments, emails and
// data are in My Account (R32).
type Params = { error?: string; saved?: string };

export default function MembersPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Home searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Home({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const session = await requireStates(["active"]);
  const params = await searchParams;
  const supabase = await createSupabaseServerClient();
  const [lists, opened, emails, posts] = await Promise.all([
    loadLists(supabase, session.personId),
    loadInviteOpenedAt(supabase, session.personId),
    loadMemberEmails(supabase, session.personId),
    loadPosts(supabase, homePostCount),
  ]);
  const primary = emails.find((email) => email.isPrimary)?.address;
  const until = session.endsAt ? formatUtcDate(session.endsAt) : "";
  // Only whether the link is set reaches the page, never the link itself.
  const linkIsSet = whatsappInviteUrl() !== null;

  return (
    <>
      <AccountNav session={session} />
      <h1>Good to see you, {session.firstName}</h1>
      <p className="meta">
        <span className="chip chip-green">Active</span>
        <span>
          You are a member until {until}.{" "}
          <Link href="/members/account/membership">
            Membership and payments
          </Link>
        </span>
      </p>
      {params.error === "save" ? (
        <p className="error" role="alert">
          Your choice could not be saved. Try again in a moment.
        </p>
      ) : null}
      {params.error === "whatsapp" ? (
        <p className="error" role="alert">
          The invite could not be opened. Try again in a moment.
        </p>
      ) : null}
      {params.saved === "list" ? (
        <p className="notice" role="status">
          Your choice is saved.
        </p>
      ) : null}

      <section aria-labelledby="posts-title">
        <h2 id="posts-title">From the board</h2>
        {posts.length === 0 ? <p>No posts from the board yet.</p> : null}
        <ul className="posts" role="list">
          {posts.map((post) => (
            <li key={post.id}>
              <article aria-labelledby={`post-${post.id}`}>
                <h3 id={`post-${post.id}`}>{post.title}</h3>
                <p className="muted">The board · {formatUtcDate(new Date(post.publishedAt))}</p>
                <p className="post-body">{post.body}</p>
              </article>
            </li>
          ))}
        </ul>
      </section>

      <div className="home-cards">
        <article id="whatsapp" aria-labelledby="whatsapp-title">
          <h2 id="whatsapp-title">WhatsApp community</h2>
          <p className="muted">
            BAN&apos;s community on WhatsApp, only for active members.
          </p>
          {opened ? (
            <p>You first opened the invite on {formatUtcDate(opened)}.</p>
          ) : null}
          {linkIsSet ? (
            <form action={openWhatsAppAction}>
              <button
                type="submit"
                className={opened ? "secondary" : undefined}
              >
                Join the WhatsApp community
              </button>
            </form>
          ) : (
            <p>The invite link is not set yet.</p>
          )}
        </article>

        <article id="lists" aria-labelledby="lists-title">
          <h2 id="lists-title">Mailing lists</h2>
          <p className="muted">
            {primary ? <>Sent to {primary}. </> : null}An admin adds you to a
            list you turn on in Google Groups, and removes you from one you turn
            off.
          </p>
          {lists.length === 0 ? <p>There are no lists yet.</p> : null}
          <ul className="lists">
            {lists.map((list) => (
              <li key={list.id}>
                <span>
                  <strong>{list.name}</strong>
                  {list.description ? (
                    <span className="muted">{list.description}</span>
                  ) : null}
                  <span className="muted">{list.groupAddress}</span>
                </span>
                <form action={setListAction}>
                  <input type="hidden" name="listId" value={list.id} />
                  <input
                    type="hidden"
                    name="wants"
                    value={list.wantsIt ? "off" : "on"}
                  />
                  <span
                    className={
                      list.wantsIt ? "chip chip-green" : "chip chip-grey"
                    }
                  >
                    {list.wantsIt ? "On" : "Off"}
                  </span>
                  <button
                    type="submit"
                    className="secondary"
                    aria-label={`${list.wantsIt ? "Turn off" : "Turn on"} ${list.name}`}
                  >
                    {list.wantsIt ? "Turn off" : "Turn on"}
                  </button>
                </form>
              </li>
            ))}
          </ul>
          <p className="muted">
            To leave every list at once, see{" "}
            <Link href="/members/account/login">Login, email and data</Link>.
          </p>
        </article>
      </div>
    </>
  );
}
