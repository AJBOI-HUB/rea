"use client";

import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Loader2, Plus, Search, Trash2 } from "lucide-react";
import type { MergedTool } from "@/lib/tools";
import { AdminButton, AdminField, Toggle, adminInputClass } from "./ui";

interface Props {
  tools: MergedTool[];
  categories: { slug: string; name: string }[];
}

export default function ToolsManager({ tools, categories }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { seoTitle: string; seoDescription: string; category: string }>>({});

  // Custom tool creation
  const [showAdd, setShowAdd] = useState(false);
  const [newTool, setNewTool] = useState({ name: "", slug: "", category: "business", shortDescription: "", externalUrl: "" });
  const [addBusy, setAddBusy] = useState(false);

  const filtered = tools.filter((t) => `${t.name} ${t.slug} ${t.category}`.toLowerCase().includes(query.trim().toLowerCase()));

  async function patch(slug: string, body: Record<string, unknown>) {
    setBusySlug(slug);
    setError("");
    const response = await fetch(`/api/admin/tools/${encodeURIComponent(slug)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusySlug(null);
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Update failed");
      return false;
    }
    router.refresh();
    return true;
  }

  async function remove(slug: string, name: string) {
    if (!confirm(`Remove "${name}" from the site? Built-in tools can be restored by a developer; admin-added link tools are deleted permanently.`)) return;
    setBusySlug(slug);
    setError("");
    const response = await fetch(`/api/admin/tools/${encodeURIComponent(slug)}`, { method: "DELETE" });
    setBusySlug(null);
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Delete failed");
      return;
    }
    router.refresh();
  }

  async function addTool() {
    setAddBusy(true);
    setError("");
    const response = await fetch("/api/admin/tools", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newTool),
    });
    setAddBusy(false);
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Could not add tool");
      return;
    }
    setNewTool({ name: "", slug: "", category: "business", shortDescription: "", externalUrl: "" });
    setShowAdd(false);
    router.refresh();
  }

  function draftFor(tool: MergedTool) {
    return (
      drafts[tool.slug] ?? {
        seoTitle: tool.seoTitle ?? "",
        seoDescription: tool.seoDescription ?? "",
        category: tool.category,
      }
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools…"
            aria-label="Search tools"
            className={`${adminInputClass} w-72 pl-9`}
          />
        </div>
        <AdminButton onClick={() => setShowAdd((v) => !v)}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add external tool
        </AdminButton>
      </div>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700" role="alert">{error}</p>}

      {showAdd && (
        <div className="space-y-4 rounded-2xl border border-blue-200 bg-blue-50/50 p-5">
          <p className="text-sm text-slate-600">
            Add a tool that opens an external URL (it appears in the directory and navigation). Fully-coded in-platform
            tools are added by a developer through the code registry.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <AdminField label="Name">
              <input value={newTool.name} onChange={(e) => setNewTool((t) => ({ ...t, name: e.target.value }))} className={adminInputClass} placeholder="CBN Exchange Rates" />
            </AdminField>
            <AdminField label="Slug (URL part)" hint="lowercase-with-hyphens, e.g. cbn-exchange-rates">
              <input value={newTool.slug} onChange={(e) => setNewTool((t) => ({ ...t, slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") }))} className={adminInputClass} />
            </AdminField>
            <AdminField label="Category">
              <select value={newTool.category} onChange={(e) => setNewTool((t) => ({ ...t, category: e.target.value }))} className={adminInputClass}>
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>{c.name}</option>
                ))}
              </select>
            </AdminField>
            <AdminField label="External URL">
              <input value={newTool.externalUrl} onChange={(e) => setNewTool((t) => ({ ...t, externalUrl: e.target.value }))} className={adminInputClass} placeholder="https://…" />
            </AdminField>
            <div className="sm:col-span-2">
              <AdminField label="Short description" hint="Shown on the tool card (10–200 characters)">
                <input value={newTool.shortDescription} onChange={(e) => setNewTool((t) => ({ ...t, shortDescription: e.target.value }))} className={adminInputClass} />
              </AdminField>
            </div>
          </div>
          <AdminButton onClick={addTool} disabled={addBusy}>
            {addBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} Create tool
          </AdminButton>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-slate-50 text-left text-xs tracking-wide text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Tool</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Featured</th>
              <th className="px-4 py-3">Views</th>
              <th className="px-4 py-3">SEO</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((tool) => {
              const draft = draftFor(tool);
              return (
                <Fragment key={tool.slug}>
                  <tr className={busySlug === tool.slug ? "opacity-60" : ""}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-950">{tool.name}</p>
                      <p className="text-xs text-slate-400">
                        /tools/{tool.slug} · {tool.category}{tool.isCustom ? " · external" : ""}{tool.deleted ? " · removed" : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Toggle
                        checked={tool.enabled}
                        label={`Enable ${tool.name}`}
                        onChange={(v) => patch(tool.slug, { enabled: v })}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Toggle checked={tool.featured} label={`Feature ${tool.name}`} onChange={(v) => patch(tool.slug, { featured: v })} />
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-600">{tool.views.toLocaleString("en-NG")}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setExpanded((cur) => (cur === tool.slug ? null : tool.slug))}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:border-blue-400 hover:text-blue-700"
                        aria-expanded={expanded === tool.slug}
                      >
                        Edit {expanded === tool.slug ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => remove(tool.slug, tool.name)}
                        className="rounded-lg p-2 text-red-500 transition hover:bg-red-50"
                        aria-label={`Remove ${tool.name}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                  {expanded === tool.slug && (
                    <tr>
                      <td colSpan={6} className="border-t border-slate-100 bg-slate-50/60 px-4 py-4">
                        <div className="grid gap-4 lg:grid-cols-3">
                          <AdminField label="SEO title override" hint="Leave empty to use the default">
                            <input
                              value={draft.seoTitle}
                              onChange={(e) => setDrafts((d) => ({ ...d, [tool.slug]: { ...draft, seoTitle: e.target.value } }))}
                              className={adminInputClass}
                              maxLength={120}
                            />
                          </AdminField>
                          <AdminField label="SEO description override" hint="Leave empty to use the default">
                            <input
                              value={draft.seoDescription}
                              onChange={(e) => setDrafts((d) => ({ ...d, [tool.slug]: { ...draft, seoDescription: e.target.value } }))}
                              className={adminInputClass}
                              maxLength={300}
                            />
                          </AdminField>
                          <AdminField label="Category">
                            <select
                              value={draft.category}
                              onChange={(e) => setDrafts((d) => ({ ...d, [tool.slug]: { ...draft, category: e.target.value } }))}
                              className={adminInputClass}
                            >
                              {categories.map((c) => (
                                <option key={c.slug} value={c.slug}>{c.name}</option>
                              ))}
                            </select>
                          </AdminField>
                        </div>
                        <div className="mt-3">
                          <AdminButton
                            onClick={async () => {
                              const ok = await patch(tool.slug, {
                                seoTitle: draft.seoTitle || undefined,
                                seoDescription: draft.seoDescription || undefined,
                                category: draft.category,
                              });
                              if (ok) setExpanded(null);
                            }}
                          >
                            Save changes
                          </AdminButton>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400">
        {filtered.length} tool{filtered.length === 1 ? "" : "s"} shown. Featured tools appear in the homepage &ldquo;Popular tools&rdquo; section.
      </p>
    </div>
  );
}
