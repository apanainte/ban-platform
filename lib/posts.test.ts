import { describe, expect, it } from "vitest";
import { postBodyMax, postTitleMax, validatePost, whatsappText } from "./posts";

// R46: posts from the board.
describe("validatePost", () => {
  it("trims the title and the message and needs both", () => {
    expect(validatePost({ title: "  Call for volunteers ", body: " Two hours a month.\n" })).toEqual({
      title: "Call for volunteers",
      body: "Two hours a month.",
    });
    expect(validatePost({ title: " ", body: "Text" })).toBeNull();
    expect(validatePost({ title: "Title", body: "  " })).toBeNull();
  });

  it("refuses a title or a message that is too long", () => {
    expect(validatePost({ title: "t".repeat(postTitleMax), body: "b".repeat(postBodyMax) })).not.toBeNull();
    expect(validatePost({ title: "t".repeat(postTitleMax + 1), body: "b" })).toBeNull();
    expect(validatePost({ title: "t", body: "b".repeat(postBodyMax + 1) })).toBeNull();
  });

  it("counts a CRLF line break as one character and stores it as a newline", () => {
    const body = `${"b".repeat(postBodyMax - 21)}${"\r\nb".repeat(10)}`;
    expect(body.length).toBe(postBodyMax + 9);
    const valid = validatePost({ title: "Title", body });
    expect(valid?.body.length).toBe(postBodyMax - 1);
    expect(valid?.body).not.toContain("\r");
    expect(validatePost({ title: "Title", body: "One\rTwo" })?.body).toBe("One\nTwo");
  });
});

describe("whatsappText", () => {
  it("puts the title in bold above the message, as WhatsApp writes bold", () => {
    expect(whatsappText({ title: "General Assembly", body: "Candidates by 28 February." })).toBe(
      "*General Assembly*\n\nCandidates by 28 February.",
    );
  });
});
