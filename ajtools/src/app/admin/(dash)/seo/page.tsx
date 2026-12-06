import { getSiteConfig } from "@/lib/site";
import SeoForm from "@/components/admin/SeoForm";

export const dynamic = "force-dynamic";

export default async function AdminSeoPage() {
  const config = await getSiteConfig();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-950">SEO metadata</h1>
        <p className="mt-1 text-sm text-slate-500">
          Page titles and descriptions for static pages. Tool-level SEO is managed under Tools.
        </p>
      </div>
      <SeoForm config={config} />
    </div>
  );
}
