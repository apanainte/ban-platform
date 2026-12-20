"use client";

import { useState } from "react";

// Copies a post's text for the WhatsApp community (R46). WhatsApp has no
// way for software to post in a community, so an admin pastes it there.
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <>
      <button
        type="button"
        className="secondary"
        aria-label={label}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setState("copied");
          } catch {
            setState("failed");
          }
        }}
      >
        Copy for WhatsApp
      </button>{" "}
      <span role="status">
        {state === "copied"
          ? "Copied. Paste it into the community's announcements."
          : state === "failed"
            ? "Copying did not work: select the text of the post and copy it."
            : ""}
      </span>
    </>
  );
}
