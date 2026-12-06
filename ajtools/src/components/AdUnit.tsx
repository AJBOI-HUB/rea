"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * Renders a real AdSense <ins> unit and pushes it to the adsbygoogle queue.
 * Only mounted when a genuine publisher ID and slot ID have been configured
 * in the admin dashboard — the site never fakes ads.
 */
export function AdUnit({ clientId, slotId, minHeight }: { clientId: string; slotId: string; minHeight: number }) {
  const pushed = useRef(false);
  useEffect(() => {
    if (pushed.current) return;
    pushed.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // AdSense script not loaded (blocked or offline) — container stays empty.
    }
  }, []);
  return (
    <ins
      className="adsbygoogle"
      style={{ display: "block", width: "100%", minHeight }}
      data-ad-client={clientId}
      data-ad-slot={slotId}
      data-ad-format="auto"
      data-full-width-responsive="true"
    />
  );
}
