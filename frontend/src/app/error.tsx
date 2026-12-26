"use client";

import Link from "next/link";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorPage({ error, reset }: GlobalErrorProps) {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 text-center">
      <div className="w-full rounded-2xl border border-rule bg-sheet p-8">
        <p className="text-xs font-medium text-miss">Something went wrong</p>
        <h1 className="mt-2 font-serif text-3xl font-medium text-ink">
          Unable to load this screen
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {error.message || "An unexpected error occurred in the browser."}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition hover:bg-sky-300"
          >
            Try again
          </button>
          <Link
            href="/"
            className="rounded-xl border border-rule-strong px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-white/5"
          >
            All notes
          </Link>
        </div>
      </div>
    </main>
  );
}
