import Link from "next/link";
import type { TodoKind, TodoRow, TodoSection } from "@/lib/admin-todo";
import { clearPendingRemovalAction, setInCommunityAction, setInGroupAction } from "../todo/actions";

// The lists and WhatsApp to-do (R18), on the dashboard (R16, R29).
export function TodoLists({ sections, saved, error }: { sections: TodoSection[]; saved?: string; error?: string }) {
  return (
    <>
      <h2 id="to-do">To do</h2>
      <p>
        Who to add to each Google Group and to the WhatsApp community, and who to remove. Add or
        remove the person by hand first, then tick the row.
      </p>
      {saved === "added" || saved === "removed" ? <p>The tick is saved.</p> : null}
      {error === "tick" ? <p className="error">The tick could not be saved.</p> : null}
      {sections.map((section) => (
        <article key={section.key}>
          <h3>{section.name}</h3>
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
      <h4>
        {kind === "add" ? "To add" : "To remove"} ({rows.length})
      </h4>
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
  if (!row.personId) {
    return row.name;
  }
  return <Link href={`/admin/members/${row.personId}`}>{row.name}</Link>;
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
