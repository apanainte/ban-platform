import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { pageFor, type GateState } from "./person-state";
import { readPersonState, type PersonSession, type SignedInPerson } from "./read-person-state";
import { createSecretClient } from "./supabase-secret";
import { createSupabaseServerClient } from "./supabase-server";

// One read per render pass: a layout and its page both ask for the session.
// React's cache does nothing in server actions and route handlers, so those
// read it fresh on every call.
export const loadSession = cache(
  async (): Promise<PersonSession> =>
    readPersonState(await createSupabaseServerClient(), createSecretClient()),
);

export async function requireSignedIn(): Promise<SignedInPerson> {
  const session = await loadSession();
  if (!session.signedIn) {
    redirect("/sign-in");
  }
  return session;
}

export async function requireStates(allowed: readonly GateState[]): Promise<SignedInPerson> {
  const session = await requireSignedIn();
  if (!allowed.includes(session.state)) {
    redirect(pageFor(session));
  }
  return session;
}
