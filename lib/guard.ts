import "server-only";
import { redirect } from "next/navigation";
import { pageFor, type GateState } from "./person-state";
import { readPersonState, type PersonSession, type SignedInPerson } from "./read-person-state";
import { createSecretClient } from "./supabase-secret";
import { createSupabaseServerClient } from "./supabase-server";

export async function loadSession(now = new Date()): Promise<PersonSession> {
  return readPersonState(await createSupabaseServerClient(), createSecretClient(), now);
}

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
