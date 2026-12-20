import Link from "next/link";
import { applicationReceivedText } from "@/lib/messages";

export default function ApplicationReceivedPage() {
  return (
    <main>
      <h1>Application sent</h1>
      <p>{applicationReceivedText}</p>
      <p>
        <Link href="/">Back</Link>
      </p>
    </main>
  );
}
