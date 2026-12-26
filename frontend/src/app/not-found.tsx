import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 text-center">
      <div className="w-full rounded-2xl border border-rule bg-sheet p-8">
        <p className="font-mono text-xs text-accent">404</p>
        <h1 className="mt-2 font-serif text-3xl font-medium text-ink">
          Page not found
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          This viva session or route does not exist. Start a new session from
          your notes library.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition hover:bg-sky-300"
        >
          Go to notes
        </Link>
      </div>
    </main>
  );
}
