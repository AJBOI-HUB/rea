import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import { CATEGORY_MAP, type CategorySlug } from "@/lib/registry";
import type { MergedTool } from "@/lib/tools";
import { IconByName } from "./icons";

const CATEGORY_STYLES: Record<string, { iconBg: string; badge: string }> = {
  financial: { iconBg: "bg-emerald-50 text-emerald-700 group-hover:bg-emerald-100", badge: "bg-emerald-50 text-emerald-700" },
  whatsapp: { iconBg: "bg-green-50 text-green-700 group-hover:bg-green-100", badge: "bg-green-50 text-green-700" },
  career: { iconBg: "bg-indigo-50 text-indigo-700 group-hover:bg-indigo-100", badge: "bg-indigo-50 text-indigo-700" },
  document: { iconBg: "bg-amber-50 text-amber-700 group-hover:bg-amber-100", badge: "bg-amber-50 text-amber-700" },
  business: { iconBg: "bg-sky-50 text-sky-700 group-hover:bg-sky-100", badge: "bg-sky-50 text-sky-700" },
};

export function categoryStyle(slug: string) {
  return CATEGORY_STYLES[slug] ?? { iconBg: "bg-slate-100 text-slate-600", badge: "bg-slate-100 text-slate-600" };
}

export default function ToolCard({ tool, showCategory = false }: { tool: MergedTool; showCategory?: boolean }) {
  const style = categoryStyle(tool.category);
  const category = CATEGORY_MAP.get(tool.category as CategorySlug);
  const isExternal = Boolean(tool.externalUrl);

  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition ${style.iconBg}`}>
          <IconByName name={tool.icon} className="h-5.5 w-5.5" />
        </span>
        <span className="flex items-center gap-1.5">
          {tool.recent && (
            <span className="rounded-full bg-blue-600/10 px-2 py-0.5 text-[10px] font-bold tracking-wide text-blue-700 uppercase">New</span>
          )}
          {isExternal ? (
            <ExternalLink className="h-4 w-4 text-slate-300 transition group-hover:text-blue-600" aria-hidden="true" />
          ) : (
            <ArrowRight className="h-4 w-4 -translate-x-1 text-slate-300 opacity-0 transition-all group-hover:translate-x-0 group-hover:text-blue-600 group-hover:opacity-100" aria-hidden="true" />
          )}
        </span>
      </div>
      <h3 className="mt-4 text-[15px] font-semibold text-navy-950">{tool.name}</h3>
      <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-500">{tool.shortDescription}</p>
      {showCategory && category && (
        <span className={`mt-3 inline-block rounded-full px-2.5 py-1 text-[11px] font-medium ${style.badge}`}>{category.name}</span>
      )}
    </>
  );

  if (isExternal) {
    return (
      <a
        href={tool.externalUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg hover:shadow-blue-600/5"
      >
        {body}
      </a>
    );
  }

  return (
    <Link
      href={`/tools/${tool.slug}`}
      className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg hover:shadow-blue-600/5"
    >
      {body}
    </Link>
  );
}
