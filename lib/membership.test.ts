import { describe, expect, it } from "vitest";
import { activeMemberCases } from "./membership-cases";
import { isActiveMember, membershipStatuses } from "./membership";

describe("isActiveMember", () => {
  it.each(activeMemberCases)(
    "$name",
    ({ status, membershipEnd, asOf, expected }) => {
      const end = membershipEnd === null ? null : new Date(membershipEnd);
      expect(isActiveMember(status, end, new Date(asOf))).toBe(expected);
    },
  );

  it("covers every status, the day the end passes, and an end exactly now", () => {
    expect(new Set(activeMemberCases.map((item) => item.status))).toEqual(
      new Set(membershipStatuses),
    );

    const passed = activeMemberCases.find(
      (item) => item.name === "member the day the end date has passed",
    );
    const exact = activeMemberCases.find(
      (item) => item.name === "member at an end date exactly now",
    );

    expect(passed?.expected).toBe(false);
    expect(exact?.status).toBe("member");
    expect(exact?.membershipEnd).toBe(exact?.asOf);
    expect(exact?.expected).toBe(false);
  });
});
