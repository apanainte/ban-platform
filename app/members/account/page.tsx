import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { LocationBirthdayFields } from "@/app/location-birthday-fields";
import { localGroupsHint } from "@/lib/application";
import { requireStates } from "@/lib/guard";
import { loadProfile } from "@/lib/member-area";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { updateProfileAction } from "../actions";
import { AccountTabs } from "./account-tabs";

type Params = { error?: string; saved?: string };

const errors: Record<string, string> = {
  name: "Enter your first name and surname (at most 100 characters each).",
  whatsapp: "Enter a WhatsApp number with the country code, for example +34 600 000 001.",
  groups: "Write at least one local BEST group.",
  group_list: "Write at most 10 local groups, separated by commas.",
  save: "Your changes could not be saved. Try again in a moment.",
  place: "Enter the city and country you live in, and the day and month of your birthday.",
  linkedin: "Enter a LinkedIn profile URL (linkedin.com/in/…), or leave it empty.",
  private_area: "Enter a link starting with http:// or https://, or leave it empty.",
};

const saved: Record<string, string> = {
  profile: "Your account is saved.",
};

export default function AccountPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Account searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Account({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const session = await requireStates(["active"]);
  const params = await searchParams;
  const profile = await loadProfile(await createSupabaseServerClient(), session.personId);
  const error = params.error ? errors[params.error] : undefined;
  const notice = params.saved ? saved[params.saved] : undefined;

  return (
    <>
      <AccountNav session={session} />
      <AccountTabs current="Personal details" />
      {error ? <p className="error">{error}</p> : null}
      {notice ? <p className="notice">{notice}</p> : null}

      <form action={updateProfileAction}>
        <label>
          First name
          <input
            name="firstName"
            defaultValue={profile.firstName}
            autoComplete="given-name"
            required
          />
        </label>
        <label>
          Surname
          <input name="surname" defaultValue={profile.surname} autoComplete="family-name" required />
        </label>
        <label>
          WhatsApp number
          <input name="whatsapp" defaultValue={profile.whatsapp} autoComplete="tel" required />
        </label>
        <label>
          Local BEST group(s)
          <input name="localGroups" defaultValue={profile.localGroups.join(", ")} />
        </label>
        <p>{localGroupsHint}</p>
        <LocationBirthdayFields
          values={{
            city: profile.city,
            country: profile.country,
            birthDay: profile.birthDay,
            birthMonth: profile.birthMonth,
          }}
        />
        <label>
          LinkedIn profile (optional)
          <input name="linkedinUrl" type="url" defaultValue={profile.linkedinUrl} />
        </label>
        <label>
          BEST Private Area link (optional)
          <input name="privateAreaUrl" type="url" defaultValue={profile.privateAreaUrl} />
        </label>
        <p>
          <button type="submit">Save</button>
        </p>
      </form>

    </>
  );
}
