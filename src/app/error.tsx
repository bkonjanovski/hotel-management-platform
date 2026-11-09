"use client";
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="setup">
      <h1>We couldn’t load this workspace.</h1>
      <p>
        Check your database connection and that all migrations have been
        applied, then try again.
      </p>
      <button className="button" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
