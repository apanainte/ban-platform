"use server";

import { after } from "next/server";
import { signInMessage } from "@/lib/messages";
import { requestSignInLink, signInFormAnswer } from "@/lib/sign-in";
import { createSecretClient } from "@/lib/supabase-secret";

export type SignInState = {
  message: string;
};

// The sentence goes back at once. The lookup and the send run afterwards,
// so a known address is not slower than an unknown one.
export async function requestSignInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "");
  after(() =>
    signInFormAnswer(() => requestSignInLink(createSecretClient(), email)),
  );
  return { message: signInMessage };
}
