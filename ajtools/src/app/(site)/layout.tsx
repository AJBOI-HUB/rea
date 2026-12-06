import Script from "next/script";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { AdSlot, shouldLoadAdsense } from "@/components/AdSlot";
import { AnalyticsScript } from "@/components/AnalyticsScript";
import { getSiteConfig } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const config = await getSiteConfig();
  const adsenseClient = await shouldLoadAdsense();

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[100] focus:rounded-lg focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>
      <Header siteName={config.siteName} />
      <AdSlot placement="header" className="container-page pt-3" minHeight={96} />
      <main id="main">{children}</main>
      <AdSlot placement="footer" className="container-page pb-3" minHeight={96} />
      <Footer />
      <AnalyticsScript />
      {adsenseClient && (
        <Script
          id="adsense-loader"
          strategy="afterInteractive"
          crossOrigin="anonymous"
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(adsenseClient)}`}
        />
      )}
    </>
  );
}
