"use client";

import { useActionState } from "react";
import { localGroupsHint } from "@/lib/application";
import { LocationBirthdayFields } from "@/app/location-birthday-fields";
import {
  consentStatement,
  membershipAgreement,
  statutesUrl,
} from "@/lib/messages";
import { submitApplicationAction, type ApplyState } from "./actions";

const initial: ApplyState = { errors: {} };

export function ApplyForm() {
  const [state, action, pending] = useActionState(
    submitApplicationAction,
    initial,
  );

  return (
    <form action={action}>
      {state.errors.form ? <p className="error">{state.errors.form}</p> : null}

      <h2>About you</h2>

      <label>
        First name
        <input name="firstName" autoComplete="given-name" required />
      </label>
      {state.errors.firstName ? (
        <p className="error">{state.errors.firstName}</p>
      ) : null}

      <label>
        Surname
        <input name="surname" autoComplete="family-name" required />
      </label>
      {state.errors.surname ? (
        <p className="error">{state.errors.surname}</p>
      ) : null}

      <LocationBirthdayFields errors={state.errors} />

      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      {state.errors.email ? (
        <p className="error">{state.errors.email}</p>
      ) : null}

      <label>
        WhatsApp number
        <input
          name="whatsapp"
          autoComplete="tel"
          required
          placeholder="+34 600 000 001"
        />
      </label>
      {state.errors.whatsapp ? (
        <p className="error">{state.errors.whatsapp}</p>
      ) : null}

      <h2>Your time in BEST</h2>
      <fieldset>
        <legend>Are you a BEST alumnus?</legend>
        <label>
          <input type="radio" name="bestAlumnus" value="yes" /> Yes
        </label>
        <label>
          <input type="radio" name="bestAlumnus" value="no" /> No
        </label>
      </fieldset>
      {state.errors.bestAlumnus ? (
        <p className="error">{state.errors.bestAlumnus}</p>
      ) : null}

      <label>
        How are you connected to BEST or BAN?
        <textarea name="connectionNote" rows={3} />
      </label>
      <p>
        Required if you are not a BEST alumnus. No access to the BEST Private
        Area? Tell us why, or name three BAN members who know you from BEST.
      </p>
      {state.errors.connectionNote ? (
        <p className="error">{state.errors.connectionNote}</p>
      ) : null}

      <label>
        Local BEST group(s) where you were active
        <input name="localGroups" placeholder="Bucharest, Athens, Lisbon" />
      </label>
      <p>{localGroupsHint} Required if you are a BEST alumnus.</p>
      {state.errors.localGroups ? (
        <p className="error">{state.errors.localGroups}</p>
      ) : null}

      <h2>More about you (optional)</h2>
      <label>
        LinkedIn profile URL (optional)
        <input
          name="linkedinUrl"
          type="url"
          placeholder="https://www.linkedin.com/in/…"
        />
      </label>
      {state.errors.linkedinUrl ? (
        <p className="error">{state.errors.linkedinUrl}</p>
      ) : null}

      <label>
        BEST Private Area profile link (optional)
        <input name="privateAreaUrl" type="url" />
      </label>
      {state.errors.privateAreaUrl ? (
        <p className="error">{state.errors.privateAreaUrl}</p>
      ) : null}

      <label>
        Comments (optional)
        <textarea name="comments" rows={3} />
      </label>
      {state.errors.comments ? (
        <p className="error">{state.errors.comments}</p>
      ) : null}

      <h2>Your agreement</h2>
      <label>
        <input type="checkbox" name="consent" value="yes" required />{" "}
        {consentStatement}
      </label>
      {state.errors.consent ? (
        <p className="error">{state.errors.consent}</p>
      ) : null}

      <label>
        <input type="checkbox" name="agreement" value="yes" required />{" "}
        {membershipAgreement}{" "}
        <a href={statutesUrl} target="_blank" rel="noreferrer">
          Statutes and Internal Regulations
        </a>
      </label>
      {state.errors.agreement ? (
        <p className="error">{state.errors.agreement}</p>
      ) : null}

      <p>
        <button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send application"}
        </button>
      </p>
    </form>
  );
}
