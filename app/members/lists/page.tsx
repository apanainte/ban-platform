import { redirect } from "next/navigation";

// The mailing lists are a card on the member home page (mock-up merge).
export default function ListsPage() {
  redirect("/members#lists");
}
