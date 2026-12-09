import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page">
      <h1>Not on view</h1>
      <p>There is nothing hanging at this address.</p>
      <p>
        <Link href="/catalogue">See the catalogue</Link> or <Link href="/">walk in</Link>.
      </p>
    </main>
  );
}
