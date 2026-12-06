import type { Metadata } from "next";
import { getBaseUrl, getSiteConfig, type SiteConfig } from "./site";
import type { MergedTool } from "./tools";

export interface PageMetaInput {
  pageKey: string;
  config?: SiteConfig;
  path: string;
  overrides?: { title?: string; description?: string };
  type?: "website" | "article";
  noIndex?: boolean;
}

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Build full Next.js Metadata (title, description, canonical, OG, Twitter). */
export async function buildPageMetadata(input: PageMetaInput): Promise<Metadata> {
  const config = input.config ?? (await getSiteConfig());
  const fallback = config.seo.pages[input.pageKey] ?? { title: config.siteName, description: config.description };
  const title = clean(input.overrides?.title || fallback.title);
  const description = clean(input.overrides?.description || fallback.description);
  const base = getBaseUrl(config);
  const url = `${base}${input.path === "/" ? "" : input.path}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    keywords: ["Nigeria", "free online tools", config.siteName],
    robots: input.noIndex ? { index: false, follow: false } : undefined,
    openGraph: {
      title,
      description,
      url,
      siteName: config.siteName,
      type: input.type ?? "website",
      locale: "en_NG",
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export interface ToolMetaInput {
  tool: MergedTool;
  config?: SiteConfig;
}

/** SEO metadata for a tool page, honouring admin overrides. */
export async function buildToolMetadata(input: ToolMetaInput): Promise<Metadata> {
  const config = input.config ?? (await getSiteConfig());
  const title = clean(input.tool.seoTitle || `${input.tool.name} — Free Online Tool`);
  const description = clean(input.tool.seoDescription || input.tool.shortDescription);
  const base = getBaseUrl(config);
  const url = `${base}/tools/${input.tool.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    keywords: input.tool.keywords,
    openGraph: {
      title,
      description,
      url,
      siteName: config.siteName,
      type: "website",
      locale: "en_NG",
    },
    twitter: { card: "summary", title, description },
  };
}

// ---------------------------------------------------------------------------
// JSON-LD structured data
// ---------------------------------------------------------------------------

export function jsonLdWebsite(config: SiteConfig): object {
  const base = getBaseUrl(config);
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: config.siteName,
    alternateName: "AJTOOLS",
    url: base,
    description: config.description,
    inLanguage: "en-NG",
    potentialAction: {
      "@type": "SearchAction",
      target: `${base}/tools?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

export function jsonLdOrganization(config: SiteConfig): object {
  const base = getBaseUrl(config);
  const sameAs = Object.values(config.social).filter((v) => v.trim());
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: config.siteName,
    url: base,
    description: config.tagline,
    email: config.contactEmail,
    ...(sameAs.length ? { sameAs } : {}),
  };
}

export function jsonLdTool(tool: MergedTool, config: SiteConfig): object {
  const base = getBaseUrl(config);
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: tool.name,
    url: `${base}/tools/${tool.slug}`,
    description: tool.shortDescription,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any (web browser)",
    offers: { "@type": "Offer", price: "0", priceCurrency: "NGN" },
  };
}

export function jsonLdBreadcrumb(items: { name: string; path: string }[], config: SiteConfig): object {
  const base = getBaseUrl(config);
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${base}${item.path === "/" ? "" : item.path}`,
    })),
  };
}

export function jsonLdFaq(faqs: { q: string; a: string }[]): object {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.q,
      acceptedAnswer: { "@type": "Answer", text: faq.a },
    })),
  };
}

export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
