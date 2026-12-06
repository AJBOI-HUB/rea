"use client";

import { RefreshCcw } from "lucide-react";

export default function SiteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center px-6 py-20 text-center">
      <p className="text-5xl" aria-hidden="true">🛠️</p>
      <h1 className="mt-4 text-2xl font-extrabold text-navy-950">Something went wrong</h1>
      <p className="mt-2 max-w-md text-slate-600">
        An unexpected error occurred. It has nothing to do with your device — try again, and if it keeps happening,
        please contact us.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-7 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
      >
        <RefreshCcw className="h-4 w-4" aria-hidden="true" /> Try again
      </button>
    </main>
  );
}
