"use client";

import { useEffect } from "react";

/**
 * Fire-and-forget popularity beacon: counts one view per tool per browser
 * session. Feeds the admin dashboard's view counts.
 */
export default function ToolViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    const key = `aj-view-${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // storage unavailable — still send once per mount
    }
    fetch("/api/tools/view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug }),
      keepalive: true,
    }).catch(() => {});
  }, [slug]);
  return null;
}
