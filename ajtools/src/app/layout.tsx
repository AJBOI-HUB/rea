import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getBaseUrl, getSiteConfig } from "@/lib/site";

export const viewport: Viewport = {
  themeColor: "#081428",
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata(): Promise<Metadata> {
  const config = await getSiteConfig();
  const base = getBaseUrl(config);
  return {
    metadataBase: new URL(base),
    title: {
      default: config.seo.pages.home.title,
      template: config.seo.titleTemplate,
    },
    description: config.description,
    applicationName: config.siteName,
  };
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
