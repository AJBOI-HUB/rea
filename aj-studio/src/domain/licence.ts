import type { Licence } from "./types";

const UNKNOWN: Licence = {
  name: "No open licence stated",
  url: null,
  open: false,
  requiresAttribution: false,
  nonCommercial: false,
  noDerivatives: false,
  shareAlike: false,
};

/** Reads a licence from its Creative Commons URL. Anything else is not open. */
export function parseLicence(url: string | null | undefined): Licence {
  if (!url) return UNKNOWN;
  const match =
    /^https?:\/\/(?:www\.)?creativecommons\.org\/(licenses|publicdomain)\/([a-z+-]+)(?:\/(\d(?:\.\d)?))?/i.exec(
      url.trim(),
    );
  if (!match) return { ...UNKNOWN, url: /^https?:\/\//.test(url) ? url : null };

  const [, family, rawCode = "", version] = match;
  const code = rawCode.toLowerCase();
  const secureUrl = url.trim().replace(/^http:/, "https:");
  const base = { ...UNKNOWN, open: true, url: secureUrl };

  if (family?.toLowerCase() === "publicdomain" || code === "publicdomain") {
    const name = code === "zero" ? "CC0 1.0" : "Public domain";
    return { ...base, name };
  }
  const parts = code.split("-");
  const known = ["by", "nc", "nd", "sa"];
  if (!parts.includes("by") || parts.some((part) => !known.includes(part))) {
    // Retired licences such as "sampling+" carry terms we can't summarise.
    return { ...UNKNOWN, name: `CC ${code} (retired licence)`, url: secureUrl };
  }
  return {
    ...base,
    name: `CC ${code.toUpperCase()}${version ? ` ${version}` : ""}`,
    requiresAttribution: true,
    nonCommercial: parts.includes("nc"),
    noDerivatives: parts.includes("nd"),
    shareAlike: parts.includes("sa"),
  };
}

export function licenceTerms(
  licence: Licence,
  downloadable: boolean,
): string[] {
  if (!licence.open) {
    return [
      "The source doesn't state an open licence, so this can only be streamed.",
    ];
  }
  const terms = downloadable ? ["You can keep a copy and listen offline."] : [];
  terms.push(
    licence.requiresAttribution
      ? "Credit the artist if you share it or use it in your own work."
      : "No credit is required, though artists appreciate it.",
  );
  if (licence.nonCommercial) terms.push("Commercial use isn't allowed.");
  if (licence.noDerivatives) terms.push("Remixes can't be shared.");
  if (licence.shareAlike)
    terms.push("Remixes must be shared under the same licence.");
  return terms;
}

export function attributionFor(
  title: string,
  artist: string,
  licence: Licence,
  sourceUrl: string,
): string {
  const terms = licence.open ? `, ${licence.name}` : "";
  return `"${title}" by ${artist}${terms}. Source: ${sourceUrl}`;
}
