// Rules from AGENTS.md that must hold every time, checked by a Claude Code
// PreToolUse hook (.claude/settings.json) instead of being left to the model:
// no push to main, no force-push, no branch deletion, and no edit to a
// migration that is already merged. scripts/claude-guard.ts runs it.

export type ToolCall = {
  tool_name?: string;
  tool_input?: { command?: string; file_path?: string; notebook_path?: string };
};

export type GuardContext = {
  // The branch checked out now, so that `git push` and `HEAD` resolve.
  currentBranch: string | null;
  // Migration files on main, as paths from the repo root.
  mergedMigrations: ReadonlySet<string>;
  // The repo root, to turn absolute file paths into repo paths.
  repoRoot: string;
};

const MAIN = "main";
const FORCE_FLAGS = new Set(["-f", "--force", "--force-if-includes", "--mirror"]);
const DELETE_FLAGS = new Set(["-d", "--delete", "--prune"]);
const PUSHES_EVERYTHING = new Set(["--all", "--branches", "--mirror"]);
// Flags of git push that take the next word as their value.
const GIT_OPTIONS_WITH_VALUE = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace"]);
const FLAGS_WITH_VALUE = new Set(["-o", "--push-option", "--repo", "--receive-pack", "--exec"]);

// Returns why the call is refused, or null when it may run.
export function guardToolCall(call: ToolCall, context: GuardContext): string | null {
  const tool = call.tool_name ?? "";
  const input = call.tool_input ?? {};
  if (tool === "Bash" && input.command) {
    return guardCommand(input.command, context.currentBranch);
  }
  if (["Edit", "Write", "MultiEdit", "NotebookEdit"].includes(tool)) {
    const file = input.file_path ?? input.notebook_path;
    if (file) {
      return guardEdit(file, context);
    }
  }
  return null;
}

export function guardCommand(command: string, currentBranch: string | null): string | null {
  for (const segment of command.split(/&&|\|\||[;|\n]/)) {
    const words = segment.trim().split(/\s+/).filter(Boolean).map(unquote);
    const pushAt = gitSubcommandAt(words);
    if (pushAt === -1 || words[pushAt] !== "push") continue;
    const reason = guardPush(words.slice(pushAt + 1), currentBranch);
    if (reason) return reason;
  }
  return null;
}

// Removes one pair of surrounding quotes, so "HEAD:main" reads as HEAD:main.
function unquote(word: string): string {
  return /^(["']).*\1$/.test(word) && word.length >= 2 ? word.slice(1, -1) : word;
}

// Where the git subcommand is in a command's words, skipping git's own
// options such as `-C <dir>`, or -1 when the words do not start with git.
function gitSubcommandAt(words: string[]): number {
  let gitAt = 0;
  while (gitAt < words.length && /^\w+=/.test(words[gitAt])) gitAt++; // VAR=value git ...
  if (words[gitAt] !== "git" && !words[gitAt]?.endsWith("/git")) return -1;
  let i = gitAt + 1;
  while (i < words.length && words[i].startsWith("-")) {
    i += GIT_OPTIONS_WITH_VALUE.has(words[i]) ? 2 : 1;
  }
  return i < words.length ? i : -1;
}

function guardPush(args: string[], currentBranch: string | null): string | null {
  const positional: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (FORCE_FLAGS.has(arg) || arg.startsWith("--force-with-lease")) {
      return "Force-pushing is not allowed (AGENTS.md, Git).";
    }
    if (DELETE_FLAGS.has(arg)) {
      return "Deleting a branch is not allowed (AGENTS.md, Git).";
    }
    if (PUSHES_EVERYTHING.has(arg)) {
      return "Pushing every branch could push main, which is not allowed (AGENTS.md, Git).";
    }
    if (FLAGS_WITH_VALUE.has(arg)) {
      i++;
      continue;
    }
    if (!arg.startsWith("-")) positional.push(arg);
  }

  const refspecs = positional.slice(1); // the first word is the remote
  if (refspecs.length === 0 && currentBranch === MAIN) {
    return "Pushing to main is not allowed: work on a branch (AGENTS.md, Git).";
  }
  for (const refspec of refspecs) {
    if (refspec.startsWith("+")) {
      return "Force-pushing is not allowed (AGENTS.md, Git).";
    }
    if (refspec.startsWith(":")) {
      return "Deleting a branch is not allowed (AGENTS.md, Git).";
    }
    const target = refspec.includes(":") ? refspec.slice(refspec.indexOf(":") + 1) : refspec;
    const branch = (target === "HEAD" ? currentBranch : target)?.replace(/^refs\/heads\//, "");
    if (branch === MAIN) {
      return "Pushing to main is not allowed: work on a branch (AGENTS.md, Git).";
    }
  }
  return null;
}

export function guardEdit(file: string, context: GuardContext): string | null {
  const root = context.repoRoot.replace(/\/+$/, "") + "/";
  const relative = (file.startsWith(root) ? file.slice(root.length) : file).replace(/^\.\//, "");
  if (context.mergedMigrations.has(relative)) {
    return `${relative} is already merged: fix it with a new migration instead (AGENTS.md, How to work).`;
  }
  return null;
}
