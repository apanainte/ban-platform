"use server";

import { requestSignInLink, signInFormAnswer } from "@/lib/sign-in";
import { createSecretClient } from "@/lib/supabase-secret";

export type SignInState = {
  message: string;
};

export async function requestSignInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "");
  return signInFormAnswer(() => requestSignInLink(createSecretClient(), email));
}
