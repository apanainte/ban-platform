import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { loadMembers } from "@/lib/admin-members";
import {
  buildTodo,
  loadPendingRemovals,
  type TodoKind,
  type TodoRow,
  type TodoSection,
} from "@/lib/admin-todo";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { clearPendingRemovalAction, setInCommunityAction, setInGroupAction } from "./actions";

type Params = { error?: string; saved?: string };

export default function TodoPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <main>
      <h1>To do</h1>
      <p>
        Who to add to each Google Group and to the WhatsApp community, and who to remove. Add or
        remove the person by hand first, then tick the row.
      </p>
      <Suspense fallback={<p>Loading the lists…</p>}>
        <Todo searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Todo({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  await requireAdminPage();
  const params = await searchParams;
  const supabase = await createSupabaseServerClient();
  const [members, pending] = await Promise.all([
    loadMembers(supabase, new Date()),
    loadPendingRemovals(supabase),
  ]);
  const sections = buildTodo(members, pending);

  return (
    <>
      {params.saved === "added" || params.saved === "removed" ? <p>The tick is saved.</p> : null}
      {params.error === "tick" ? <p className="error">The tick could not be saved.</p> : null}
      {sections.map((section) => (
        <article key={section.key}>
          <h2>{section.name}</h2>
          <TodoTable section={section} kind="add" rows={section.toAdd} />
          <TodoTable section={section} kind="remove" rows={section.toRemove} />
        </article>
      ))}
    </>
  );
}

function TodoTable({
  section,
  kind,
  rows,
}: {
  section: TodoSection;
  kind: TodoKind;
  rows: TodoRow[];
}) {
  const contactHeading = section.contactLabel === "email" ? "Email" : "WhatsApp number";
  return (
    <>
      <h3>
        {kind === "add" ? "To add" : "To remove"} ({rows.length})
      </h3>
      {rows.length === 0 ? (
        <p>Nobody.</p>
      ) : (
        <>
          <p>
            <a href={`/admin/todo/export?list=${encodeURIComponent(section.key)}&kind=${kind}`}>
              CSV
            </a>
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>{contactHeading}</th>
                  {kind === "remove" ? <th>Why</th> : null}
                  <th>Tick</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key}>
                    <td>
                      <PersonName row={row} />
                    </td>
                    <td>{row.contact}</td>
                    {kind === "remove" ? <td>{row.reason ?? ""}</td> : null}
                    <td>
                      <TickForm section={section} kind={kind} row={row} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

function PersonName({ row }: { row: TodoRow }) {
  if (!row.email) {
    return row.name;
  }
  return <Link href={`/admin/people?email=${encodeURIComponent(row.email)}`}>{row.name}</Link>;
}

function TickForm({
  section,
  kind,
  row,
}: {
  section: TodoSection;
  kind: TodoKind;
  row: TodoRow;
}) {
  const label = kind === "add" ? "Added" : "Removed";
  const choice = kind === "add" ? "yes" : "no";
  if (row.pendingId) {
    return (
      <form action={clearPendingRemovalAction}>
        <input type="hidden" name="pendingId" value={row.pendingId} />
        <button type="submit">{label}</button>
      </form>
    );
  }
  if (!row.personId) {
    return null;
  }
  if (section.listId) {
    return (
      <form action={setInGroupAction}>
        <input type="hidden" name="personId" value={row.personId} />
        <input type="hidden" name="listId" value={section.listId} />
        <input type="hidden" name="inGroup" value={choice} />
        <button type="submit">{label}</button>
      </form>
    );
  }
  return (
    <form action={setInCommunityAction}>
      <input type="hidden" name="personId" value={row.personId} />
      <input type="hidden" name="inCommunity" value={choice} />
      <button type="submit">{label}</button>
    </form>
  );
}
