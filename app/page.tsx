import Link from "next/link";

export default function Home() {
  return (
    <main>
      <h1>BAN members platform</h1>
      <p>
        <Link href="/apply">Apply for membership</Link>
      </p>
      <p>
        <Link href="/sign-in">Admin sign-in</Link>
      </p>
    </main>
  );
}
