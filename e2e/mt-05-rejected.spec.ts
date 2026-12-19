import { expect, test } from "./fixtures";
import { applicant, apply, reject, signIn } from "./helpers";

// MT-05 (R8).
test("MT-05: a rejected applicant sees only the rejected page", async ({ page, admin }) => {
  const person = applicant("mt05");
  await apply(page, person);
  await reject(admin, person.email, "Synthetic reason");

  await signIn(page, person.email);
  await expect(page).toHaveURL(/\/status$/);
  await expect(page.getByText("We reviewed your application and were not able to accept it.")).toBeVisible();
  // The footer shows the address on every page; this checks the page itself.
  await expect(page.getByRole("main").getByText("contactus@bestalumni.net")).toBeVisible();
  // Nothing else on the page: no member links, only signing out. The top bar
  // and footer (ADR-027) hold only the home link and the contact address.
  await expect(page.getByRole("main").getByRole("link")).toHaveCount(0);
  await expect(page.getByRole("link")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  // Every other page sends the person back to this one.
  for (const path of ["/members", "/members/account", "/pay"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/status$/);
  }
});
