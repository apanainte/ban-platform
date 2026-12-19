import { connection } from "next/server";
import { Suspense } from "react";
import { AccountNav } from "@/app/account-nav";
import { requireStates } from "@/lib/guard";
import { loadLists } from "@/lib/member-area";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { setListAction, turnOffListsAction } from "../actions";

type Params = { error?: string; saved?: string };

export default function ListsPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <main>
      <Suspense fallback={<p>Loading…</p>}>
        <Lists searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Lists({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  const session = await requireStates(["active"]);
  const params = await searchParams;
  const lists = await loadLists(await createSupabaseServerClient(), session.personId);

  return (
    <>
      <AccountNav session={session} />
      <h1>Mailing lists</h1>
      {params.error ? (
        <p className="error">Your choice could not be saved. Try again in a moment.</p>
      ) : null}
      {params.saved === "list" ? <p>Your choice is saved.</p> : null}
      {params.saved === "all_off" ? <p>Every list is off.</p> : null}
      <p>
        BAN&apos;s mailing lists are Google Groups. An admin adds you to a list you turn on, and
        removes you from one you turn off.
      </p>
      <table>
        <thead>
          <tr>
            <th>List</th>
            <th>Address</th>
            <th>What it is for</th>
            <th>You</th>
          </tr>
        </thead>
        <tbody>
          {lists.map((list) => (
            <tr key={list.id}>
              <td>{list.name}</td>
              <td>{list.groupAddress}</td>
              <td>{list.description}</td>
              <td>
                <form action={setListAction}>
                  <input type="hidden" name="listId" value={list.id} />
                  <input type="hidden" name="wants" value={list.wantsIt ? "off" : "on"} />
                  {list.wantsIt ? "On " : "Off "}
                  <button type="submit" className="secondary">
                    {list.wantsIt ? "Turn off" : "Turn on"}
                  </button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <form action={turnOffListsAction}>
        <p>
          <button type="submit" className="secondary">
            Turn off every list
          </button>
        </p>
      </form>
    </>
  );
}
