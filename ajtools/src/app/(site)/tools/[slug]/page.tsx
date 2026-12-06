import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, ExternalLink } from "lucide-react";
import ToolCard from "@/components/ToolCard";
import ToolRenderer from "@/components/ToolRenderer";
import ToolViewTracker from "@/components/ToolViewTracker";
import FaqAccordion from "@/components/FaqAccordion";
import { AdSlot } from "@/components/AdSlot";
import { IconByName } from "@/components/icons";
import { JsonLd, buildToolMetadata, jsonLdBreadcrumb, jsonLdFaq, jsonLdTool } from "@/lib/seo";
import { getBaseUrl, getSiteConfig } from "@/lib/site";
import { getFeaturedTools, getToolBySlug, getTools, relatedTools } from "@/lib/tools";
import { CATEGORY_MAP, type CategorySlug } from "@/lib/registry";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { slug } = await params;
  const tool = await getToolBySlug(slug);
  if (!tool) return { title: "Tool not found" };
  return buildToolMetadata({ tool });
}

export default async function ToolPage({ params }: { params: Params }) {
  const { slug } = await params;
  const tool = await getToolBySlug(slug);
  if (!tool) notFound();

  const config = await getSiteConfig();
  const allTools = await getTools();
  const related = relatedTools(tool, allTools, 3);
  const popular = (await getFeaturedTools(5)).filter((t) => t.slug !== tool.slug).slice(0, 4);
  const category = CATEGORY_MAP.get(tool.category as CategorySlug);
  const base = getBaseUrl(config);

  const breadcrumb = [
    { name: "Home", path: "/" },
    { name: "All Tools", path: "/tools" },
    { name: category?.name ?? "Tools", path: `/categories/${tool.category}` },
    { name: tool.name, path: `/tools/${tool.slug}` },
  ];

  return (
    <>
      <ToolViewTracker slug={tool.slug} />
      <JsonLd data={jsonLdTool(tool, config)} />
      <JsonLd data={jsonLdBreadcrumb(breadcrumb, config)} />
      {tool.faqs.length > 0 && <JsonLd data={jsonLdFaq(tool.faqs)} />}

      <div className="container-page pt-6">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-slate-500">
          <Link href="/" className="hover:text-blue-600">Home</Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
          <Link href="/tools" className="hover:text-blue-600">All Tools</Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
          <Link href={`/categories/${tool.category}`} className="hover:text-blue-600">
            {category?.name ?? "Tools"}
          </Link>
          <ChevronRight className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
          <span className="font-medium text-navy-950" aria-current="page">{tool.name}</span>
        </nav>
      </div>

      <div className="container-page pb-6">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0">
            {/* Header */}
            <div className="mt-2 flex items-start gap-4">
              <span className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-blue-600/10 text-blue-700">
                <IconByName name={tool.icon} className="h-6.5 w-6.5" />
              </span>
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-navy-950 sm:text-3xl">{tool.name}</h1>
                <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600">{tool.shortDescription}</p>
              </div>
            </div>

            {/* Tool */}
            <div className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              {tool.component ? (
                <ToolRenderer componentKey={tool.component} />
              ) : (
                <div className="space-y-5 text-center">
                  <p className="text-slate-600">{tool.shortDescription}</p>
                  <a
                    href={tool.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                  >
                    Open tool <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <p className="text-xs text-slate-400">Opens in a new tab</p>
                </div>
              )}
            </div>

            <AdSlot placement="inContent" className="mt-8" minHeight={110} />

            {tool.howTo.length > 0 && (
              <section className="mt-10" aria-labelledby="how-to">
                <h2 id="how-to" className="text-xl font-extrabold tracking-tight text-navy-950">How to use the {tool.name.toLowerCase()}</h2>
                <ol className="mt-4 space-y-3">
                  {tool.howTo.map((step, i) => (
                    <li key={i} className="flex gap-3.5 rounded-xl border border-slate-200 bg-white p-4">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600/10 text-[13px] font-bold text-blue-700">
                        {i + 1}
                      </span>
                      <span className="text-sm leading-relaxed text-slate-600">{step}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {tool.description.length > 0 && (
              <section className="mt-10" aria-labelledby="about-tool">
                <h2 id="about-tool" className="text-xl font-extrabold tracking-tight text-navy-950">About this tool</h2>
                <div className="prose prose-slate prose-sm mt-4 max-w-none prose-p:leading-relaxed">
                  {tool.description.map((paragraph, i) => (
                    <p key={i}>{paragraph}</p>
                  ))}
                </div>
              </section>
            )}

            {tool.faqs.length > 0 && (
              <section className="mt-10" aria-labelledby="tool-faq">
                <h2 id="tool-faq" className="text-xl font-extrabold tracking-tight text-navy-950">
                  {tool.name} — FAQs
                </h2>
                <div className="mt-4">
                  <FaqAccordion items={tool.faqs} />
                </div>
              </section>
            )}

            {related.length > 0 && (
              <section className="mt-12" aria-labelledby="related-tools">
                <h2 id="related-tools" className="text-xl font-extrabold tracking-tight text-navy-950">Related tools</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {related.map((rel) => (
                    <ToolCard key={rel.slug} tool={rel} />
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Sidebar */}
          <aside className="hidden lg:block" aria-label="Sidebar">
            <div className="sticky top-24 space-y-6">
              <AdSlot placement="sidebar" minHeight={250} />
              {popular.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-sm font-bold tracking-wide text-navy-950 uppercase">Popular tools</h2>
                  <ul className="mt-3 space-y-1">
                    {popular.map((p) => (
                      <li key={p.slug}>
                        <Link
                          href={`/tools/${p.slug}`}
                          className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-medium text-slate-600 transition hover:bg-blue-50 hover:text-blue-700"
                        >
                          <IconByName name={p.icon} className="h-4 w-4 shrink-0 text-slate-400" />
                          {p.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600">
                <p className="font-semibold text-navy-950">Free & private</p>
                <p className="mt-1.5 leading-relaxed">
                  {tool.name} runs entirely in your browser. No sign-up, no charges, and your inputs stay on your device.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
