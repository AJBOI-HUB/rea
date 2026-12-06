import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buildPageMetadata, JsonLd, jsonLdBreadcrumb } from "@/lib/seo";
import { getBaseUrl, getSiteConfig } from "@/lib/site";
import { getAdminCategories, getTools } from "@/lib/tools";
import { IconByName } from "@/components/icons";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const config = await getSiteConfig();
  return buildPageMetadata({ pageKey: "categories", config, path: "/categories" });
}

export default async function CategoriesPage() {
  const config = await getSiteConfig();
  const categories = await getAdminCategories();

  return (
    <>
      <JsonLd data={jsonLdBreadcrumb([{ name: "Home", path: "/" }, { name: "Categories", path: "/categories" }], config)} />
      <div className="border-b border-slate-200 bg-slate-50">
        <div className="container-page py-12 sm:py-14">
          <p className="text-xs font-bold tracking-widest text-blue-600 uppercase">Browse</p>
          <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-navy-950 sm:text-4xl">Tool categories</h1>
          <p className="mt-3 max-w-2xl text-slate-600">
            {config.siteName} organises every tool into focused collections so you can move from “what I need” to “done” in two clicks.
          </p>
        </div>
      </div>

      <div className="container-page grid gap-4 py-10 sm:grid-cols-2 sm:py-12 lg:grid-cols-3">
        {categories.map((category) => (
          <Link
            key={category.slug}
            href={`/categories/${category.slug}`}
            className="group rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg hover:shadow-blue-600/5"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/10 text-blue-700 transition group-hover:bg-blue-600 group-hover:text-white">
                <IconByName name={category.icon} className="h-5.5 w-5.5" />
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                {category.toolCount} tool{category.toolCount === 1 ? "" : "s"}
              </span>
            </div>
            <h2 className="mt-4 text-lg font-bold text-navy-950">{category.name}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{category.description}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-blue-600 opacity-0 transition group-hover:opacity-100">
              Explore <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
