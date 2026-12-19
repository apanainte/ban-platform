import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadPayments } from "@/lib/admin-member-page";
import { loadPerson } from "@/lib/admin-membership";
import { formatUtcDate } from "@/lib/messages";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { recordPaymentAction, setEndDateAction } from "../../actions";
import { Notice } from "../../notice";
import { StateChip } from "../../state-chip";
import { PaymentsTable } from "../payments-table";

type Params = Promise<{ id: string }>;
type Search = Promise<{ error?: string; saved?: string }>;

// Recording a payment and setting the end date (R6), moved off the member
// page (R31).
export default function MemberPaymentsPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <MemberPayments params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function MemberPayments({ params, searchParams }: { params: Params; searchParams: Search }) {
  await connection();
  await requireAdminPage();
  const { id } = await params;
  const { error, saved } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const person = await loadPerson(supabase, id);
  if (!person) {
    notFound();
  }
  const payments = await loadPayments(supabase, id);
  const endValue = person.endsAt ? person.endsAt.toISOString().slice(0, 10) : "";

  return (
    <>
      <p>
        <Link href={`/admin/members/${id}`}>Back to {person.fullName}</Link>
      </p>
      <h1>Payments: {person.fullName}</h1>
      <Notice error={error} saved={saved} />
      <p>
        State: <StateChip state={person.state} />
        {person.endsAt ? `, end date ${formatUtcDate(person.endsAt)}` : ""}
      </p>
      <PaymentsTable payments={payments} />

      <h2>Record a payment</h2>
      <form action={recordPaymentAction}>
        <input type="hidden" name="personId" value={id} />
        <label>
          Method
          <select name="method" defaultValue="bank_transfer">
            <option value="bank_transfer">Bank transfer</option>
            <option value="manual">Manual</option>
          </select>
        </label>
        <label>
          Amount
          <input name="amount" type="number" min="0" step="0.01" required />
        </label>
        <label>
          Currency
          <input name="currency" type="text" defaultValue="EUR" maxLength={3} required />
        </label>
        <label>
          Date paid
          <input name="paidOn" type="date" required />
        </label>
        <label>
          Bank reference
          <input name="bankReference" type="text" />
        </label>
        <label>
          Membership end date
          <input name="endsAt" type="date" required />
        </label>
        <label>
          Note
          <textarea name="note" required rows={3} />
        </label>
        <button type="submit">Record the payment</button>
      </form>

      <h2>Set the end date</h2>
      <p>A correction only. No email is sent.</p>
      <form action={setEndDateAction}>
        <input type="hidden" name="personId" value={id} />
        <label>
          End date
          <input name="endsAt" type="date" defaultValue={endValue} required />
        </label>
        <label>
          Note
          <textarea name="note" required rows={3} />
        </label>
        <button type="submit">Save the end date</button>
      </form>
    </>
  );
}
