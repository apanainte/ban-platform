// Messages after a form on the member pages (R31), from ?saved= or ?error=.
const savedText: Record<string, string> = {
  add: "The member is added. A welcome email is in the outbox.",
  name: "The name is saved.",
  end: "The end date is updated. No email was sent.",
  payment: "The payment is recorded.",
  suspend: "The member is suspended. Any Stripe renewal they had is cancelled.",
  added: "The tick is saved.",
  removed: "The tick is saved.",
};

const errorText: Record<string, string> = {
  add: "The member could not be added. Check the fields and the note.",
  name: "The name could not be saved. Both parts are needed, at most 100 characters each.",
  end: "The end date needs a date and a note.",
  payment: "The payment could not be recorded. Check the fields and the note.",
  reason: "A reason is needed.",
  stripe: "Stripe could not cancel the renewal. Nothing was changed. Try again later.",
  suspend_refused: "This person can't be suspended. Nothing was changed.",
  suspend_failed:
    "The member could not be suspended. If they had a Stripe renewal, it is already cancelled. Try again.",
  reactivate: "The member could not be reactivated.",
  tick: "The tick could not be saved.",
};

export function Notice({ error, saved, active }: { error?: string; saved?: string; active?: boolean }) {
  if (saved === "reactivate") {
    return active ? (
      <p>The member is active again.</p>
    ) : (
      <p>The person is a member again, but their end date has passed. They can renew themselves.</p>
    );
  }
  if (saved && savedText[saved]) {
    return <p>{savedText[saved]}</p>;
  }
  if (error && errorText[error]) {
    return <p className="error">{errorText[error]}</p>;
  }
  return null;
}
