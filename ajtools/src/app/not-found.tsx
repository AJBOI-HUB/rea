import Link from "next/link";
import { Home, Search } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { getSiteConfig } from "@/lib/site";
import { getFeaturedTools } from "@/lib/tools";

export const dynamic = "force-dynamic";

export default async function NotFound() {
  const config = await getSiteConfig();
  let popular: Awaited<ReturnType<typeof getFeaturedTools>> = [];
  try {
    popular = await getFeaturedTools(6);
  } catch {
    // data layer unavailable — still render the 404
  }

  return (
    <>
      <Header siteName={config.siteName} />
      <main className="hero-bg relative overflow-hidden text-white">
        <div className="grid-pattern absolute inset-0" aria-hidden="true" />
        <div className="container-page relative flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
          <p className="text-7xl font-extrabold tracking-tight text-blue-300/90 sm:text-8xl">404</p>
          <h1 className="mt-4 text-2xl font-extrabold sm:text-3xl">This page took a wrong turn</h1>
          <p className="mt-3 max-w-md text-slate-300">
            The page you are looking for does not exist or has moved. The tools are all still here — free as ever.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
            >
              <Home className="h-4 w-4" aria-hidden="true" /> Back to homepage
            </Link>
            <Link
              href="/tools"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              <Search className="h-4 w-4" aria-hidden="true" /> Browse all tools
            </Link>
          </div>
          {popular.length > 0 && (
            <div className="mt-10 flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs font-medium tracking-wide text-slate-400 uppercase">Popular tools:</span>
              {popular.map((tool) => (
                <Link
                  key={tool.slug}
                  href={`/tools/${tool.slug}`}
                  className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-blue-600/20 hover:text-white"
                >
                  {tool.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
