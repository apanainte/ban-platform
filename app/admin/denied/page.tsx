import Link from "next/link";

export default function AdminDeniedPage() {
  return (
    <main>
      <h1>Admin area</h1>
      <p>You can&apos;t open the admin area.</p>
      <p>
        <Link href="/">Back</Link>
      </p>
    </main>
  );
}
