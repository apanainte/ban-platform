import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { recordedCsvResponse } from "./admin-export";

const input = {
  actorId: "admin-1",
  action: "export_to_add",
  details: "Events, 1 rows",
  fileName: "ban-to-add-events-2026-12-07.csv",
  header: ["name", "email"],
  rows: [["Synthetic Ana", "ana@example.com"]],
};

function fake(error: { message: string } | null) {
  const inserted: Array<{ table: string; row: unknown }> = [];
  const client = {
    from(table: string) {
      return {
        insert(row: unknown) {
          inserted.push({ table, row });
          return Promise.resolve({ error });
        },
      };
    },
  };
  return { client: client as unknown as SupabaseClient, inserted };
}

describe("recordedCsvResponse (R18, R20)", () => {
  it("writes the audit row, then sends the file", async () => {
    const { client, inserted } = fake(null);
    const response = await recordedCsvResponse(client, input);

    expect(inserted).toEqual([
      {
        table: "audit_log",
        row: {
          actor_id: "admin-1",
          action: "export_to_add",
          target_person_id: null,
          details: "Events, 1 rows",
        },
      },
    ]);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="ban-to-add-events-2026-12-07.csv"',
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("name,email\r\nSynthetic Ana,ana@example.com\r\n");
  });

  it("sends no file when the audit row can't be written", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { client, inserted } = fake({ message: "permission denied" });
    const response = await recordedCsvResponse(client, input);
    logged.mockRestore();

    expect(inserted).toHaveLength(1);
    expect(response.status).toBe(500);
    expect(response.headers.get("Content-Disposition")).toBeNull();
    const body = await response.text();
    expect(body).toBe("The export could not be recorded.");
    expect(body).not.toContain("ana@example.com");
  });
});
