import Link from "next/link";
import { signOutAction } from "./auth/actions";
import type { SignedInPerson } from "@/lib/read-person-state";

export function AccountNav({ session }: { session: SignedInPerson }) {
  return (
    <nav>
      {session.state === "active" ? (
        <>
          <Link href="/members">Membership</Link>
          <Link href="/members/lists">Mailing lists</Link>
          <Link href="/members/whatsapp">WhatsApp</Link>
          <Link href="/members/my-data">My data</Link>
        </>
      ) : null}
      {session.isAdmin ? <Link href="/admin">Admin</Link> : null}
      <span className="account-button">
        {session.state === "active" ? (
          <Link href="/members/account">{session.firstName}</Link>
        ) : null}
        <form action={signOutAction}>
          <button type="submit" className="secondary">
            Sign out
          </button>
        </form>
      </span>
    </nav>
  );
}
