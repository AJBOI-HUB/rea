"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";

interface ToolSummary {
  slug: string;
  name: string;
  shortDescription: string;
}

export default function HeroSearch({ tools }: { tools: ToolSummary[] }) {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return tools
      .filter((t) => `${t.name} ${t.shortDescription}`.toLowerCase().includes(q))
      .slice(0, 6);
  }, [query, tools]);

  const showSuggestions = focused && query.trim().length > 0;

  function goToResults() {
    const q = query.trim();
    router.push(q ? `/tools?q=${encodeURIComponent(q)}` : "/tools");
  }

  return (
    <div ref={rootRef} className="relative mx-auto w-full max-w-2xl">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setFocused(false);
          goToResults();
        }}
      >
        <div className="flex items-center rounded-2xl bg-white shadow-xl shadow-black/20 ring-1 ring-white/10 transition focus-within:ring-2 focus-within:ring-blue-400">
          <Search className="ml-4 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            placeholder="Search a tool — e.g. CV, VAT, WhatsApp link…"
            aria-label="Search all tools"
            className="h-13 w-full bg-transparent px-3 py-4 text-[15px] text-navy-950 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="submit"
            className="m-1.5 shrink-0 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 active:scale-[0.98]"
          >
            Search
          </button>
        </div>
      </form>

      {showSuggestions && (
        <ul
          className="absolute z-30 mt-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          role="listbox"
          aria-label="Tool suggestions"
        >
          {suggestions.length === 0 ? (
            <li className="px-4 py-3 text-sm text-slate-500">
              No direct match — press Enter to browse all tools.
            </li>
          ) : (
            suggestions.map((tool) => (
              <li key={tool.slug} role="option" aria-selected={false}>
                <Link
                  href={`/tools/${tool.slug}`}
                  className="flex items-center gap-3 px-4 py-3 transition hover:bg-blue-50"
                >
                  <Search className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-semibold text-navy-950">{tool.name}</span>
                    <span className="block truncate text-xs text-slate-500">{tool.shortDescription}</span>
                  </span>
                </Link>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
