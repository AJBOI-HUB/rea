import { readJson, writeJson } from "./store";

export type AdPlacement = "header" | "inContent" | "sidebar" | "footer";
export const AD_PLACEMENTS: AdPlacement[] = ["header", "inContent", "sidebar", "footer"];

export interface AdSlotConfig {
  enabled: boolean;
  provider: "adsense" | "custom";
  clientId: string;
  slotId: string;
  html: string;
}

export interface AdsConfig {
  enabled: boolean;
  slots: Record<AdPlacement, AdSlotConfig>;
}

export interface AnalyticsConfig {
  enabled: boolean;
  provider: "ga4" | "plausible" | "custom";
  id: string;
  customScript: string;
}

export interface PageMeta {
  title: string;
  description: string;
}

export interface SiteConfig {
  siteName: string;
  tagline: string;
  description: string;
  baseUrl: string;
  contactEmail: string;
  defaultCurrency: string;
  social: { twitter: string; facebook: string; instagram: string; linkedin: string };
  seo: { titleTemplate: string; pages: Record<string, PageMeta> };
  analytics: AnalyticsConfig;
  ads: AdsConfig;
  updatedAt?: string;
}

const emptySlot = (): AdSlotConfig => ({
  enabled: false,
  provider: "adsense",
  clientId: "",
  slotId: "",
  html: "",
});

const defaultAds = (): AdsConfig => ({
  enabled: false,
  slots: {
    header: emptySlot(),
    inContent: emptySlot(),
    sidebar: emptySlot(),
    footer: emptySlot(),
  },
});

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  siteName: "AJTOOLS Nigeria",
  tagline: "Useful tools. Zero charges.",
  description:
    "AJTOOLS Nigeria is a free online platform with fast, practical tools for Nigerians — calculators, CV builder, WhatsApp link generators, PDF and image tools. No sign-up, no charges.",
  baseUrl: process.env.NEXT_PUBLIC_SITE_URL?.trim() ?? "",
  contactEmail: "hello@ajtools.com.ng",
  defaultCurrency: "NGN",
  social: { twitter: "", facebook: "", instagram: "", linkedin: "" },
  seo: {
    titleTemplate: "%s | AJTOOLS Nigeria",
    pages: {
      home: {
        title: "AJTOOLS Nigeria — Free Online Tools for Nigerians",
        description:
          "Free online tools for everyday Nigerian life and business: calculators, CV builder, WhatsApp link generators, PDF and image converters. No sign-up, no charges.",
      },
      tools: {
        title: "All Tools — AJTOOLS Nigeria",
        description:
          "Browse every free tool on AJTOOLS Nigeria: financial calculators, WhatsApp link generators, career tools, document converters and business tools.",
      },
      categories: {
        title: "Tool Categories — AJTOOLS Nigeria",
        description:
          "Explore AJTOOLS Nigeria tool categories: financial, WhatsApp, career, document and business tools — all free, all fast.",
      },
      about: {
        title: "About AJTOOLS Nigeria",
        description:
          "Learn about AJTOOLS Nigeria — why we build free, fast, privacy-first online tools for Nigerians at home and in business.",
      },
      contact: {
        title: "Contact AJTOOLS Nigeria",
        description:
          "Get in touch with the AJTOOLS Nigeria team — send feedback, report an issue or suggest a new tool.",
      },
      privacy: {
        title: "Privacy Policy — AJTOOLS Nigeria",
        description:
          "How AJTOOLS Nigeria collects, uses and protects information, including cookies, advertising partners and your rights under the Nigeria Data Protection Act.",
      },
      terms: {
        title: "Terms of Service — AJTOOLS Nigeria",
        description:
          "The terms and conditions that govern your use of AJTOOLS Nigeria's free online tools and services.",
      },
      disclaimer: {
        title: "Disclaimer — AJTOOLS Nigeria",
        description:
          "Important information about the limits of AJTOOLS Nigeria calculators, converters and generators. Information only — not professional advice.",
      },
      faq: {
        title: "Frequently Asked Questions — AJTOOLS Nigeria",
        description:
          "Answers to common questions about AJTOOLS Nigeria: pricing, privacy, how the tools work, advertising and data handling.",
      },
      sitemap: {
        title: "Sitemap — AJTOOLS Nigeria",
        description: "A complete list of every page and tool on AJTOOLS Nigeria.",
      },
    },
  },
  analytics: { enabled: false, provider: "ga4", id: "", customScript: "" },
  ads: defaultAds(),
};

const SITE_FILE = "site.json";

export async function getSiteConfig(): Promise<SiteConfig> {
  const stored = await readJson<Partial<SiteConfig>>(SITE_FILE, {});
  const merged: SiteConfig = {
    ...DEFAULT_SITE_CONFIG,
    ...stored,
    social: { ...DEFAULT_SITE_CONFIG.social, ...(stored.social ?? {}) },
    seo: {
      ...DEFAULT_SITE_CONFIG.seo,
      ...(stored.seo ?? {}),
      pages: {
        ...DEFAULT_SITE_CONFIG.seo.pages,
        ...(stored.seo?.pages ?? {}),
      },
    },
    analytics: { ...DEFAULT_SITE_CONFIG.analytics, ...(stored.analytics ?? {}) },
    ads: {
      ...DEFAULT_SITE_CONFIG.ads,
      ...(stored.ads ?? {}),
      slots: {
        header: { ...emptySlot(), ...(stored.ads?.slots?.header ?? {}) },
        inContent: { ...emptySlot(), ...(stored.ads?.slots?.inContent ?? {}) },
        sidebar: { ...emptySlot(), ...(stored.ads?.slots?.sidebar ?? {}) },
        footer: { ...emptySlot(), ...(stored.ads?.slots?.footer ?? {}) },
      },
    },
  };
  return merged;
}

export async function saveSiteConfig(patch: Partial<SiteConfig>): Promise<SiteConfig> {
  const current = await getSiteConfig();
  const next: SiteConfig = {
    ...current,
    ...patch,
    social: patch.social ? { ...current.social, ...patch.social } : current.social,
    seo: patch.seo
      ? {
          titleTemplate: patch.seo.titleTemplate ?? current.seo.titleTemplate,
          pages: { ...current.seo.pages, ...patch.seo.pages },
        }
      : current.seo,
    analytics: patch.analytics ? { ...current.analytics, ...patch.analytics } : current.analytics,
    ads: patch.ads ? { ...current.ads, ...patch.ads } : current.ads,
    updatedAt: new Date().toISOString(),
  };
  await writeJson(SITE_FILE, next);
  return next;
}

export function getBaseUrl(config?: SiteConfig): string {
  const raw =
    config?.baseUrl?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}
