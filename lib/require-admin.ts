import { redirect } from "next/navigation";
import { loadSession } from "./guard";
import { pageFor } from "./person-state";
import type { SignedInPerson } from "./read-person-state";

export async function requireAdminPage(): Promise<SignedInPerson> {
  const session = await loadSession();
  if (!session.signedIn) {
    redirect("/sign-in");
  }
  if (!session.isAdmin) {
    redirect(pageFor(session));
  }
  return session;
}
