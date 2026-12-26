import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 text-center">
      <div className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/70 p-8">
        <p className="font-mono text-xs uppercase tracking-wider text-amber-300">
          404
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-white">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          That viva session or page does not exist. Start a fresh session from
          your study notes.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
        >
          Go to VivaVault
        </Link>
      </div>
    </main>
  );
}
