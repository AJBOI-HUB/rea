import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import ToolCard from "@/components/ToolCard";
import { buildPageMetadata, JsonLd, jsonLdBreadcrumb } from "@/lib/seo";
import { getBaseUrl, getSiteConfig } from "@/lib/site";
import { getAdminCategories, getTools } from "@/lib/tools";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { slug } = await params;
  const categories = await getAdminCategories();
  const category = categories.find((c) => c.slug === slug);
  if (!category) return { title: "Category not found" };
  const config = await getSiteConfig();
  return buildPageMetadata({
    pageKey: "categories",
    config,
    path: `/categories/${slug}`,
    overrides: {
      title: `${category.name} — Free Online Tools`,
      description: category.description,
    },
  });
}

export default async function CategoryPage({ params }: { params: Params }) {
  const { slug } = await params;
  const categories = await getAdminCategories();
  const category = categories.find((c) => c.slug === slug);
  if (!category) notFound();

  const config = await getSiteConfig();
  const tools = (await getTools()).filter((t) => t.category === slug);
  const base = getBaseUrl(config);
  void base;

  return (
    <>
      <JsonLd
        data={jsonLdBreadcrumb([{ name: "Home", path: "/" }, { name: "Categories", path: "/categories" }, { name: category.name, path: `/categories/${slug}` }], config)}
      />
      <div className="border-b border-slate-200 bg-slate-50">
        <div className="container-page py-12 sm:py-14">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-slate-500">
            <Link href="/" className="hover:text-blue-600">Home</Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
            <Link href="/categories" className="hover:text-blue-600">Categories</Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
            <span className="font-medium text-navy-950" aria-current="page">{category.name}</span>
          </nav>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-navy-950 sm:text-4xl">{category.name}</h1>
          <p className="mt-3 max-w-2xl text-slate-600">{category.description}</p>
        </div>
      </div>

      <div className="container-page py-10 sm:py-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {tools.map((tool) => (
            <ToolCard key={tool.slug} tool={tool} />
          ))}
        </div>

        <div className="mt-12 rounded-2xl border border-slate-200 bg-slate-50 p-6">
          <h2 className="font-bold text-navy-950">Other categories</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {categories
              .filter((c) => c.slug !== slug)
              .map((c) => (
                <Link
                  key={c.slug}
                  href={`/categories/${c.slug}`}
                  className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 transition hover:border-blue-300 hover:text-blue-700"
                >
                  {c.name}
                </Link>
              ))}
          </div>
        </div>
      </div>
    </>
  );
}
