"use client";

import { useActionState } from "react";
import { requestSignInAction, type SignInState } from "./actions";

const initial: SignInState = { message: "" };

export function SignInForm() {
  const [state, action, pending] = useActionState(requestSignInAction, initial);

  return (
    <form action={action}>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <p>
        <button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Email me a sign-in link"}
        </button>
      </p>
      {/* The live region is always on the page, so screen readers announce
          the message when it appears. */}
      <p className={state.message ? "notice" : undefined} role="status">
        {state.message}
      </p>
    </form>
  );
}
