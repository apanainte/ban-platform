import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { loadSession } from "@/lib/guard";
import { pageFor } from "@/lib/person-state";

// The public home page, in the board mock-up's words where they fit what
// the platform does today: an admin reviews every application (ADR-001),
// and the fee is paid after it is accepted. Events, the directory and the
// numbers about BAN come with later phases or need the board first.
export default function Home() {
  return (
    <Suspense
      fallback={
        <main>
          <h1>Your BEST network, for life.</h1>
        </main>
      }
    >
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  await connection();
  const session = await loadSession();
  if (session.signedIn) {
    redirect(session.isAdmin ? "/admin" : pageFor(session));
  }

  return (
    <main className="public">
      <section className="hero" aria-labelledby="hero-title">
        <h1 id="hero-title">Your BEST network, for life.</h1>
        <p className="lead">
          BEST Alumni Network brings together former members of BEST&apos;s
          local groups, wherever life took them. Stay in touch, find people who
          know what you need to know, and help shape the network that shaped
          you.
        </p>
        <p className="actions">
          <Link href="/apply" className="button">
            Become a member · €10 a year
          </Link>
          <Link href="/sign-in" className="button secondary">
            Sign in
          </Link>
        </p>
      </section>

      <section aria-labelledby="how-title">
        <h2 id="how-title">How joining works</h2>
        <ol className="steps">
          <li>
            <strong>Apply in a few minutes.</strong> Your details and your local
            BEST group.
          </li>
          <li>
            <strong>An admin reviews it.</strong> No payment yet.
          </li>
          <li>
            <strong>Pay €10 by card.</strong> Once accepted, you get an email to
            pay the yearly fee.
          </li>
          <li>
            <strong>You&apos;re in.</strong> Choose your mailing lists and join
            the WhatsApp community.
          </li>
        </ol>
      </section>

      <section aria-labelledby="get-title">
        <h2 id="get-title">What members get</h2>
        <ul className="offers">
          <li>
            <h3>The WhatsApp community</h3>
            <p>
              Only for active members. Board news and quick questions live here.
            </p>
          </li>
          <li>
            <h3>Mailing lists</h3>
            <p>
              Choose which of BAN&apos;s mailing lists you get, and change it at
              any time.
            </p>
          </li>
        </ul>
      </section>

      <section className="price" aria-labelledby="price-title">
        <h2 id="price-title">Membership</h2>
        <p className="amount">
          <strong>€10</strong> a year
        </p>
        <p>Renews each year by card. Cancel at any time from My Account.</p>
        <p className="actions">
          <Link href="/apply" className="button">
            Become a member
          </Link>
        </p>
        <p className="muted">
          Already a member? <Link href="/sign-in">Sign in</Link> with the email
          BAN knows.
        </p>
      </section>
    </main>
  );
}
