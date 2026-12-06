import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import { buildPageMetadata, JsonLd, jsonLdOrganization } from "@/lib/seo";
import { getSiteConfig } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const config = await getSiteConfig();
  return buildPageMetadata({ pageKey: "about", config, path: "/about" });
}

export default async function AboutPage() {
  const config = await getSiteConfig();
  return (
    <>
      <JsonLd data={jsonLdOrganization(config)} />
      <PageHeader
        eyebrow="About us"
        title={`About ${config.siteName}`}
        intro={config.tagline}
      />
      <div className="container-page max-w-3xl py-12">
        <div className="prose prose-slate prose-p:leading-relaxed">
          <p>
            {config.siteName} exists for a simple reason: Nigerians deserve fast, honest, genuinely useful online tools
            — without paying a subscription, creating yet another account, or surrendering their documents to a
            server they know nothing about.
          </p>
          <p>
            We noticed the same frustrations everywhere: job seekers asked to pay for CVs they could describe
            themselves, traders calculating markups on scraps of paper, applicants hunting for &ldquo;image to
            PDF&rdquo; at midnight before a deadline, and businesses typing their phone number into strangers&rsquo;
            websites to generate a simple WhatsApp link. The tools exist — but they are buried under paywalls, watermarks,
            aggressive pop-ups, or uploads of your private files to unknown servers.
          </p>
          <h2>What we build</h2>
          <p>
            {config.siteName} is a collection of practical tools for everyday life and business: financial calculators
            that speak Naira by default, WhatsApp link generators built around Nigerian phone formats, career tools
            that produce a professional PDF in minutes, document tools that process everything inside your own
            browser, and business tools for receipts, invoices and profit.
          </p>
          <h2>Our principles</h2>
          <ul>
            <li>
              <strong>Zero charges.</strong> Every tool is free. The platform is advertising-supported, which means
              you never hit a paywall in the middle of an important task.
            </li>
            <li>
              <strong>Privacy first.</strong> Wherever a tool can run on your device, it does. Your CV, receipts and
              documents are processed locally in your browser — not uploaded to us.
            </li>
            <li>
              <strong>Built for Nigeria, ready for anywhere.</strong> Naira defaults, +234 number formats and Nigerian
              business scenarios come first; every universal calculator stays currency-neutral so the same tools work
              as we grow across borders.
            </li>
            <li>
              <strong>Fast and mobile-first.</strong> Most Nigerians browse on phones, on variable connections. Every
              page and tool is designed to load fast and work beautifully on a small screen.
            </li>
          </ul>
          <h2>How we sustain it</h2>
          <p>
            Advertising covers our hosting costs. That is the entire business model — no data harvesting, no selling
            your information, no premium tier holding the useful features hostage. Our{" "}
            <Link href="/privacy">privacy policy</Link> explains exactly what is (and is not) collected.
          </p>
          <h2>Say hello</h2>
          <p>
            AJTOOLS is built by a small team that listens. Suggest a tool, report a bug, or tell us what still
            frustrates you — the <Link href="/contact">contact page</Link> reaches us directly.
          </p>
        </div>
      </div>
    </>
  );
}
