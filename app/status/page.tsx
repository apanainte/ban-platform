import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { contactEmail } from "@/lib/messages";
import type { GateState } from "@/lib/person-state";

export default function StatusPage() {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Status />
      </Suspense>
    </main>
  );
}

async function Status() {
  await connection();
  const session = await requireStates(["applied", "rejected", "suspended", "cancelled"]);
  return (
    <>
      <AccountNav session={session} />
      <h1>Membership</h1>
      <StatusText state={session.state} />
    </>
  );
}

function StatusText({ state }: { state: GateState }) {
  if (state === "applied") {
    return (
      <p>Your application is still under review. We will write to you as soon as there is a decision.</p>
    );
  }
  if (state === "rejected") {
    return (
      <p>
        We reviewed your application and were not able to accept it. If you think we got something
        wrong, write to {contactEmail}.
      </p>
    );
  }
  if (state === "suspended") {
    return (
      <p>
        Your membership is suspended. For questions about your membership, write to {contactEmail}.
      </p>
    );
  }
  return (
    <p>
      Your membership is cancelled. For questions about your membership, write to {contactEmail}.
    </p>
  );
}
