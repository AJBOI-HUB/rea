import { useCallback, useEffect, useRef, useState } from "react";

import { describe } from "../catalog/catalog";

type Loaded<T> = {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
};

/** Loads on mount and when the key changes. Late answers are ignored. */
export function useLoad<T>(key: string, load: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<Omit<Loaded<T>, "reload">>({
    data: null,
    error: null,
    loading: true,
  });
  const latest = useRef(0);
  const loader = useRef(load);
  loader.current = load;

  const reload = useCallback(() => {
    const request = ++latest.current;
    setState((previous) => ({ ...previous, error: null, loading: true }));
    loader.current().then(
      (data) => {
        if (request === latest.current)
          setState({ data, error: null, loading: false });
      },
      (error: unknown) => {
        if (request === latest.current)
          setState((previous) => ({
            data: previous.data,
            error: describe(error),
            loading: false,
          }));
      },
    );
  }, []);

  useEffect(() => {
    setState({ data: null, error: null, loading: true });
    reload();
    return () => {
      latest.current++;
    };
  }, [key, reload]);

  return { ...state, reload };
}
