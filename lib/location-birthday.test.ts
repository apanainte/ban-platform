import { describe, expect, it } from "vitest";
import { formatBirthday, formatLocation, validateLocationBirthday } from "./location-birthday";

const draft = { city: " Synthetic  City ", country: "Synthetic Country", birthDay: "29", birthMonth: "2" };

describe("location and birthday (R27)", () => {
  it("keeps a city, a country and a day and month, with no year", () => {
    expect(validateLocationBirthday(draft)).toEqual({
      ok: true,
      value: { city: "Synthetic City", country: "Synthetic Country", birthDay: 29, birthMonth: 2 },
    });
  });

  it("requires every part", () => {
    const result = validateLocationBirthday({ city: " ", country: "", birthDay: "", birthMonth: "" });
    expect(result.ok).toBe(false);
    expect(!result.ok && Object.keys(result.errors).sort()).toEqual(["birthday", "city", "country"]);
  });

  it("refuses a day the month does not have", () => {
    expect(validateLocationBirthday({ ...draft, birthDay: "31", birthMonth: "4" }).ok).toBe(false);
    expect(validateLocationBirthday({ ...draft, birthDay: "30", birthMonth: "2" }).ok).toBe(false);
    expect(validateLocationBirthday({ ...draft, birthDay: "1", birthMonth: "13" }).ok).toBe(false);
    expect(validateLocationBirthday({ ...draft, birthDay: "1.5", birthMonth: "1" }).ok).toBe(false);
  });

  it("refuses a very long city or country", () => {
    expect(validateLocationBirthday({ ...draft, country: "x".repeat(101) }).ok).toBe(false);
  });

  it("shows what is stored, and says when nothing is", () => {
    expect(formatBirthday(7, 3)).toBe("7 March");
    expect(formatBirthday(null, null)).toBe("not given");
    expect(formatLocation("Synthetic City", "Synthetic Country")).toBe("Synthetic City, Synthetic Country");
    expect(formatLocation(null, null)).toBe("not given");
  });
});
