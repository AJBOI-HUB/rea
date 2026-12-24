import type {GenreId, MusicTrack} from '../../types/music';

export const GENRE_TERMS: Record<GenreId, string[]> = {
  afrobeats: ['afrobeats', 'afropop', 'afro fusion', 'afrobeat'],
  amapiano: ['amapiano', 'log drum', 'private school piano'],
  gospel: ['gospel', 'christian', 'worship', 'praise'],
  hiphop: ['hip hop', 'hip-hop', 'rap', 'trap'],
  rnb: ['r&b', 'rnb', 'rhythm and blues', 'soul'],
  pop: ['pop', 'synthpop', 'dance pop'],
  instrumental: ['instrumental', 'ambient', 'score', 'lofi'],
  electronic: ['electronic', 'house', 'techno', 'edm', 'synth'],
};

export function genreTerms(genre?: GenreId | 'all'): string[] {
  if (!genre || genre === 'all') return [];
  return GENRE_TERMS[genre] ?? [];
}

/** Appends the primary genre term to the user query for catalogue search. */
export function buildGenreQuery(text: string, genre?: GenreId | 'all'): string {
  const terms = genreTerms(genre);
  if (terms.length === 0) return text.trim();
  const cleaned = text.trim();
  return cleaned ? `${cleaned} ${terms[0]}` : terms[0];
}

/**
 * Post-filter for providers that expose genre/tag metadata. A track matches when
 * any of its genre, tags, title or album strings contains a genre term.
 */
export function matchesGenre(track: MusicTrack, genre?: GenreId | 'all'): boolean {
  const terms = genreTerms(genre);
  if (terms.length === 0) return true;
  const haystack = [track.genre, ...(track.tags ?? []), track.title, track.album, track.artist]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return terms.some(term => haystack.includes(term));
}

export function genreLabel(genre?: GenreId | 'all'): string {
  if (!genre || genre === 'all') return 'All genres';
  return genre;
}
