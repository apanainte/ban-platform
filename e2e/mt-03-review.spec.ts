import { expect, test } from "./fixtures";
import { accept, applicant, apply, applicationCard, expectOutbox, reject } from "./helpers";

// MT-03 (R4).
test("MT-03: the admin sees every field, accepts one and rejects another", async ({ page, admin }) => {
  const person = applicant("mt03");
  await apply(page, person);

  await admin.goto("/admin");
  const card = applicationCard(admin, person.email);
  await expect(card.getByRole("heading", { name: `${person.firstName} ${person.surname}` })).toBeVisible();
  await expect(card.locator(".chip")).toHaveText("BEST alumnus");
  const field = (label: string) => card.locator(`dt:text-is("${label}") + dd`);
  await expect(field("Email")).toHaveText(person.email);
  await expect(field("Lives in")).toHaveText("Valencia, Spain");
  await expect(field("Birthday")).toHaveText("12 May");
  await expect(field("WhatsApp")).toHaveText("+34600000042");
  await expect(field("BEST alumnus")).toHaveText("Yes");
  await expect(field("Local groups")).toHaveText("Lisbon");
  await expect(field("Comments")).toHaveText("Synthetic end-to-end test.");
  const linkedin = card.getByRole("link", { name: person.linkedinUrl });
  await expect(linkedin).toHaveAttribute("href", person.linkedinUrl ?? "");

  await accept(admin, person.email);
  const accepted = await expectOutbox(person.email, "accepted");
  expect(accepted.body).toContain("http://127.0.0.1:3000/");

  // A non-alumnus is marked with a yellow chip and shows how they are
  // connected; this one is rejected.
  const note = "Synthetic note: trainer at a BEST Lisbon summer course.";
  const other = { ...applicant("mt03-reject"), bestAlumnus: false, connectionNote: note };
  await apply(page, other);
  await admin.goto("/admin");
  const otherCard = applicationCard(admin, other.email);
  await expect(otherCard.locator(".chip")).toHaveText("Not a BEST alumnus");
  await expect(otherCard.locator(".connection")).toHaveText(`How they are connected: ${note}`);
  await expect(otherCard.locator(`dt:text-is("BEST alumnus") + dd`)).toHaveText("No");
  const reason = "Synthetic reason that only admins may read";
  await reject(admin, other.email, reason);
  const rejected = await expectOutbox(other.email, "rejected");
  expect(rejected.body).not.toContain(reason);
});
