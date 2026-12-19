import { redirect } from "next/navigation";

// My data became the "Login, email and data" tab of My Account (R32). Old
// links still work.
export default function MyDataPage() {
  redirect("/members/account/login");
}
