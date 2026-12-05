"use server";

import { signInMessage } from "@/lib/messages";
import { requestSignInLink } from "@/lib/sign-in";
import { createSecretClient } from "@/lib/supabase-secret";

export type SignInState = {
  message: string;
};

export async function requestSignInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "");
  try {
    await requestSignInLink(createSecretClient(), email);
  } catch (error) {
    console.error("sign-in link failed", error instanceof Error ? error.name : "error");
  }
  return { message: signInMessage };
}
