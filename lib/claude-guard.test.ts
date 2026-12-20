import { describe, expect, it } from "vitest";
import { guardCommand, guardToolCall, type GuardContext } from "./claude-guard";

const context: GuardContext = {
  currentBranch: "claude/docs-claude-settings",
  mergedMigrations: new Set(["supabase/migrations/20261220130000_board_posts.sql"]),
  repoRoot: "/repo",
};

describe("Claude Code guard hook (AGENTS.md, Git)", () => {
  it("allows pushing a task branch", () => {
    expect(guardCommand("git push -u origin claude/docs-claude-settings", "claude/docs-claude-settings")).toBeNull();
    expect(guardCommand("git push", "claude/docs-claude-settings")).toBeNull();
    expect(guardCommand("git push origin HEAD", "claude/docs-claude-settings")).toBeNull();
  });

  it("refuses a push to main, however it is written", () => {
    for (const command of [
      "git push origin main",
      "git push -u origin main",
      "git push origin HEAD:main",
      "git push origin feature:refs/heads/main",
      "npm test && git push origin main",
      "git -C /repo push origin main",
      "GIT_TRACE=1 git push origin main",
      'git push origin "HEAD:main"',
      "git push origin 'main'",
    ]) {
      expect(guardCommand(command, "feature"), command).toMatch(/main/);
    }
    expect(guardCommand("git push", "main")).toMatch(/main/);
    expect(guardCommand("git push origin HEAD", "main")).toMatch(/main/);
    expect(guardCommand("git push --all origin", "feature")).toMatch(/main/);
  });

  it("refuses force-pushing", () => {
    for (const command of [
      "git push --force origin feature",
      "git push -f origin feature",
      "git push --force-with-lease origin feature",
      "git push origin +feature",
    ]) {
      expect(guardCommand(command, "feature"), command).toMatch(/Force/);
    }
  });

  it("refuses deleting a remote branch", () => {
    expect(guardCommand("git push origin --delete feature", "feature")).toMatch(/Deleting/);
    expect(guardCommand("git push origin :feature", "feature")).toMatch(/Deleting/);
  });

  it("ignores commands that only mention push or main", () => {
    expect(guardCommand('git commit -m "push origin main"', "feature")).toBeNull();
    expect(guardCommand("git switch main && git pull", "feature")).toBeNull();
    expect(guardCommand("echo git push origin main", "feature")).toBeNull();
  });
});

describe("Claude Code guard hook (AGENTS.md, merged migrations)", () => {
  it("refuses an edit to a merged migration", () => {
    const call = {
      tool_name: "Edit",
      tool_input: { file_path: "/repo/supabase/migrations/20261220130000_board_posts.sql" },
    };
    expect(guardToolCall(call, context)).toMatch(/new migration/);
  });

  it("allows a new migration and other files", () => {
    for (const file_path of ["/repo/supabase/migrations/20261221090000_new.sql", "/repo/lib/csv.ts"]) {
      expect(guardToolCall({ tool_name: "Write", tool_input: { file_path } }, context)).toBeNull();
    }
  });

  it("checks Bash calls and lets other tools through", () => {
    expect(guardToolCall({ tool_name: "Bash", tool_input: { command: "git push origin main" } }, context)).toMatch(/main/);
    expect(guardToolCall({ tool_name: "Read", tool_input: { file_path: "/repo/x" } }, context)).toBeNull();
  });
});
