"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import type { AdminCategory } from "@/lib/tools";
import { AdminButton, AdminField, adminInputClass } from "./ui";

export default function CategoriesManager({ categories }: { categories: AdminCategory[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", description: "", icon: "Folder" });
  const [newCategory, setNewCategory] = useState({ name: "", description: "" });

  async function saveEdit(slug: string) {
    setBusy(true);
    setError("");
    const response = await fetch(`/api/admin/categories/${encodeURIComponent(slug)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    setBusy(false);
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Update failed");
      return;
    }
    setEditing(null);
    router.refresh();
  }

  async function addCategory() {
    setBusy(true);
    setError("");
    const response = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCategory.name, description: newCategory.description, icon: "Folder" }),
    });
    setBusy(false);
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Could not add category");
      return;
    }
    setNewCategory({ name: "", description: "" });
    router.refresh();
  }

  async function remove(slug: string, name: string) {
    if (!confirm(`Delete the "${name}" category?`)) return;
    setBusy(true);
    setError("");
    const response = await fetch(`/api/admin/categories/${encodeURIComponent(slug)}`, { method: "DELETE" });
    setBusy(false);
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Delete failed");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700" role="alert">{error}</p>}

      <div className="space-y-3">
        {categories.map((category) =>
          editing === category.slug ? (
            <div key={category.slug} className="rounded-2xl border border-blue-200 bg-blue-50/40 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <AdminField label="Name">
                  <input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} className={adminInputClass} />
                </AdminField>
                <AdminField label="Icon (Lucide icon name)" hint="e.g. Banknote, MessageCircle, Folder">
                  <input value={draft.icon} onChange={(e) => setDraft((d) => ({ ...d, icon: e.target.value }))} className={adminInputClass} />
                </AdminField>
                <div className="sm:col-span-2">
                  <AdminField label="Description">
                    <textarea value={draft.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} className={adminInputClass} rows={2} />
                  </AdminField>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <AdminButton onClick={() => saveEdit(category.slug)} disabled={busy}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} Save
                </AdminButton>
                <AdminButton variant="secondary" onClick={() => setEditing(null)}>
                  Cancel
                </AdminButton>
              </div>
            </div>
          ) : (
            <div key={category.slug} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="min-w-0">
                <p className="font-bold text-navy-950">
                  {category.name}
                  {category.isCustom && <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 uppercase">custom</span>}
                </p>
                <p className="mt-0.5 text-sm text-slate-500">{category.description}</p>
                <p className="mt-1 text-xs text-slate-400">
                  /categories/{category.slug} · {category.toolCount} tool{category.toolCount === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex gap-2">
                <AdminButton
                  variant="secondary"
                  onClick={() => {
                    setEditing(category.slug);
                    setDraft({ name: category.name, description: category.description, icon: category.icon });
                  }}
                >
                  Edit
                </AdminButton>
                {category.toolCount === 0 && (
                  <AdminButton variant="danger" onClick={() => remove(category.slug, category.name)}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
                  </AdminButton>
                )}
              </div>
            </div>
          ),
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="font-bold text-navy-950">Add a category</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <AdminField label="Name">
            <input value={newCategory.name} onChange={(e) => setNewCategory((c) => ({ ...c, name: e.target.value }))} className={adminInputClass} placeholder="Education tools" />
          </AdminField>
          <AdminField label="Description">
            <input value={newCategory.description} onChange={(e) => setNewCategory((c) => ({ ...c, description: e.target.value }))} className={adminInputClass} placeholder="Tools for students and teachers" />
          </AdminField>
        </div>
        <div className="mt-4">
          <AdminButton onClick={addCategory} disabled={busy || !newCategory.name.trim()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />} Create category
          </AdminButton>
        </div>
      </div>
    </div>
  );
}
