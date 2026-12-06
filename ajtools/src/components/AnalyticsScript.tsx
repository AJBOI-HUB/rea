import Script from "next/script";
import { getSiteConfig } from "@/lib/site";

/**
 * Injects the configured analytics provider ONLY when enabled in the admin
 * dashboard with real credentials. Nothing fake is ever loaded.
 */
export async function AnalyticsScript() {
  const { analytics } = await getSiteConfig();
  if (!analytics.enabled) return null;

  if (analytics.provider === "ga4" && analytics.id.trim()) {
    const id = analytics.id.trim();
    return (
      <>
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`} strategy="afterInteractive" />
        <Script id="ga4-init" strategy="afterInteractive">
          {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${id.replace(/['"\\\\]/g, "")}');`}
        </Script>
      </>
    );
  }

  if (analytics.provider === "plausible" && analytics.id.trim()) {
    const domain = analytics.id.trim().replace(/['"\\\\]/g, "");
    return (
      <Script
        src="https://plausible.io/js/script.js"
        data-domain={domain}
        strategy="afterInteractive"
      />
    );
  }

  if (analytics.provider === "custom" && analytics.customScript.trim()) {
    return (
      <Script id="custom-analytics" strategy="afterInteractive">
        {analytics.customScript}
      </Script>
    );
  }

  return null;
}
