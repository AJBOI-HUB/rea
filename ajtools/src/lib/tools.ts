import { readJson, writeJson } from "./store";
import { CATEGORY_MAP, CATEGORIES, TOOLS, TOOL_MAP, type Category, type CategorySlug, type Tool } from "./registry";

/**
 * Admin-manageable tool data. The code registry defines the built-in tools;
 * data/tool-overrides.json stores admin decisions (enabled, featured, SEO
 * overrides, view counts, deletions) and admin-created external link tools.
 */

export interface ToolOverride {
  enabled?: boolean;
  featured?: boolean;
  featuredOrder?: number;
  category?: string;
  seoTitle?: string;
  seoDescription?: string;
  views?: number;
  deleted?: boolean;
  custom?: {
    name: string;
    category: string;
    shortDescription: string;
    externalUrl: string;
    icon?: string;
    keywords?: string[];
    seoTitle?: string;
    seoDescription?: string;
    createdAt: string;
  };
}

type OverridesFile = Record<string, ToolOverride>;

const OVERRIDES_FILE = "tool-overrides.json";

export async function getOverrides(): Promise<OverridesFile> {
  return readJson<OverridesFile>(OVERRIDES_FILE, {});
}

export async function saveOverride(slug: string, patch: ToolOverride): Promise<ToolOverride> {
  const all = await getOverrides();
  const merged: ToolOverride = { ...(all[slug] ?? {}), ...patch };
  // Drop undefined keys so patches can clear optional fields
  for (const key of Object.keys(patch) as (keyof ToolOverride)[]) {
    if (patch[key] === undefined) delete merged[key];
  }
  all[slug] = merged;
  await writeJson(OVERRIDES_FILE, all);
  return merged;
}

export async function removeOverride(slug: string): Promise<void> {
  const all = await getOverrides();
  delete all[slug];
  await writeJson(OVERRIDES_FILE, all);
}

export interface MergedTool extends Tool {
  enabled: boolean;
  views: number;
  featured: boolean;
  seoTitle?: string;
  seoDescription?: string;
  deleted: boolean;
  isCustom: boolean;
}

function mergeTool(tool: Tool, override: ToolOverride | undefined): MergedTool {
  return {
    ...tool,
    category: (override?.category as CategorySlug) ?? tool.category,
    seoTitle: override?.seoTitle || undefined,
    seoDescription: override?.seoDescription || undefined,
    enabled: override?.enabled ?? true,
    views: override?.views ?? 0,
    featured: override?.featured ?? false,
    deleted: override?.deleted ?? false,
    isCustom: false,
  };
}

function mergeCustom(slug: string, override: ToolOverride): MergedTool | null {
  const custom = override.custom;
  if (!custom) return null;
  return {
    slug,
    name: custom.name,
    component: null,
    category: (custom.category as CategorySlug) ?? "business",
    icon: custom.icon || "Link",
    shortDescription: custom.shortDescription,
    description: [],
    howTo: [],
    faqs: [],
    related: [],
    keywords: custom.keywords ?? [],
    addedAt: custom.createdAt.slice(0, 10),
    popular: false,
    externalUrl: custom.externalUrl,
    enabled: override.enabled ?? true,
    views: override.views ?? 0,
    featured: override.featured ?? false,
    seoTitle: override.seoTitle || undefined,
    seoDescription: override.seoDescription || undefined,
    deleted: override.deleted ?? false,
    isCustom: true,
  };
}

/** All tools as the admin sees them (including disabled and soft-deleted). */
export async function getAdminTools(): Promise<MergedTool[]> {
  const overrides = await getOverrides();
  const builtIn = TOOLS.map((tool) => mergeTool(tool, overrides[tool.slug])).filter(
    (t) => !overrides[t.slug]?.deleted,
  );
  const custom = Object.entries(overrides)
    .filter(([, o]) => o.custom && !o.deleted)
    .map(([slug, o]) => mergeCustom(slug, o))
    .filter((t): t is MergedTool => t !== null);
  return [...builtIn, ...custom].sort((a, b) => a.name.localeCompare(b.name));
}

/** Public list of enabled tools. */
export async function getTools(): Promise<MergedTool[]> {
  return (await getAdminTools()).filter((t) => t.enabled);
}

export async function getToolBySlug(slug: string): Promise<MergedTool | null> {
  const all = await getTools();
  return all.find((t) => t.slug === slug) ?? null;
}

export interface AdminCategory extends Category {
  isCustom: boolean;
  toolCount: number;
}

interface CategoriesFile {
  overrides: Record<string, { name?: string; description?: string; icon?: string }>;
  custom: { slug: string; name: string; description: string; icon: string; createdAt: string }[];
}

const CATEGORIES_FILE = "categories.json";

async function readCategoriesFile(): Promise<CategoriesFile> {
  return readJson<CategoriesFile>(CATEGORIES_FILE, { overrides: {}, custom: [] });
}

export async function getAdminCategories(): Promise<AdminCategory[]> {
  const tools = await getTools();
  const file = await readCategoriesFile();
  const result: AdminCategory[] = [];
  for (const base of CATEGORIES) {
    const o = file.overrides[base.slug] ?? {};
    result.push({
      ...base,
      name: o.name || base.name,
      description: o.description || base.description,
      icon: o.icon || base.icon,
      isCustom: false,
      toolCount: tools.filter((t) => t.category === base.slug).length,
    });
  }
  for (const custom of file.custom) {
    result.push({
      slug: custom.slug as CategorySlug,
      name: custom.name,
      description: custom.description,
      icon: custom.icon || "Folder",
      isCustom: true,
      toolCount: tools.filter((t) => t.category === custom.slug).length,
    });
  }
  return result;
}

export function countToolsByCategory(tools: MergedTool[], categorySlug: string): number {
  return tools.filter((t) => t.category === categorySlug).length;
}

export async function getPublicCategories(): Promise<AdminCategory[]> {
  const all = await getAdminCategories();
  return all.filter((c) => c.toolCount > 0 || !c.isCustom);
}

export async function saveCategoryOverride(slug: string, patch: { name?: string; description?: string; icon?: string }): Promise<void> {
  const file = await readCategoriesFile();
  file.overrides[slug] = { ...(file.overrides[slug] ?? {}), ...patch };
  await writeJson(CATEGORIES_FILE, file);
}

export async function addCustomCategory(name: string, description: string, icon: string): Promise<CategorySlug | null> {
  const file = await readCategoriesFile();
  const baseSlug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || `cat-${Date.now().toString(36)}`;
  let slug = baseSlug as CategorySlug;
  let i = 2;
  const taken = new Set([
    ...CATEGORIES.map((c) => c.slug),
    ...file.custom.map((c) => c.slug),
  ]);
  while (taken.has(slug)) {
    slug = `${baseSlug}-${i}` as CategorySlug;
    i += 1;
  }
  file.custom.push({ slug, name, description, icon, createdAt: new Date().toISOString() });
  await writeJson(CATEGORIES_FILE, file);
  return slug;
}

export async function updateCustomCategory(
  slug: string,
  patch: { name?: string; description?: string; icon?: string },
): Promise<boolean> {
  const file = await readCategoriesFile();
  const entry = file.custom.find((c) => c.slug === slug);
  if (!entry) return false;
  Object.assign(entry, patch);
  await writeJson(CATEGORIES_FILE, file);
  return true;
}

export async function deleteCategory(slug: string): Promise<{ ok: boolean; error?: string }> {
  const tools = await getTools();
  if (tools.some((t) => t.category === slug)) {
    return { ok: false, error: "Cannot delete a category that still has tools assigned to it." };
  }
  const file = await readCategoriesFile();
  file.custom = file.custom.filter((c) => c.slug !== slug);
  delete file.overrides[slug];
  await writeJson(CATEGORIES_FILE, file);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Homepage sections & popularity
// ---------------------------------------------------------------------------

export async function getFeaturedTools(limit = 8): Promise<MergedTool[]> {
  const tools = await getTools();
  const overrides = await getOverrides();
  const featured = tools
    .filter((t) => overrides[t.slug]?.featured)
    .sort((a, b) => (overrides[a.slug]?.featuredOrder ?? 999) - (overrides[b.slug]?.featuredOrder ?? 999));
  if (featured.length >= 4) return featured.slice(0, limit);
  const fallback = tools.filter((t) => t.popular && !featured.some((f) => f.slug === t.slug));
  return [...featured, ...fallback].slice(0, limit);
}

export async function getRecentTools(limit = 4): Promise<MergedTool[]> {
  const tools = await getTools();
  const overrides = await getOverrides();
  const recentFlagged = tools.filter((t) => t.recent && !overrides[t.slug]?.featured);
  return [...recentFlagged]
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
    .slice(0, limit);
}

export async function getPopularByViews(limit = 6): Promise<MergedTool[]> {
  const tools = await getTools();
  return [...tools].sort((a, b) => b.views - a.views).filter((t) => t.views > 0).slice(0, limit);
}

export async function incrementToolViews(slug: string): Promise<void> {
  const overrides = await getOverrides();
  const current = overrides[slug];
  if (!current && !TOOL_MAP.has(slug)) return; // ignore unknown slugs
  await saveOverride(slug, { views: (current?.views ?? 0) + 1 });
}

export function relatedTools(tool: MergedTool, all: MergedTool[], limit = 3): MergedTool[] {
  const related = tool.related
    .map((slug) => all.find((t) => t.slug === slug))
    .filter((t): t is MergedTool => Boolean(t) && t!.enabled);
  const sameCategory = all.filter(
    (t) => t.slug !== tool.slug && t.category === tool.category && !related.some((r) => r.slug === t.slug),
  );
  return [...related, ...sameCategory].slice(0, limit);
}

export function searchTools(tools: MergedTool[], query: string): MergedTool[] {
  const q = query.trim().toLowerCase();
  if (!q) return tools;
  const terms = q.split(/\s+/);
  return tools
    .map((tool) => {
      const haystack = `${tool.name} ${tool.shortDescription} ${tool.keywords.join(" ")} ${tool.slug}`.toLowerCase();
      let score = 0;
      for (const term of terms) {
        if (tool.name.toLowerCase().includes(term)) score += 3;
        else if (tool.keywords.some((k) => k.toLowerCase().includes(term))) score += 2;
        else if (haystack.includes(term)) score += 1;
        else return { tool, score: -1 };
      }
      return { tool, score };
    })
    .filter((r) => r.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.tool);
}

export function categoryLabel(slug: string): string {
  return CATEGORY_MAP.get(slug as CategorySlug)?.name ?? slug;
}
