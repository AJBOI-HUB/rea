import { getAdminCategories, getAdminTools } from "@/lib/tools";
import ToolsManager from "@/components/admin/ToolsManager";

export const dynamic = "force-dynamic";

export default async function AdminToolsPage() {
  const [tools, categories] = await Promise.all([getAdminTools(), getAdminCategories()]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-950">Tools</h1>
        <p className="mt-1 text-sm text-slate-500">
          Enable or disable tools, choose homepage features, override SEO metadata and re-categorise.
        </p>
      </div>
      <ToolsManager tools={tools} categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} />
    </div>
  );
}
