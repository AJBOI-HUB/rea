"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SiteConfig } from "@/lib/site";
import { AdminButton, AdminField, SaveStatus, adminInputClass, useSaveState } from "./ui";

const PAGE_KEYS: { key: string; label: string }[] = [
  { key: "home", label: "Homepage" },
  { key: "tools", label: "All Tools page" },
  { key: "categories", label: "Categories page" },
  { key: "about", label: "About" },
  { key: "contact", label: "Contact" },
  { key: "privacy", label: "Privacy Policy" },
  { key: "terms", label: "Terms of Service" },
  { key: "disclaimer", label: "Disclaimer" },
  { key: "faq", label: "FAQ" },
  { key: "sitemap", label: "Sitemap" },
];

export default function SeoForm({ config }: { config: SiteConfig }) {
  const router = useRouter();
  const { state, run } = useSaveState();
  const [error, setError] = useState("");
  const [titleTemplate, setTitleTemplate] = useState(config.seo.titleTemplate);
  const [pages, setPages] = useState(config.seo.pages);

  async function save() {
    setError("");
    await run(async () => {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seo: {
            titleTemplate,
            pages: Object.fromEntries(
              PAGE_KEYS.map(({ key }) => [key, pages[key] ?? { title: "", description: "" }]),
            ),
          },
        }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "Save failed");
      }
      router.refresh();
    }).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : "Save failed");
    });
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-navy-950">Title template</h2>
        <p className="mt-1 text-sm text-slate-500">
          Use <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">%s</code> as the page name placeholder.
        </p>
        <div className="mt-4 max-w-lg">
          <input value={titleTemplate} onChange={(e) => setTitleTemplate(e.target.value)} className={adminInputClass} />
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="font-bold text-navy-950">Page titles & meta descriptions</h2>
        {PAGE_KEYS.map(({ key, label }) => {
          const meta = pages[key] ?? { title: "", description: "" };
          return (
            <div key={key} className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="font-semibold text-navy-950">{label}</p>
              <div className="mt-3 space-y-3">
                <AdminField label="Title" hint={`${meta.title.length}/160 characters`}>
                  <input
                    value={meta.title}
                    maxLength={160}
                    onChange={(e) => setPages((p) => ({ ...p, [key]: { ...meta, title: e.target.value } }))}
                    className={adminInputClass}
                  />
                </AdminField>
                <AdminField label="Meta description" hint={`${meta.description.length}/320 characters`}>
                  <textarea
                    value={meta.description}
                    maxLength={320}
                    rows={2}
                    onChange={(e) => setPages((p) => ({ ...p, [key]: { ...meta, description: e.target.value } }))}
                    className={adminInputClass}
                  />
                </AdminField>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-3">
        <AdminButton onClick={save} disabled={state === "saving"}>
          Save SEO settings
        </AdminButton>
        <SaveStatus state={state} />
        {error && <span className="text-xs font-semibold text-red-600">{error}</span>}
      </div>
    </div>
  );
}
