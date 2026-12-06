import { getSiteConfig } from "@/lib/site";
import { AdUnit } from "./AdUnit";

interface AdSlotProps {
  placement: "header" | "inContent" | "sidebar" | "footer";
  className?: string;
  minHeight?: number;
  showLabel?: boolean;
}

/**
 * Responsive advertisement container. Renders ONLY when advertising is
 * globally enabled and this specific slot is configured with real network
 * credentials or admin-provided HTML — otherwise nothing is rendered, so
 * empty slots never affect layout or Core Web Vitals.
 */
export async function AdSlot({ placement, className = "", minHeight = 110, showLabel = true }: AdSlotProps) {
  const config = await getSiteConfig();
  if (!config.ads.enabled) return null;
  const slot = config.ads.slots[placement];
  if (!slot?.enabled) return null;

  const hasAdsense = slot.provider === "adsense" && slot.clientId.trim() && slot.slotId.trim();
  const hasCustom = slot.provider === "custom" && slot.html.trim();
  if (!hasAdsense && !hasCustom) return null;

  return (
    <aside className={`w-full ${className}`} aria-label="Advertisement" data-ad-placement={placement}>
      {showLabel && <p className="ad-label">Advertisement</p>}
      <div className="ad-slot" style={{ minHeight }}>
        {hasAdsense ? (
          <AdUnit clientId={slot.clientId.trim()} slotId={slot.slotId.trim()} minHeight={minHeight} />
        ) : (
          <div className="w-full" dangerouslySetInnerHTML={{ __html: slot.html }} />
        )}
      </div>
    </aside>
  );
}

/** True when the AdSense loader script should be injected (requires a fully configured slot). */
export async function shouldLoadAdsense(): Promise<string | null> {
  const config = await getSiteConfig();
  if (!config.ads.enabled) return null;
  for (const slot of Object.values(config.ads.slots)) {
    if (slot.enabled && slot.provider === "adsense" && slot.clientId.trim() && slot.slotId.trim()) {
      return slot.clientId.trim();
    }
  }
  return null;
}
