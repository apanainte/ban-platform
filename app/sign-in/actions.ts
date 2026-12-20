"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { signInCodeError, signInMessage } from "@/lib/messages";
import { pageFor } from "@/lib/person-state";
import { readPersonState } from "@/lib/read-person-state";
import { requestSignInLink, signInCodeMinMs, signInFormAnswer, verifySignInCode } from "@/lib/sign-in";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSecretClient } from "@/lib/supabase-secret";

export type SignInState = {
  message: string;
  // R45: the address the code form is for, once a link was asked for.
  email?: string;
};

// The sentence goes back at once. The lookup and the send run afterwards,
// so a known address is not slower than an unknown one.
export async function requestSignInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "");
  after(() => signInFormAnswer(() => requestSignInLink(createSecretClient(), email)));
  return { message: signInMessage, email: email.trim() };
}

export type SignInCodeState = { error: string };

// R45. One answer for a wrong, expired, used or blocked code and for an
// unknown address, after the same minimum time (ADR-028).
export async function verifySignInCodeAction(
  _previous: SignInCodeState,
  formData: FormData,
): Promise<SignInCodeState> {
  const started = Date.now();
  const email = String(formData.get("email") ?? "");
  const code = String(formData.get("code") ?? "");
  const auth = await createSupabaseServerClient();
  let destination: string | null = null;
  try {
    if (await verifySignInCode(createSecretClient(), auth, email, code)) {
      const session = await readPersonState(auth, createSecretClient());
      if (session.signedIn) {
        destination = session.isAdmin ? "/admin" : pageFor(session);
      } else {
        await auth.auth.signOut();
      }
    }
  } catch (error) {
    console.error("sign-in code failed", error instanceof Error ? error.name : "error");
  }
  if (destination) {
    redirect(destination);
  }
  const wait = signInCodeMinMs - (Date.now() - started);
  if (wait > 0) {
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  return { error: signInCodeError };
}
