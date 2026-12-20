import { redirect } from "next/navigation";

// The WhatsApp community is a card on the member home page (mock-up merge).
export default function WhatsAppPage() {
  redirect("/members#whatsapp");
}
