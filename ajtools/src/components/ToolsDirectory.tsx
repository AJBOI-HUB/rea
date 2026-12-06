"use client";

import { useMemo, useState } from "react";
import { SearchX, Search } from "lucide-react";
import ToolCard from "@/components/ToolCard";
import type { MergedTool } from "@/lib/tools";
import { inputClass } from "@/components/tools/ui";

export default function ToolsDirectory({
  tools,
  categories,
  initialQuery = "",
}: {
  tools: MergedTool[];
  categories: { slug: string; name: string }[];
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<string>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let result = tools;
    if (category !== "all") result = result.filter((t) => t.category === category);
    if (q) {
      result = result.filter((t) =>
        `${t.name} ${t.shortDescription} ${t.keywords.join(" ")} ${t.slug}`.toLowerCase().includes(q),
      );
    }
    return result;
  }, [tools, query, category]);

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search all tools — try 'invoice', 'CV', 'VAT'…"
          aria-label="Search tools"
          className="w-full rounded-2xl border border-slate-200 bg-white py-4 pr-4 pl-12 text-[15px] text-navy-950 shadow-sm transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
        />
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter by category">
        <button
          type="button"
          onClick={() => setCategory("all")}
          aria-pressed={category === "all"}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
            category === "all" ? "bg-navy-950 text-white" : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300"
          }`}
        >
          All tools
        </button>
        {categories.map((c) => (
          <button
            key={c.slug}
            type="button"
            onClick={() => setCategory(c.slug)}
            aria-pressed={category === c.slug}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              category === c.slug ? "bg-navy-950 text-white" : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300"
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="mt-12 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 py-16 text-center">
          <SearchX className="h-10 w-10 text-slate-300" aria-hidden="true" />
          <p className="font-semibold text-navy-950">No tools match your search</p>
          <p className="max-w-sm text-sm text-slate-500">
            Try a different keyword, or{" "}
            <button type="button" onClick={() => { setQuery(""); setCategory("all"); }} className="font-semibold text-blue-600">
              clear the filters
            </button>{" "}
            to see every tool.
          </p>
        </div>
      ) : (
        <>
          <p className="mt-8 text-sm text-slate-500" role="status">
            Showing <strong className="text-navy-950">{filtered.length}</strong> tool{filtered.length === 1 ? "" : "s"}
            {category !== "all" ? ` in ${categories.find((c) => c.slug === category)?.name}` : ""}
            {query.trim() ? ` for “${query.trim()}”` : ""}
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} showCategory />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
