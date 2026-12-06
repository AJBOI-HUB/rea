import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import FaqAccordion from "@/components/FaqAccordion";
import { JsonLd, buildPageMetadata, jsonLdFaq } from "@/lib/seo";
import { getSiteConfig } from "@/lib/site";

export const dynamic = "force-dynamic";

const FAQS = [
  {
    q: "What is AJTOOLS Nigeria?",
    a: "AJTOOLS Nigeria is a free online utility platform offering practical digital tools for everyday problems — financial calculators, WhatsApp link generators, a CV builder, document converters and business tools. Everything is free to use, with no registration.",
  },
  {
    q: "Is it really completely free?",
    a: "Yes. Every tool on the platform is 100% free with no trial limits, watermarks or premium tiers. The platform is funded by advertising, which lets us keep all tools free for everyone.",
  },
  {
    q: "Do I need to register or provide personal details?",
    a: "No registration is required for any tool. You never need to hand over your name, email address or phone number to use anything on the site.",
  },
  {
    q: "Are my files uploaded when I use document tools?",
    a: "No. Tools like the PDF merger, image compressor, image-to-PDF converter, CV builder and receipt generator run entirely inside your browser. Your files never leave your device, which makes them safe for confidential documents.",
  },
  {
    q: "Are the financial calculators accurate?",
    a: "The calculators use standard financial formulas and are tested against known results. They are estimates for guidance and comparison — real-world loans, taxes and fees may include extra charges or conventions. See our disclaimer for details.",
  },
  {
    q: "Which currency do the calculators use?",
    a: "The Nigerian Naira (₦) is the default, formatted the Nigerian way. Universal calculators also let you switch to US Dollar, British Pound, Euro, Ghanaian Cedi and South African Rand — no Nigerian assumptions are hardcoded where they don't belong.",
  },
  {
    q: "Can I use AJTOOLS on my phone?",
    a: "Yes — the whole platform is designed mobile-first. Every tool works on small screens, and document tools work with files stored on your phone.",
  },
  {
    q: "Do the QR codes and WhatsApp links expire?",
    a: "Never. QR codes encode your content directly into the image, and wa.me links point straight at WhatsApp — there is no third-party redirect that can shut down.",
  },
  {
    q: "How does AJTOOLS make money?",
    a: "Advertising. We show clearly-labelled ad containers only after advertising network approval, and they never interfere with tool functionality. We do not sell user data.",
  },
  {
    q: "Do you track me around the web?",
    a: "By default, no analytics or advertising scripts run at all. If advertising or analytics are activated in future, they will be disclosed in the privacy policy and honourable opt-outs will be respected where the network supports them.",
  },
  {
    q: "Can I suggest a new tool?",
    a: "Please do! Use the contact page to suggest tools, report issues or give feedback. The most-requested tools get built first.",
  },
  {
    q: "Can I use AJTOOLS for my business or in my apps?",
    a: "You are welcome to use every tool freely for personal or business purposes under our terms of service. Systematic scraping or repackaging the platform itself is not permitted.",
  },
];

export async function generateMetadata() {
  const config = await getSiteConfig();
  return buildPageMetadata({ pageKey: "faq", config, path: "/faq" });
}

export default async function FaqPage() {
  const config = await getSiteConfig();
  return (
    <>
      <JsonLd data={jsonLdFaq(FAQS)} />
      <PageHeader
        eyebrow="Help centre"
        title="Frequently asked questions"
        intro="Everything you need to know about using AJTOOLS Nigeria — pricing, privacy, formats and more."
      />
      <div className="container-page max-w-3xl py-12">
        <FaqAccordion items={FAQS} />
        <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
          Still stuck? <Link href="/contact" className="font-semibold text-blue-600 hover:text-blue-700">Contact us</Link> and we will
          help you directly.
        </div>
      </div>
    </>
  );
}
