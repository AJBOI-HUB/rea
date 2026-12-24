import {http} from '../http';

/**
 * YouTube's public autocomplete endpoint. It requires no API key and returns
 * the same suggestions shown on youtube.com. Failures degrade silently to the
 * user's own search history.
 */
const SUGGEST_URL = 'https://suggestqueries.google.com/complete/search';

export function parseSuggestions(payload: unknown): string[] {
  if (!Array.isArray(payload) || payload.length < 2) return [];
  const list = payload[1];
  if (!Array.isArray(list)) return [];
  return list
    .filter((item): item is string => typeof item === 'string')
    .map(item => item.trim())
    .filter(Boolean)
    .slice(0, 8);
}

const cache = new Map<string, {expires: number; suggestions: string[]}>();

export async function fetchSuggestions(query: string, signal?: AbortSignal): Promise<string[]> {
  const cleaned = query.trim();
  if (cleaned.length < 2) return [];
  const key = cleaned.toLowerCase();
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return cached.suggestions;

  try {
    const response = await http.get<unknown>(SUGGEST_URL, {
      signal,
      timeout: 6000,
      params: {client: 'youtube', ds: 'yt', q: cleaned, hl: 'en'},
    });
    const suggestions = parseSuggestions(response.data);
    cache.set(key, {expires: Date.now() + 5 * 60_000, suggestions});
    return suggestions;
  } catch {
    return [];
  }
}
