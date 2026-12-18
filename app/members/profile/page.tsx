import { redirect } from "next/navigation";

// The profile became My Account (R32). Old links still work.
export default function ProfilePage() {
  redirect("/members/account");
}
