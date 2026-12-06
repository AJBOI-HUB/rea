import { describe, it, expect } from "vitest";
import { TOOLS, CATEGORIES, CATEGORY_MAP, TOOL_MAP } from "@/lib/registry";

describe("tool registry integrity", () => {
  it("has exactly 20 tools", () => {
    expect(TOOLS).toHaveLength(20);
  });

  it("has unique slugs", () => {
    const slugs = TOOLS.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("has valid slugs (lowercase, hyphen-separated)", () => {
    for (const tool of TOOLS) {
      expect(tool.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    }
  });

  it("assigns every tool to a known category", () => {
    for (const tool of TOOLS) {
      expect(CATEGORY_MAP.has(tool.category), `${tool.slug} has unknown category ${tool.category}`).toBe(true);
    }
  });

  it("every tool has a component key", () => {
    for (const tool of TOOLS) {
      expect(tool.component, `${tool.slug} missing component`).toBeTruthy();
    }
  });

  it("resolves all related-tool references", () => {
    for (const tool of TOOLS) {
      for (const slug of tool.related) {
        expect(TOOL_MAP.has(slug), `${tool.slug} references unknown tool ${slug}`).toBe(true);
      }
    }
  });

  it("gives every tool substantial original content (no thin pages)", () => {
    for (const tool of TOOLS) {
      expect(tool.shortDescription.length, `${tool.slug} short description too short`).toBeGreaterThanOrEqual(60);
      expect(tool.description.length, `${tool.slug} needs paragraphs`).toBeGreaterThanOrEqual(2);
      const descriptionWords = tool.description.join(" ").split(/\s+/).length;
      expect(descriptionWords, `${tool.slug} description too thin`).toBeGreaterThanOrEqual(100);
      expect(tool.howTo.length, `${tool.slug} needs instructions`).toBeGreaterThanOrEqual(3);
      expect(tool.faqs.length, `${tool.slug} needs FAQs`).toBeGreaterThanOrEqual(3);
      expect(tool.keywords.length, `${tool.slug} needs keywords`).toBeGreaterThanOrEqual(3);
    }
  });

  it("has unique FAQ questions across a tool", () => {
    for (const tool of TOOLS) {
      const questions = tool.faqs.map((f) => f.q);
      expect(new Set(questions).size).toBe(questions.length);
    }
  });
});

describe("categories", () => {
  it("has the five specified collections", () => {
    expect(CATEGORIES.map((c) => c.slug).sort()).toEqual(
      ["business", "career", "document", "financial", "whatsapp"].sort(),
    );
  });

  it("assigns every category a name, icon and description", () => {
    for (const category of CATEGORIES) {
      expect(category.name.length).toBeGreaterThan(3);
      expect(category.icon).toBeTruthy();
      expect(category.description.length).toBeGreaterThan(30);
    }
  });

  it("keeps category slugs unique", () => {
    expect(new Set(CATEGORIES.map((c) => c.slug)).size).toBe(CATEGORIES.length);
  });
});
