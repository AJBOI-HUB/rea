import { useEffect, useState } from "react";

import { usePlayer } from "../app/stores";

/** The playback position, counted on from the player's last report. */
export function usePosition(): { positionMs: number; durationMs: number } {
  const isPlaying = usePlayer((state) => state.isPlaying);
  const positionMs = usePlayer((state) => state.positionMs);
  const measuredAt = usePlayer((state) => state.measuredAt);
  const durationMs = usePlayer((state) => state.durationMs);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => tick((count) => count + 1), 500);
    return () => clearInterval(timer);
  }, [isPlaying]);
  const position = isPlaying
    ? positionMs + (Date.now() - measuredAt)
    : positionMs;
  return {
    positionMs: durationMs ? Math.min(position, durationMs) : position,
    durationMs,
  };
}
