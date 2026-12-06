import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { buildPageMetadata } from "@/lib/seo";
import { getSiteConfig } from "@/lib/site";
import { getAdminCategories, getTools } from "@/lib/tools";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const config = await getSiteConfig();
  return buildPageMetadata({ pageKey: "sitemap", config, path: "/sitemap" });
}

const MAIN_PAGES = [
  { href: "/", label: "Homepage" },
  { href: "/tools", label: "All Tools" },
  { href: "/categories", label: "Categories" },
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact Us" },
  { href: "/faq", label: "Frequently Asked Questions" },
];

const LEGAL_PAGES = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
  { href: "/disclaimer", label: "Disclaimer" },
  { href: "/sitemap.xml", label: "XML Sitemap (for search engines)" },
];

export default async function SitemapPage() {
  const config = await getSiteConfig();
  const [tools, categories] = await Promise.all([getTools(), getAdminCategories()]);

  const byCategory = categories.map((category) => ({
    ...category,
    tools: tools.filter((t) => t.category === category.slug),
  }));

  return (
    <>
      <PageHeader
        eyebrow="Sitemap"
        title="Every page on this site"
        intro="A complete, human-readable index of all pages and tools."
      />
      <div className="container-page grid gap-8 py-12 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="font-bold text-navy-950">Main pages</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {MAIN_PAGES.map((page) => (
              <li key={page.href}>
                <Link href={page.href} className="text-slate-600 hover:text-blue-600">{page.label}</Link>
              </li>
            ))}
          </ul>
          <h2 className="mt-6 font-bold text-navy-950">Legal</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {LEGAL_PAGES.map((page) => (
              <li key={page.href}>
                <a href={page.href} className="text-slate-600 hover:text-blue-600">{page.label}</a>
              </li>
            ))}
          </ul>
        </div>
        {byCategory.map((category) => (
          <div key={category.slug} className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="font-bold text-navy-950">{category.name}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {category.tools.map((tool) => (
                <li key={tool.slug}>
                  <Link href={`/tools/${tool.slug}`} className="text-slate-600 hover:text-blue-600">{tool.name}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </>
  );
}
