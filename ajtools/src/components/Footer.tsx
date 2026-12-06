import Link from "next/link";
import { getSiteConfig } from "@/lib/site";
import { getFeaturedTools } from "@/lib/tools";
import { Logo } from "./Header";
import { FacebookIcon, InstagramIcon, LinkedInIcon, XIcon } from "./social-icons";

const COMPANY_LINKS = [
  { href: "/about", label: "About Us" },
  { href: "/contact", label: "Contact Us" },
  { href: "/faq", label: "FAQ" },
  { href: "/categories", label: "Categories" },
  { href: "/sitemap", label: "Sitemap" },
];

const LEGAL_LINKS = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
  { href: "/disclaimer", label: "Disclaimer" },
];

export default async function Footer() {
  const config = await getSiteConfig();
  const popular = (await getFeaturedTools(6)).map((t) => ({ href: `/tools/${t.slug}`, label: t.name }));
  const year = new Date().getFullYear();

  const social = [
    { href: config.social.twitter, label: "Twitter / X", Icon: XIcon },
    { href: config.social.facebook, label: "Facebook", Icon: FacebookIcon },
    { href: config.social.instagram, label: "Instagram", Icon: InstagramIcon },
    { href: config.social.linkedin, label: "LinkedIn", Icon: LinkedInIcon },
  ].filter((s) => s.href?.trim());

  return (
    <footer className="bg-navy-950 text-slate-300">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-4">
          <Logo siteName={config.siteName} inverted />
          <p className="text-sm leading-relaxed text-slate-400">{config.tagline} Fast, free online tools built for Nigerians — and useful anywhere.</p>
          {social.length > 0 && (
            <div className="flex gap-2">
              {social.map(({ href, label, Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-300 transition hover:bg-blue-600 hover:text-white"
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </a>
              ))}
            </div>
          )}
        </div>

        <nav aria-label="Popular tools">
          <h2 className="mb-4 text-sm font-semibold tracking-wider text-white uppercase">Popular Tools</h2>
          <ul className="space-y-2.5 text-sm">
            {popular.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-slate-400 transition hover:text-white">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Company">
          <h2 className="mb-4 text-sm font-semibold tracking-wider text-white uppercase">Company</h2>
          <ul className="space-y-2.5 text-sm">
            {COMPANY_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-slate-400 transition hover:text-white">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Legal">
          <h2 className="mb-4 text-sm font-semibold tracking-wider text-white uppercase">Legal</h2>
          <ul className="space-y-2.5 text-sm">
            {LEGAL_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="text-slate-400 transition hover:text-white">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-sm">
            <a href={`mailto:${config.contactEmail}`} className="text-blue-300 transition hover:text-blue-200">
              {config.contactEmail}
            </a>
          </p>
        </nav>
      </div>

      <div className="border-t border-white/10">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-6 text-xs text-slate-500 sm:flex-row">
          <p>
            © {year} {config.siteName}. All rights reserved.
          </p>
          <p>Built for Nigerian users. Free forever.</p>
        </div>
      </div>
    </footer>
  );
}
