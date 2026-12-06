import { buildPageMetadata, JsonLd, jsonLdBreadcrumb } from "@/lib/seo";
import { getBaseUrl, getSiteConfig } from "@/lib/site";
import { getAdminCategories, getTools } from "@/lib/tools";
import ToolsDirectory from "@/components/ToolsDirectory";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const config = await getSiteConfig();
  return buildPageMetadata({ pageKey: "tools", config, path: "/tools" });
}

export default async function ToolsDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const config = await getSiteConfig();
  const [tools, categories] = await Promise.all([getTools(), getAdminCategories()]);

  return (
    <>
      <JsonLd data={jsonLdBreadcrumb([{ name: "Home", path: "/" }, { name: "All Tools", path: "/tools" }], config)} />
      <div className="border-b border-slate-200 bg-slate-50">
        <div className="container-page py-12 sm:py-14">
          <p className="text-xs font-bold tracking-widest text-blue-600 uppercase">Tool directory</p>
          <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-navy-950 sm:text-4xl">All AJTOOLS tools</h1>
          <p className="mt-3 max-w-2xl text-slate-600">
            Every free tool on {config.siteName}, in one place. Search by name or browse by category — no sign-up, no charges, ever.
          </p>
        </div>
      </div>
      <div className="container-page py-10 sm:py-12">
        <ToolsDirectory
          tools={tools}
          categories={categories.map((c) => ({ slug: c.slug, name: c.name }))}
          initialQuery={q ?? ""}
        />
      </div>
    </>
  );
}
