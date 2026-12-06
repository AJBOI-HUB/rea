# AJTOOLS NIGERIA

**Useful tools. Zero charges.**

A complete, production-ready online utility platform for Nigerian internet users — 20 fully functional tools, SEO built in, an admin dashboard, honest advertising infrastructure, and browser-first privacy. No subscriptions, no mandatory registration, no fake features.

---

## Contents

1. [What is included](#what-is-included)
2. [Tech stack](#tech-stack)
3. [Project structure](#project-structure)
4. [Quick start](#quick-start)
5. [Environment configuration](#environment-configuration)
6. [Administrator setup](#administrator-setup)
7. [Deployment](#deployment)
8. [Advertising (AdSense) setup](#advertising-adsense-setup)
9. [Analytics](#analytics)
10. [Testing](#testing)
11. [Design system](#design-system)
12. [Known limitations](#known-limitations)

---

## What is included

### The 20 tools (all functional, all tested)

| Category | Tools |
| --- | --- |
| **Financial** | Percentage Calculator · Discount Calculator · Loan Repayment Estimator (reducing balance & flat rate, with amortisation schedule) · Savings Calculator (compound interest projection) · Price Markup Calculator (markup ↔ margin, Naira default) · VAT Calculator (add/remove VAT, Nigerian 5%→7.5% presets **with effective-date information**, Ghana/UK/custom rates) |
| **WhatsApp** | Direct Chat Link Generator (wa.me + pre-filled message + printable QR) · Message Link Generator (multi-line campaign links, share-to-WhatsApp mode) · Nigerian Phone Number Formatter (local/international/E.164/dashed/digits + network detection) |
| **Career** | Professional CV Builder (3 templates, autosave, real PDF export) · Cover Letter Builder (draft generator + PDF) · Professional Bio Generator (formal/friendly × first/third person, 3 lengths) |
| **Document** | Image → PDF Converter (multi-image, ordering, A4/Letter/fit, margins) · PDF Merger (reorder + merge, client-side) · Image Compressor (quality/max-width/format, before-after table) · Word & Character Counter (live stats, reading/speaking time, keyword density) |
| **Business** | Receipt Generator (amount in words, tax, change due, PDF + print) · Invoice Generator (line items, VAT, bank details block, PDF) · Business Profit Calculator (gross → operating → net with margins) · QR Code Generator (URL/text/Wi-Fi/phone/SMS/email presets, PNG + SVG download) |

### Platform features

- **Homepage** with hero search (live suggestions), popular tools, featured categories, recently added tools, "Why AJTOOLS", FAQs, CTA
- **All-tools directory** with search + category filters (`/tools?q=…` is shared with the header/hero search)
- **Categories pages** (`/categories`, `/categories/[slug]`)
- **Individual tool pages** with unique SEO URLs, original descriptions, step-by-step instructions, per-tool FAQs, related tools, breadcrumbs
- **Legal pages**: About, Contact (working form), Privacy Policy (NDPA-aware), Terms, Disclaimer, FAQ, HTML sitemap, custom 404
- **SEO**: per-page titles/descriptions, canonical URLs, Open Graph, XML sitemap (`/sitemap.xml`), `robots.txt`, JSON-LD (WebSite + SearchAction, Organization, SoftwareApplication, FAQPage, BreadcrumbList), internal linking
- **Admin dashboard** (`/admin`): authentication (scrypt-hashed passwords, HMAC-signed session cookies, login rate limiting), tool management (enable/disable, feature on homepage, SEO overrides, re-categorise, add external tools, remove), category management, contact message inbox, SEO metadata editor, ad placement configuration, analytics settings, site settings — all with **server-side authorization**
- **Advertising**: four defined responsive placements (header, in-content, sidebar, footer). Nothing renders — not even the AdSense loader — until real credentials are configured. No fabricated publisher IDs, no placeholder "ads".
- **Privacy-first tools**: CV, receipts, invoices, PDF merge, image compression and image→PDF all run entirely in the browser; user files are never uploaded.

## Tech stack

- **Next.js 15** (App Router, server components, dynamic per-request rendering) + **React 19**
- **TypeScript** (strict mode)
- **Tailwind CSS v4** + typography plugin (custom navy/blue design tokens)
- **lucide-react** icons + inline brand SVGs
- **jsPDF** (CV, cover letter, receipt, invoice PDFs)
- **pdf-lib** (image→PDF, PDF merge)
- **qrcode** (PNG + SVG QR generation)
- **zod** (server-side input validation)
- **JSON-file data store** with atomic writes (zero-database deployment; point `DATA_DIR` at a persistent volume when needed)
- **Vitest** (77 unit tests)

No paid APIs. No external databases required. Client-side processing wherever practical.

## Project structure

```
ajtools/
├── src/
│   ├── app/
│   │   ├── (site)/            # public site (layout: header/footer/ads/analytics)
│   │   │   ├── page.tsx       # homepage
│   │   │   ├── tools/         # directory + [slug] tool pages
│   │   │   ├── categories/    # categories + [slug]
│   │   │   ├── about | contact | faq | privacy | terms | disclaimer | sitemap
│   │   ├── admin/
│   │   │   ├── login/ setup/  # auth pages (outside the guarded group)
│   │   │   └── (dash)/        # guarded dashboard: overview, tools, categories,
│   │   │                      # messages, seo, ads, settings
│   │   ├── api/
│   │   │   ├── auth/          # setup, login, logout
│   │   │   ├── contact/       # public contact form (+ honeypot)
│   │   │   ├── tools/view/    # popularity beacon
│   │   │   └── admin/         # tools, categories, messages, settings, ads
│   │   ├── layout.tsx | not-found.tsx | error.tsx | global-error.tsx
│   │   ├── sitemap.ts | robots.ts | icon.svg | globals.css
│   ├── components/
│   │   ├── Header, Footer, HeroSearch, ToolCard, ToolsDirectory,
│   │   │   FaqAccordion, AdSlot(+AdUnit), AnalyticsScript, ToolRenderer,
│   │   │   ContactForm, PageHeader, LegalPage, icons, social-icons
│   │   ├── tools/             # the 20 tool components + shared UI kit (ui.tsx)
│   │   └── admin/             # managers + shared admin UI
│   └── lib/
│       ├── registry.ts        # 20 tools with original content, FAQs, related links
│       ├── tools.ts           # registry + admin overrides + search/popularity
       ├── calc.ts             # pure calculation engine (unit-tested)
│       ├── phone.ts           # Nigerian phone parsing/formatting + wa.me links
│       ├── format.ts          # Intl money/number formatting, amount-in-words
│       ├── site.ts            # site config (SEO, ads, analytics) + defaults
│       ├── store.ts           # atomic JSON-file data store
│       ├── auth.ts / auth-core.ts  # scrypt + HMAC sessions + rate limiting
│       ├── admin-guard.ts     # requireAdminApi() + same-origin checks
│       ├── seo.tsx            # metadata + JSON-LD builders
│       ├── validation.ts      # zod schemas
│       ├── client.ts          # download/copy helpers
│       └── pdf/               # cv.ts, letter.ts, receipt.ts, invoice.ts, common.ts
├── tests/                     # 77 Vitest unit tests
├── scripts/
│   ├── smoke-test.mjs         # 84-check end-to-end suite (run against a live server)
│   └── create-admin.mjs       # CLI admin bootstrap
├── docs/TESTING-REPORT.md     # full testing report + known limitations
├── .env.example
└── package.json
```

Runtime data lives in `data/` (gitignored): `site.json`, `tool-overrides.json`, `categories.json`, `messages.json`, `auth.json`.

## Quick start

```bash
cd ajtools
npm install
npm run dev          # development → http://localhost:3000
```

Production:

```bash
npm run build
npm run start        # serves on 0.0.0.0:3000
```

First run: open **http://localhost:3000/admin/setup** and create the administrator account (or use the CLI below).

## Environment configuration

Copy `.env.example` to `.env.local` and adjust. Every value is optional — the app boots with sensible defaults and the admin dashboard configures the rest.

| Variable | Purpose | Default |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin used for SEO, sitemap, robots | `http://localhost:3000` (also settable in Admin → Settings) |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Auto-creates the first admin if none exists (password ≥ 8 chars) | unset |
| `AUTH_SECRET` | 64-char session signing secret | auto-generated, stored in `data/auth.json` |
| `DATA_DIR` | Where JSON data is stored (point at a persistent volume on serverless hosts) | `./data` |

Never commit `.env.local`. Administrator credentials are stored only as scrypt hashes.

## Administrator setup

Three ways (pick one):

1. **In the browser (recommended):** open `/admin` — you are redirected to `/admin/setup`. Create the account (username + password ≥ 8 chars).
2. **CLI:** `npm run admin:create -- <username> <password>`
3. **Environment:** set `ADMIN_USERNAME` and `ADMIN_PASSWORD` before first launch.

Security notes:

- Passwords are hashed with **scrypt** (per-hash random salt); plain passwords are never stored.
- Sessions are **HMAC-SHA256-signed, httpOnly cookies** (7-day expiry, SameSite=Lax).
- Every admin page and every admin API route performs **server-side authorization** (`requireAdminApi()` / layout guard) — there is no client-trusted auth.
- Login is **rate-limited**: 5 failed attempts per IP locks for 10 minutes.
- Admin pages send `X-Robots-Tag: noindex` and are disallowed in `robots.txt`.

## Deployment

The app is a standard Node.js Next.js server — deploy anywhere Node runs.

### Option A — Node host / VPS (recommended for full admin control)

```bash
# on the server
git clone <your-repo> ajtools && cd ajtools
npm ci
npm run build
NEXT_PUBLIC_SITE_URL=https://ajtools.com.ng npm run start   # or pm2 / systemd
```

Put Nginx or Caddy in front for TLS. Example Nginx proxy:

```nginx
server {
  server_name ajtools.com.ng;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

Set `NEXT_PUBLIC_SITE_URL` to your real domain so canonical URLs, Open Graph, the sitemap and robots.txt point at it — or set **Admin → Settings → Base URL**.

### Option B — Vercel / serverless

Works out of the box (`vercel` → import the `ajtools` directory with root directory set to `ajtools`). **Important:** the JSON data store needs a persistent, writable volume — set `DATA_DIR` to a mounted path (or swap `src/lib/store.ts` for your own adapter; every read/write goes through `readJson`/`writeJson`, so the data layer is one file to replace).

### Option C — Docker

```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "run", "start"]
```

### Post-deployment checklist

1. Open `/admin/setup`, create the admin account.
2. Admin → Settings: set the real **Base URL**, contact email, social links.
3. Admin → SEO: adjust page titles/descriptions.
4. Submit `https://your-domain/sitemap.xml` to Google Search Console.
5. After AdSense approval: Admin → Ads → enter your real `ca-pub-…` client ID and per-slot IDs.

## Advertising (AdSense) setup

The ad system is deliberately honest and policy-friendly:

- Four placements: **header**, **in-content**, **sidebar** (desktop, sticky), **footer**.
- Global switch + per-slot switch. A slot renders **only** when advertising is globally enabled, the slot is enabled, and it is fully configured (AdSense client ID **and** slot ID, or a custom HTML snippet).
- Nothing renders when unconfigured — no fake ads, no placeholder publisher IDs, no CLS from empty boxes.
- When a genuine AdSense slot is configured, the correct `<ins class="adsbygoogle">` unit, the official loader script, and a subtle "Advertisement" label are rendered; containers reserve fixed heights so pages never shift.
- After Google approval: Admin → Ads → paste your client ID (`ca-pub-…`) and the slot ID of each ad unit → Save.

## Analytics

Admin → Settings → Analytics. Supports **Google Analytics 4** (measurement ID), **Plausible** (domain), or a **custom script**. No script is injected until enabled with real credentials.

## Testing

```bash
npm test          # 77 unit tests (calculators, phone logic, PDF generation, QR, auth, registry integrity)
npm run typecheck # strict TypeScript check
npm run build     # production build + Next.js type/ESM validation
npm run smoke     # 84-check end-to-end suite against a running server (start the server first)
```

Full results, per-tool verification matrix and known limitations: [`docs/TESTING-REPORT.md`](docs/TESTING-REPORT.md).

## Design system

- Identity: **dark navy** (`--color-navy-*` scale), white surfaces, **blue** actions, emerald accents
- System font stack (zero web-font requests — fast first paint, no layout shift)
- Mobile-first: sticky compact header, hamburger navigation, single-column tool layouts, touch-sized controls
- Accessibility: semantic landmarks, skip-to-content link, labelled inputs, `aria` on interactive controls, visible focus rings, keyboard-operable accordions and tabs
- Motion: restrained hover lifts and transitions only (no heavy animation libraries)

## Known limitations

See [`docs/TESTING-REPORT.md → Known limitations`](docs/TESTING-REPORT.md). Highlights: JSON-file store (single-instance; not for multi-server clusters without a shared volume), in-memory login rate limiting (resets on restart), PDF exports use ISO currency codes (`NGN`) because PDF standard fonts lack the ₦ glyph, and "add tool" in the admin creates external-link entries — fully-coded in-platform tools are added through the code registry by a developer.

---

© 2026 AJTOOLS Nigeria. Built to be useful, free and fast.
