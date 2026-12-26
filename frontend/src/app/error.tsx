"use client";

import Link from "next/link";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorPage({ error, reset }: GlobalErrorProps) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 text-center">
      <div className="w-full rounded-2xl border border-red-500/30 bg-zinc-900/70 p-8">
        <p className="text-xs font-medium uppercase tracking-wider text-red-300">
          Something went wrong
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-white">
          Unable to render this page
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          {error.message || "An unexpected client error occurred."}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
          >
            Try Again
          </button>
          <Link
            href="/"
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm text-zinc-200 transition hover:border-amber-500/60 hover:text-white"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
