"use client";

import { useActionState } from "react";
import { consentStatement } from "@/lib/messages";
import { submitApplicationAction, type ApplyState } from "./actions";

type Group = { id: string; name: string };

const initial: ApplyState = { errors: {} };

export function ApplyForm({ groups }: { groups: Group[] }) {
  const [state, action, pending] = useActionState(submitApplicationAction, initial);

  return (
    <form action={action}>
      {state.errors.form ? <p className="error">{state.errors.form}</p> : null}

      <label>
        Full name
        <input name="fullName" autoComplete="name" required />
      </label>
      {state.errors.fullName ? <p className="error">{state.errors.fullName}</p> : null}

      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      {state.errors.email ? <p className="error">{state.errors.email}</p> : null}

      <label>
        WhatsApp number
        <input name="whatsapp" autoComplete="tel" required placeholder="+34 600 000 001" />
      </label>
      {state.errors.whatsapp ? <p className="error">{state.errors.whatsapp}</p> : null}

      <fieldset>
        <legend>Are you a BEST alumnus?</legend>
        <label>
          <input type="radio" name="bestAlumnus" value="yes" /> Yes
        </label>
        <label>
          <input type="radio" name="bestAlumnus" value="no" /> No
        </label>
      </fieldset>
      {state.errors.bestAlumnus ? <p className="error">{state.errors.bestAlumnus}</p> : null}

      <div className="connection">
        <label>
          How are you connected to BEST or BAN?
          <textarea name="connectionNote" rows={3} />
        </label>
      </div>
      {state.errors.connectionNote ? <p className="error">{state.errors.connectionNote}</p> : null}

      <fieldset>
        <legend>Local BEST group(s)</legend>
        <p>Required if you are a BEST alumnus. Optional if you are not.</p>
        {groups.map((group) => (
          <label key={group.id}>
            <input type="checkbox" name="localGroupIds" value={group.id} /> {group.name}
          </label>
        ))}
      </fieldset>
      {state.errors.localGroupIds ? <p className="error">{state.errors.localGroupIds}</p> : null}

      <label>
        LinkedIn profile URL
        <input name="linkedinUrl" type="url" required placeholder="https://www.linkedin.com/in/…" />
      </label>
      {state.errors.linkedinUrl ? <p className="error">{state.errors.linkedinUrl}</p> : null}

      <label>
        BEST Private Area profile link (optional)
        <input name="privateAreaUrl" type="url" />
      </label>
      {state.errors.privateAreaUrl ? <p className="error">{state.errors.privateAreaUrl}</p> : null}

      <label>
        <input type="checkbox" name="consent" value="yes" required /> {consentStatement}
      </label>
      {state.errors.consent ? <p className="error">{state.errors.consent}</p> : null}

      <p>
        <button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send application"}
        </button>
      </p>
    </form>
  );
}
