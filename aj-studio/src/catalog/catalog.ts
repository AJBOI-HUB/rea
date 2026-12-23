import type { Repository } from "../db/repository";
import { GENRES, type Genre } from "../domain/genres";
import type { Access, Release, ReleaseDetail, Track } from "../domain/types";
import * as archive from "./archive";
import * as ccmixter from "./ccmixter";
import { CatalogError } from "./http";
import * as jamendo from "./jamendo";
import * as openverse from "./openverse";

export type Availability = "download" | "preview" | "all";

export type Page = {
  tracks: Track[];
  releases: Release[];
  /** Plain-language problems, one per source that didn't answer. */
  notices: string[];
  hasMore: boolean;
  loading: boolean;
};

export type Collection = {
  id: string;
  title: string;
  subtitle: string;
  load: (
    catalog: Catalog,
    page: number,
    onUpdate: (page: Page) => void,
  ) => Promise<Page>;
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const PAGE_SIZE = 20;
/** Albums opened during a search so their songs can be listed. */
const EXPANDED_RELEASES = 5;

const matches = (access: Access, wanted: Availability) =>
  access !== "none" && (wanted === "all" || access === wanted);

type Part = { tracks?: Track[]; releases?: Release[]; full?: boolean };

export class Catalog {
  constructor(
    private readonly repository: Repository,
    private readonly jamendoKey: () => string | null,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * Serves a fresh copy when there is one. If the network fails, an older copy
   * is better than an empty screen.
   */
  private async cached<T>(
    key: string,
    ttl: number,
    load: () => Promise<T>,
  ): Promise<T> {
    const hit = this.repository.readCache(key);
    if (hit && this.now() - hit.at < ttl) return hit.value as T;
    try {
      const value = await load();
      this.repository.writeCache(key, value, this.now());
      return value;
    } catch (error) {
      if (hit) return hit.value as T;
      throw error;
    }
  }

  /** Runs sources side by side and reports each one as it answers. */
  private async gather(
    parts: Promise<Part>[],
    onUpdate?: (page: Page) => void,
  ): Promise<Page> {
    const page: Page = {
      tracks: [],
      releases: [],
      notices: [],
      hasMore: false,
      loading: true,
    };
    const seen = new Set<string>();
    const unseen = <T extends { id: string }>(items: T[] = []) =>
      items.filter((item) => !seen.has(item.id) && seen.add(item.id));
    await Promise.all(
      parts.map(async (part) => {
        try {
          const { tracks, releases, full } = await part;
          page.tracks = [...page.tracks, ...unseen(tracks)];
          page.releases = [...page.releases, ...unseen(releases)];
          page.hasMore ||= full === true;
        } catch (error) {
          page.notices = [...page.notices, describe(error)];
        }
        onUpdate?.({ ...page });
      }),
    );
    page.loading = false;
    onUpdate?.({ ...page });
    return page;
  }

  search(
    text: string,
    {
      availability,
      genre,
      page = 1,
    }: { availability: Availability; genre?: Genre | null; page?: number },
    onUpdate?: (page: Page) => void,
  ): Promise<Page> {
    const query = text.trim();
    const key = this.jamendoKey();
    const parts: Promise<Part>[] = [];

    if (availability !== "preview") {
      const releases = this.cached(
        `ia:s:${query}:${genre?.id ?? ""}:${page}`,
        6 * HOUR,
        () => {
          const clauses = [
            archive.textClause(query),
            genre ? archive.subjectClause(genre.archive) : null,
          ].filter((clause) => clause !== null);
          return archive.searchReleases({
            clause: clauses.join(" AND ") || null,
            page,
          });
        },
      );
      parts.push(
        releases.then((found) => ({
          releases: found.filter((r) => matches(r.access, availability)),
          full: found.length === PAGE_SIZE,
        })),
        releases.then(
          (found) => this.songsFrom(found, query, availability),
          // The line above already reports this failure.
          () => ({}),
        ),
        this.cached(`cc:s:${query}:${genre?.id ?? ""}:${page}`, 6 * HOUR, () =>
          ccmixter.fetchTracks({
            ...(query ? { search: query } : {}),
            ...(genre ? { tags: genre.ccmixter } : {}),
            page,
          }),
        ).then((tracks) => ({
          tracks: rank(
            // ccMixter ignores tags when it is given search text.
            tracks.filter(
              (track) =>
                matches(track.access, availability) &&
                (!genre || track.genre === genre.name),
            ),
            query,
          ),
          full: tracks.length === PAGE_SIZE,
        })),
      );
    }

    if (availability !== "download" && page === 1) {
      parts.push(
        this.cached(`ia:p:${query}:${genre?.id ?? ""}`, DAY, () =>
          archive.streamOnlyReleases({
            clause: archive.textClause(
              [query, genre?.name].filter(Boolean).join(" "),
            ),
            rows: 10,
          }),
        ).then((releases) => ({ releases })),
      );
    }

    if (key) {
      parts.push(
        this.cached(`ja:s:${query}:${genre?.id ?? ""}:${page}`, 6 * HOUR, () =>
          jamendo.fetchTracks(key, {
            ...(query ? { search: query } : {}),
            ...(genre ? { tag: genre.jamendo } : {}),
            page,
          }),
        ).then((tracks) => ({
          tracks: rank(
            tracks.filter((track) => matches(track.access, availability)),
            query,
          ),
          full: tracks.length === PAGE_SIZE,
        })),
      );
    } else if (availability !== "download") {
      const terms = [query, genre?.name].filter(Boolean).join(" ");
      if (terms) {
        parts.push(
          this.cached(`ov:s:${terms}:${page}`, 7 * DAY, () =>
            openverse.searchTracks(terms, page),
          ).then((tracks) => ({
            tracks: rank(tracks, query),
            full: tracks.length === PAGE_SIZE,
          })),
        );
      }
    }
    return this.gather(parts, onUpdate);
  }

  /** The Archive searches albums, so open the best ones to find their songs. */
  private async songsFrom(
    releases: Release[],
    query: string,
    availability: Availability,
  ): Promise<Part> {
    const opened = await Promise.allSettled(
      releases
        .filter((release) => matches(release.access, availability))
        .slice(0, EXPANDED_RELEASES)
        .map((release) => this.release(release.ref)),
    );
    const albums = opened
      .filter((result) => result.status === "fulfilled")
      .map((result) => result.value.tracks);
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const named = (track: Track) =>
      terms.every((term) => track.title.toLowerCase().includes(term));
    return {
      tracks: rank(
        // Songs whose own title matches, then a short taste of each album.
        [
          ...albums.flat().filter((track) => terms.length > 0 && named(track)),
          ...albums.flatMap((tracks) => tracks.slice(0, 4)),
        ],
        query,
      ),
    };
  }

  async suggest(text: string): Promise<string[]> {
    const typed = text.trim().toLowerCase();
    if (typed.length < 2) return [];
    const local = this.repository
      .searchSaved(typed, 10)
      .flatMap((track) => [track.artist, track.title])
      .filter((name) => name.toLowerCase().includes(typed));
    const genres = GENRES.map((genre) => genre.name).filter((name) =>
      name.toLowerCase().startsWith(typed),
    );
    const remote = await this.cached(`ia:suggest:${typed}`, DAY, () =>
      archive.suggest(typed),
    ).catch(() => [] as string[]);
    const unique = new Map(
      [...genres, ...local, ...remote].map((name) => [
        name.toLowerCase(),
        name,
      ]),
    );
    return [...unique.values()].slice(0, 8);
  }

  release(ref: string): Promise<ReleaseDetail> {
    return this.cached(`ia:r:${ref}`, 7 * DAY, () => archive.fetchRelease(ref));
  }

  jamendoAlbum(albumId: string): Promise<Track[]> {
    const key = this.jamendoKey();
    if (!key) return Promise.reject(new CatalogError("Jamendo", "auth"));
    return this.cached(`ja:al:${albumId}`, 7 * DAY, () =>
      jamendo.fetchTracks(key, { albumId, limit: 100 }),
    );
  }

  newReleases(): Promise<Release[]> {
    return this.cached("ia:new", 3 * HOUR, () =>
      archive.newestReleases({ rows: 15 }),
    );
  }

  newTracks(): Promise<Track[]> {
    return this.cached("cc:new", 3 * HOUR, () =>
      ccmixter.fetchTracks({ newest: true, limit: 15 }),
    ).then((tracks) => tracks.filter((track) => track.access !== "none"));
  }

  /** The source's own all-time download counts decide this order. */
  packs(): Promise<Release[]> {
    return this.cached("ia:packs", DAY, () =>
      archive.popularReleases({ rows: 15 }),
    );
  }

  genre(
    genre: Genre,
    page: number,
    onUpdate?: (page: Page) => void,
  ): Promise<Page> {
    const key = this.jamendoKey();
    const parts: Promise<Part>[] = [
      this.cached(`ia:g:${genre.id}:${page}`, DAY, () =>
        archive.genreReleases(genre, { page }),
      ).then((releases) => ({
        releases,
        full: releases.length === PAGE_SIZE,
      })),
      this.cached(`cc:g:${genre.id}:${page}`, DAY, () =>
        ccmixter.fetchTracks({ tags: genre.ccmixter, page }),
      ).then((tracks) => ({
        tracks: tracks.filter((track) => track.access !== "none"),
        full: tracks.length === PAGE_SIZE,
      })),
    ];
    if (key) {
      parts.push(
        this.cached(`ja:g:${genre.id}:${page}`, DAY, () =>
          jamendo.fetchTracks(key, { tag: genre.jamendo, page }),
        ).then((tracks) => ({
          tracks: tracks.filter((track) => track.access !== "none"),
          full: tracks.length === PAGE_SIZE,
        })),
      );
    }
    return this.gather(parts, onUpdate);
  }

  related(genre: Genre): Promise<Release[]> {
    const { related } = genre;
    if (!related) return Promise.resolve([]);
    return this.cached(`ia:rel:${genre.id}`, DAY, () =>
      archive.relatedReleases(related.archive, { rows: 12 }),
    );
  }

  artist(
    source: Track["source"],
    ref: string,
    onUpdate?: (page: Page) => void,
  ): Promise<Page> {
    const key = this.jamendoKey();
    let part: Promise<Part>;
    if (source === "archive") {
      part = this.cached(`ia:a:${ref}`, DAY, () =>
        archive.artistReleases(ref, { rows: 40 }),
      ).then((releases) => ({ releases }));
    } else if (source === "ccmixter") {
      part = this.cached(`cc:a:${ref}`, DAY, () =>
        ccmixter.fetchTracks({ user: ref, limit: 50 }),
      ).then((tracks) => ({ tracks }));
    } else if (source === "jamendo" && key) {
      part = this.cached(`ja:a:${ref}`, DAY, () =>
        jamendo.fetchTracks(key, { artist: ref, limit: 50 }),
      ).then((tracks) => ({ tracks }));
    } else {
      part = Promise.resolve({});
    }
    return this.gather([part], onUpdate);
  }

  collectionTracks(
    id: string,
    query: ccmixter.CcmixterQuery,
    onUpdate: (page: Page) => void,
  ): Promise<Page> {
    const part = this.cached(`col:${id}:${query.page}`, DAY, () =>
      ccmixter.fetchTracks(query),
    ).then((tracks) => ({
      tracks: tracks.filter((track) => track.access !== "none"),
      full: tracks.length === PAGE_SIZE,
    }));
    return this.gather([part], onUpdate);
  }

  collectionReleases(
    id: string,
    page: number,
    load: () => Promise<Release[]>,
    onUpdate: (page: Page) => void,
  ): Promise<Page> {
    const part = this.cached(`col:${id}:${page}`, DAY, load).then(
      (releases) => ({ releases, full: releases.length === PAGE_SIZE }),
    );
    return this.gather([part], onUpdate);
  }
}

/** Each collection is a query anyone can repeat on the source's own site. */
export const COLLECTIONS: Collection[] = [
  {
    id: "editors",
    title: "Editors' picks",
    subtitle: "Chosen by the ccMixter editors",
    load: (catalog, page, onUpdate) =>
      catalog.collectionTracks(
        "editors",
        { tags: ["editorial_pick"], newest: true, page },
        onUpdate,
      ),
  },
  {
    id: "public-domain",
    title: "Free of all limits",
    subtitle: "CC0 and public domain releases",
    load: (catalog, page, onUpdate) =>
      catalog.collectionReleases(
        "public-domain",
        page,
        () => archive.publicDomainReleases({ page }),
        onUpdate,
      ),
  },
  {
    id: "fma",
    title: "From the Free Music Archive",
    subtitle: "Preserved at the Internet Archive",
    load: (catalog, page, onUpdate) =>
      catalog.collectionReleases(
        "fma",
        page,
        () => archive.freeMusicArchiveReleases({ page }),
        onUpdate,
      ),
  },
  {
    id: "film",
    title: "Made for film",
    subtitle: "Tagged for film and video on ccMixter",
    load: (catalog, page, onUpdate) =>
      catalog.collectionTracks(
        "film",
        { tags: ["music_for_film"], page },
        onUpdate,
      ),
  },
];

/** Stable: exact and leading title matches first, then the source's order. */
function rank(tracks: Track[], query: string): Track[] {
  const wanted = query.trim().toLowerCase();
  if (!wanted) return tracks;
  const score = (track: Track) => {
    const title = track.title.toLowerCase();
    const artist = track.artist.toLowerCase();
    if (title === wanted) return 0;
    if (title.startsWith(wanted)) return 1;
    if (artist === wanted) return 2;
    if (title.includes(wanted) || artist.includes(wanted)) return 3;
    return 4;
  };
  return tracks
    .map((track) => ({ track, score: score(track) }))
    .sort((a, b) => a.score - b.score)
    .map(({ track }) => track);
}

export function describe(error: unknown): string {
  return error instanceof CatalogError
    ? error.message
    : "Something went wrong while loading music. Try again.";
}
