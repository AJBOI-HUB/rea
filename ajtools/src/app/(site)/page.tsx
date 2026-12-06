import Link from "next/link";
import { ArrowRight, Banknote, Flag, ShieldCheck, Zap } from "lucide-react";
import HeroSearch from "@/components/HeroSearch";
import ToolCard from "@/components/ToolCard";
import FaqAccordion from "@/components/FaqAccordion";
import { JsonLd, jsonLdFaq, jsonLdOrganization, jsonLdWebsite } from "@/lib/seo";
import { getSiteConfig } from "@/lib/site";
import { getAdminCategories, getFeaturedTools, getRecentTools, getTools } from "@/lib/tools";
import { IconByName } from "@/components/icons";

export const dynamic = "force-dynamic";

const HOME_FAQS = [
  {
    q: "Is AJTOOLS Nigeria really free?",
    a: "Yes — every tool on the platform is completely free to use, with no registration, no trial periods and no hidden charges. The platform is supported by advertising, which keeps the tools free for everyone.",
  },
  {
    q: "Do I need to create an account?",
    a: "No. Every tool works immediately without sign-up. You never need to give us your name, email or phone number to use a calculator, build a CV or merge a PDF.",
  },
  {
    q: "Are my files and data uploaded to your servers?",
    a: "No. Document tools (PDF merge, image compression, CV builder, receipts) process everything inside your own browser. Your files never leave your device.",
  },
  {
    q: "Do the calculators work in Naira?",
    a: "Yes — the Naira is the default currency across financial and business calculators, formatted the Nigerian way. You can switch to other currencies whenever you need to.",
  },
  {
    q: "Can I use AJTOOLS on my phone?",
    a: "Absolutely. The platform is designed mobile-first, because most Nigerians browse on phones. Every tool works on small screens as well as desktops.",
  },
  {
    q: "How can I suggest a new tool?",
    a: "We would love to hear from you — use the contact page to send your suggestion, report an issue or give feedback. The most-requested tools get built first.",
  },
];

const WHY_POINTS = [
  {
    Icon: Zap,
    title: "Fast & lightweight",
    text: "No bloated apps, no waiting. Every tool loads quickly even on moderate connections and answers as you type.",
  },
  {
    Icon: ShieldCheck,
    title: "Privacy-first by design",
    text: "Document tools process files inside your browser. Your CV, contracts and IDs never touch our servers.",
  },
  {
    Icon: Banknote,
    title: "Free forever",
    text: "All tools, no paywalls, no watermarks on your exports, no premium tier hiding the useful half.",
  },
  {
    Icon: Flag,
    title: "Built for Nigeria",
    text: "Naira defaults, +234 phone formats, Nigerian business cases — with the flexibility to work anywhere.",
  },
];

export default async function HomePage() {
  const config = await getSiteConfig();
  const [featured, categories, recent, allTools] = await Promise.all([
    getFeaturedTools(8),
    getAdminCategories(),
    getRecentTools(4),
    getTools(),
  ]);
  const heroTools = allTools.map((t) => ({ slug: t.slug, name: t.name, shortDescription: t.shortDescription }));
  const quickPicks = featured.slice(0, 4);
  const toolCount = allTools.length;

  return (
    <>
      <JsonLd data={jsonLdWebsite(config)} />
      <JsonLd data={jsonLdOrganization(config)} />
      <JsonLd data={jsonLdFaq(HOME_FAQS)} />

      {/* Hero */}
      <section className="hero-bg relative overflow-hidden text-white">
        <div className="grid-pattern absolute inset-0" aria-hidden="true" />
        <div className="container-page relative py-20 sm:py-24 lg:py-28">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-medium text-blue-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
              {toolCount} free tools · No sign-up · No charges
            </span>
            <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-balance sm:text-5xl lg:text-[3.4rem] lg:leading-[1.1]">
              Useful tools. <span className="bg-gradient-to-r from-blue-300 to-sky-400 bg-clip-text text-transparent">Zero charges.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Free online tools for everyday Nigerian life and business — calculators, CV builder, WhatsApp links, PDF
              tools and more. Open a tool, get your answer, move on with your day.
            </p>
          </div>

          <div className="mt-9">
            <HeroSearch tools={heroTools} />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs font-medium tracking-wide text-slate-400 uppercase">Popular:</span>
            {quickPicks.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-blue-400/50 hover:bg-blue-600/20 hover:text-white"
              >
                {tool.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Popular tools */}
      <section className="py-16 sm:py-20" aria-labelledby="popular-heading">
        <div className="container-page">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold tracking-widest text-blue-600 uppercase">Most used</p>
              <h2 id="popular-heading" className="mt-1.5 text-2xl font-extrabold tracking-tight text-navy-950 sm:text-3xl">
                Popular tools
              </h2>
            </div>
            <Link href="/tools" className="hidden items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700 sm:inline-flex">
              View all {toolCount} tools <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
          <Link href="/tools" className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700 sm:hidden">
            View all {toolCount} tools <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* Categories */}
      <section className="bg-slate-50 py-16 sm:py-20" aria-labelledby="categories-heading">
        <div className="container-page">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-widest text-blue-600 uppercase">Browse by need</p>
            <h2 id="categories-heading" className="mt-1.5 text-2xl font-extrabold tracking-tight text-navy-950 sm:text-3xl">
              Featured categories
            </h2>
            <p className="mt-3 text-slate-600">Five focused collections — pick the category that matches what you are trying to get done.</p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => (
              <Link
                key={category.slug}
                href={`/categories/${category.slug}`}
                className="group rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg hover:shadow-blue-600/5"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/10 text-blue-700 transition group-hover:bg-blue-600 group-hover:text-white">
                    <IconByName name={category.icon} className="h-5.5 w-5.5" />
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                    {category.toolCount} tool{category.toolCount === 1 ? "" : "s"}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-navy-950">{category.name}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{category.description}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Recently added */}
      <section className="py-16 sm:py-20" aria-labelledby="recent-heading">
        <div className="container-page">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold tracking-widest text-blue-600 uppercase">Fresh additions</p>
              <h2 id="recent-heading" className="mt-1.5 text-2xl font-extrabold tracking-tight text-navy-950 sm:text-3xl">
                Recently added tools
              </h2>
            </div>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recent.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} showCategory />
            ))}
          </div>
        </div>
      </section>

      {/* Why AJTOOLS */}
      <section className="bg-navy-950 py-16 text-white sm:py-20" aria-labelledby="why-heading">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold tracking-widest text-blue-300 uppercase">Why AJTOOLS</p>
            <h2 id="why-heading" className="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Tools that respect your time, data and pocket
            </h2>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WHY_POINTS.map(({ Icon, title, text }) => (
              <div key={title} className="rounded-2xl border border-white/10 bg-white/5 p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/20 text-blue-300">
                  <Icon className="h-5.5 w-5.5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 font-bold text-white">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-16 sm:py-20" aria-labelledby="faq-heading">
        <div className="container-page max-w-3xl">
          <div className="text-center">
            <p className="text-xs font-bold tracking-widest text-blue-600 uppercase">Good to know</p>
            <h2 id="faq-heading" className="mt-1.5 text-2xl font-extrabold tracking-tight text-navy-950 sm:text-3xl">
              Frequently asked questions
            </h2>
          </div>
          <div className="mt-8">
            <FaqAccordion items={HOME_FAQS} />
          </div>
          <p className="mt-6 text-center text-sm text-slate-500">
            More questions? <Link href="/faq" className="font-semibold text-blue-600 hover:text-blue-700">See the full FAQ</Link> or{" "}
            <Link href="/contact" className="font-semibold text-blue-600 hover:text-blue-700">contact us</Link>.
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="pb-20" aria-label="Call to action">
        <div className="container-page">
          <div className="hero-bg relative overflow-hidden rounded-3xl px-6 py-12 text-center text-white sm:px-12 sm:py-16">
            <div className="grid-pattern absolute inset-0" aria-hidden="true" />
            <div className="relative">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Missing a tool you need?</h2>
              <p className="mx-auto mt-3 max-w-xl text-slate-300">
                Tell us what would make your day easier. The most-requested tools get built next — at zero charge, as always.
              </p>
              <Link
                href="/contact"
                className="mt-7 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition hover:bg-blue-500"
              >
                Suggest a tool <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
