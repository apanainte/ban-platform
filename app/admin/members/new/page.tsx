import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LocationBirthdayFields } from "@/app/location-birthday-fields";
import { addMemberConsentStatement } from "@/lib/messages";
import { requireAdminPage } from "@/lib/require-admin";
import { addMemberAction } from "../actions";
import { Notice } from "../notice";

// Add a member who never applied (R6), opened from the members list. The
// title and words follow the board mock-up.
export default function NewMemberPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main>
      <p>
        <Link href="/admin/members">← Members</Link>
      </p>
      <h1>Add a member</h1>
      <p>
        For someone who didn&apos;t apply online, for example who paid by bank transfer or at an
        event. They get the welcome email.
      </p>
      <Suspense fallback={<p>Loading…</p>}>
        <AddMember searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AddMember({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await connection();
  await requireAdminPage();
  const { error } = await searchParams;
  return (
    <>
      <Notice error={error} />
      <form action={addMemberAction}>
        <label>
          First name
          <input name="firstName" type="text" required />
        </label>
        <label>
          Surname
          <input name="surname" type="text" required />
        </label>
        <LocationBirthdayFields />
        <label>
          Email
          <input name="email" type="email" required />
        </label>
        <fieldset>
          <legend>BEST alumnus</legend>
          <label>
            <input name="bestAlumnus" type="radio" value="yes" required /> Yes
          </label>
          <label>
            <input name="bestAlumnus" type="radio" value="no" /> No
          </label>
        </fieldset>
        <label>
          How they are connected, if they are not a BEST alumnus
          <textarea name="connectionNote" rows={3} />
        </label>
        <label>
          End date
          <input name="endsAt" type="date" required />
        </label>
        <label>
          Note
          <textarea name="note" required rows={3} />
        </label>
        <label>
          <input type="checkbox" name="consent" value="yes" required /> {addMemberConsentStatement}
        </label>
        <button type="submit">Add the member</button>
      </form>
    </>
  );
}
