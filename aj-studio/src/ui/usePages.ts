import { useEffect, useState } from "react";

import type { Page } from "../catalog/catalog";

export const EMPTY_PAGE: Page = {
  tracks: [],
  releases: [],
  notices: [],
  hasMore: false,
  loading: true,
};

const join = <T extends { id: string }>(first: T[], second: T[]) => [
  ...new Map([...first, ...second].map((item) => [item.id, item])).values(),
];

/**
 * Collects pages of results as sources answer. Give the component a React `key`
 * that changes with the query, so a new query starts from an empty list.
 */
export function usePages(
  load: (page: number, onUpdate: (page: Page) => void) => Promise<unknown>,
) {
  const [earlier, setEarlier] = useState<Page>(EMPTY_PAGE);
  const [latest, setLatest] = useState<Page>(EMPTY_PAGE);
  const [number, setNumber] = useState(1);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setLatest(EMPTY_PAGE);
    void load(number, (page) => {
      if (current) setLatest(page);
    });
    return () => {
      current = false;
    };
    // `load` is a new function on every render but never means a new query.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [number, attempt]);

  const page: Page = {
    ...latest,
    tracks: join(earlier.tracks, latest.tracks),
    releases: join(earlier.releases, latest.releases),
  };
  return {
    page,
    more: () => {
      if (latest.loading || !latest.hasMore) return;
      setEarlier(page);
      setNumber(number + 1);
    },
    retry: () => setAttempt(attempt + 1),
  };
}
