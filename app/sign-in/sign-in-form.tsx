"use client";

import { useActionState } from "react";
import {
  requestSignInAction,
  verifySignInCodeAction,
  type SignInCodeState,
  type SignInState,
} from "./actions";

const initial: SignInState = { message: "" };
const initialCode: SignInCodeState = { error: "" };

export function SignInForm() {
  const [state, action, pending] = useActionState(requestSignInAction, initial);
  const [codeState, codeAction, codePending] = useActionState(verifySignInCodeAction, initialCode);

  return (
    <>
      <form action={action}>
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required defaultValue={state.email} />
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
      {state.email ? (
        // R45: the email also carries a 6-digit code, for a member who reads
        // it on another device or whose link opens in the wrong browser.
        <form action={codeAction}>
          <input type="hidden" name="email" value={state.email} />
          <label>
            Or type the 6-digit code from the email
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]*"
              maxLength={7}
              required
            />
          </label>
          {/* Always on the page while the code form is, for the same reason. */}
          <p className={codeState.error ? "error" : undefined} role="alert">
            {codeState.error}
          </p>
          <p>
            <button type="submit" disabled={codePending}>
              {codePending ? "Checking…" : "Sign in with the code"}
            </button>
          </p>
        </form>
      ) : null}
    </>
  );
}
