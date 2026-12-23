export type CatalogErrorKind =
  | "offline"
  | "timeout"
  | "busy"
  | "auth"
  | "server"
  | "format";

const MESSAGES: Record<CatalogErrorKind, string> = {
  offline: "can't be reached. Check your connection.",
  timeout: "took too long to answer. Try again.",
  busy: "has reached its request limit. Try again later.",
  auth: "rejected the access key. Check it in Settings.",
  server: "is having problems right now.",
  format: "sent an answer AJ Studio couldn't read.",
};

export class CatalogError extends Error {
  constructor(
    readonly source: string,
    readonly kind: CatalogErrorKind,
  ) {
    super(`${source} ${MESSAGES[kind]}`);
    this.name = "CatalogError";
  }
}

/** Some catalogues leave raw control characters or stray escapes in JSON. */
export function parseLooseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const cleaned = text
      // oxlint-disable-next-line no-control-regex -- removing them is the point
      .replace(/[\u0000-\u001f]+/g, " ")
      .replace(/\\(?!["\\/bfnrtu])/g, "\\\\");
    return JSON.parse(cleaned);
  }
}

const RETRYABLE: CatalogErrorKind[] = ["offline", "timeout", "server"];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchJson(
  source: string,
  url: string,
  { timeoutMs = 15_000, attempts = 2 } = {},
): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await requestOnce(source, url, timeoutMs);
    } catch (error) {
      const retry =
        error instanceof CatalogError && RETRYABLE.includes(error.kind);
      if (!retry || attempt >= attempts) throw error;
      await wait(600 * attempt);
    }
  }
}

async function requestOnce(
  source: string,
  url: string,
  timeoutMs: number,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let text: string;
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (response.status === 429) throw new CatalogError(source, "busy");
    if (response.status === 401 || response.status === 403)
      throw new CatalogError(source, "auth");
    if (!response.ok) throw new CatalogError(source, "server");
    text = await response.text();
  } catch (error) {
    if (error instanceof CatalogError) throw error;
    throw new CatalogError(
      source,
      controller.signal.aborted ? "timeout" : "offline",
    );
  } finally {
    clearTimeout(timer);
  }
  try {
    return parseLooseJson(text);
  } catch {
    throw new CatalogError(source, "format");
  }
}

// Readers for untrusted JSON.

export type Json = Record<string, unknown>;

export const asObject = (value: unknown): Json =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Json)
    : {};

export const asArray = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

export function asText(value: unknown): string | null {
  if (typeof value === "number") return String(value);
  if (typeof value !== "string") return null;
  const text = decodeEntities(value).trim();
  return text === "" ? null : text;
}

/** Accepts a single value or a list, as the Internet Archive returns both. */
export function asTexts(value: unknown): string[] {
  const list = Array.isArray(value) ? value : [value];
  return list.map(asText).filter((text) => text !== null);
}

export function asNumber(value: unknown): number | null {
  const number = typeof value === "string" ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) ? number : null;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
};

const decodeEntities = (text: string) =>
  text.replace(/&(?:#(\d+)|(amp|quot|apos|lt|gt));/g, (whole, code, name) =>
    code ? String.fromCodePoint(Number(code)) : (ENTITIES[name] ?? whole),
  );

export const secure = (url: string | null) =>
  url?.replace(/^http:\/\//, "https://") ?? null;

/** "4:08", "1:02:03" or "248.21" to milliseconds. */
export function durationMs(value: unknown): number | null {
  const text = asText(value);
  if (!text) return null;
  const parts = text.split(":").map(Number);
  if (parts.some((part) => !Number.isFinite(part))) return null;
  const seconds = parts.reduce((total, part) => total * 60 + part, 0);
  return seconds > 0 ? Math.round(seconds * 1000) : null;
}
