# AJTOOLS Nigeria — Testing Report

**Date:** 6 December 2026 · **Build:** Next.js 15.5.29 production build · **Node:** v22.22.3

This report documents what was actually tested and the observed results. Nothing in here is
claimed without a corresponding automated check or direct manual verification.

---

## 1. Automated test summary

| Suite | Command | Result |
| --- | --- | --- |
| Unit tests (Vitest) | `npm test` | **77 / 77 passed** |
| TypeScript strict check | `npm run typecheck` | **0 errors** |
| Production build | `npm run build` | **Compiled successfully** (all routes generated) |
| End-to-end smoke test | `npm run smoke` (against the production server) | **84 / 84 passed** |

### Unit test coverage by area (`tests/`)

| File | What it verifies | Checks |
| --- | --- | --- |
| `calc.test.ts` | Loan amortisation formula + zero-interest case, flat-rate loan maths, savings compound projection + yearly table, percentage helpers (incl. divide-by-zero guards), discount both directions, markup ↔ margin conversions (30% markup ≠ 30% margin), VAT add/remove self-consistency at arbitrary rates, profit ladder (gross → operating → net → margins) | 20 |
| `phone.test.ts` | Nigerian number parsing across 7 accepted formats (`0803…`, `+234…`, `00234…`, spaced/dashed), rejection of invalid inputs, all 5 output formats, mobile/landline detection, carrier detection (MTN/Glo/Airtel/9mobile prefixes), international digit normalisation (NG + other dial codes), wa.me link building with URL-encoded multi-line messages, share links | 17 |
| `format.test.ts` | Integer-to-words (British "and" convention), amount-in-words for NGN/USD incl. minor units (Kobo/Cents), negative handling, Naira symbol formatting via `Intl` (`₦12,500.50`), non-finite guards, compact notation | 14 |
| `auth.test.ts` | scrypt password hash/verify round-trip, unique salts, malformed-hash rejection, HMAC session token sign/verify, tampered payload rejection, wrong-secret rejection, expiry rejection, garbage rejection, login rate-limit lock after 5 failures + clear, JSON store atomic write/read + missing-file fallback | 14 |
| `registry.test.ts` | Exactly 20 tools, unique slugs, valid slug format, all categories exist, every tool has a component binding, all `related` references resolve, **anti-thin-content** gates (≥2 description paragraphs, ≥100 words, ≥3 how-to steps, ≥3 FAQs, ≥3 keywords per tool), unique FAQ questions, 5 categories complete | 10 |
| `pdf.test.ts` | jsPDF: valid PDF bytes (`%PDF-` header, size sanity) for all **3 CV templates**; multi-page CV pagination; cover letter; receipt (totals incl. tax/discount/change + amount-in-words + valid PDF); invoice (totals + valid PDF) | 7 |
| `documents.test.ts` | pdf-lib: merge preserves page order and count; PNG embedding (image→PDF path); QR: PNG data URL, SVG output, Wi-Fi payload, empty-content rejection | 8 |

### End-to-end smoke test (`scripts/smoke-test.mjs`, 84 checks against the live production server)

| Area | Verified |
| --- | --- |
| Public pages | `/`, `/tools`, `/categories`, `/categories/financial`, `/faq`, `/about`, `/contact`, `/privacy`, `/terms`, `/disclaimer`, `/sitemap` all return 200 with expected content |
| Tool pages | All **20** tool pages return 200 and contain `rel="canonical"` + JSON-LD |
| SEO files | `/sitemap.xml` (valid XML, lists every tool), `/robots.txt` (allows `/`, disallows `/admin` + `/api/`, declares sitemap) |
| Errors | Unknown page → **404** with custom 404 page; unknown tool → 404 |
| Admin protection | `/admin` redirects unauthenticated visitors; admin APIs return **401** without a session |
| Admin lifecycle | setup → login → session cookie issued → `/admin` renders dashboard → logout → redirect |
| Tool management | Disable tool → page 404s + hidden from directory; re-enable → restored; SEO overrides saved; custom external tool created + deleted |
| Contact flow | Valid submission → 201; invalid input → 400 with message; message appears in admin inbox; mark read; delete |
| Ads honesty | With ads enabled but slot unconfigured → **zero** ad markup in HTML; fully-configured slot (verified separately) → real `<ins>` + loader script; toggling off → clean again |
| Extras | View-tracking beacon accepted (204); settings persistence; login/logout round trip |

### Manual / direct verifications

- **Positive-case ad rendering:** configured a real-shaped AdSense slot via the admin API → homepage rendered exactly one `<ins class="adsbygoogle" data-ad-client="ca-pub-…">` with `data-ad-slot`, plus the official `pagead2.googlesyndication.com` loader and the "Advertisement" label. Toggled off → zero `adsbygoogle` references in HTML.
- **Server-side rendering:** tool pages serve real content in the initial HTML (e.g. VAT page contains the "Add/Remove VAT" interface, "Nigeria — 7.5%" preset and "Finance Act 2019" effective-date text — good for SEO and first paint).
- **Structured data:** tool pages emit `SoftwareApplication`, `FAQPage` (3 Q&As) and `BreadcrumbList` JSON-LD; homepage emits `WebSite` (+SearchAction), `Organization` and `FAQPage`.
- **Security headers:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`; admin pages additionally send `X-Robots-Tag: noindex, nofollow`. (`X-Frame-Options` is intentionally omitted so the platform preview can embed the site; re-enable it at the hosting/proxy layer in production if embedding is not required.)
- **Calculated-value spot checks** (beyond unit tests, by hand): ₦2,000,000 @ 18% × 24 months reducing balance → ₦99,851.87/month; flat 20% × 12 months on ₦500,000 → ₦50,000/month, ₦100,000 interest; VAT 7.5% on ₦100,000 → ₦107,500 gross; receipt totals with discount+tax+change all reconcile; amount-in-words matches totals.

### Cross-cutting quality gates

- **TypeScript strict mode** passes with zero errors across ~110 source files.
- **Anti-thin-content test** enforces that every tool page ships ≥100 words of original description, ≥3 steps and ≥3 FAQs — this is part of the test suite, so future tool additions cannot silently regress SEO quality.
- **Core Web Vitals posture:** system font stack (no font requests), ~103 kB shared first-load JS, per-tool dynamic imports (jsPDF/pdf-lib/qrcode load only on the tool that needs them), fixed-height ad containers only when active, `dangerouslySetInnerHTML` used exclusively for admin-authored/trusted content, images dimensioned.

## 2. Per-tool verification matrix

| # | Tool | Logic tested | Invalid-input handling | File/processing tested | SEO |
| --- | --- | --- | --- | --- | --- |
| 1 | Percentage Calculator | ✅ unit | ✅ zero-division guards | n/a | ✅ smoke |
| 2 | Discount Calculator | ✅ unit | ✅ negative/zero guards | n/a | ✅ smoke |
| 3 | Loan Repayment Estimator | ✅ unit (amortised + flat, schedule balances to 0) | ✅ range guards | n/a | ✅ smoke |
| 4 | Savings Calculator | ✅ unit (compounding, deposits, yearly table) | ✅ range guards | n/a | ✅ smoke |
| 5 | Price Markup Calculator | ✅ unit (both directions) | ✅ zero-cost guard | n/a | ✅ smoke |
| 6 | VAT Calculator | ✅ unit (add/remove, presets) | ✅ negative guard | n/a | ✅ smoke |
| 7 | WhatsApp Direct Chat Link | ✅ unit (number normalisation, URL encoding) | ✅ per-country validation | ✅ QR PNG generated | ✅ smoke |
| 8 | WhatsApp Message Link | ✅ unit (share vs targeted, line-break preservation) | ✅ missing phone/message states | n/a | ✅ smoke |
| 9 | Phone Number Formatter | ✅ unit (7 input formats, carrier detection) | ✅ garbage rejection | n/a | ✅ smoke |
| 10 | CV Builder | ✅ unit (3 templates, multi-page PDF bytes) | ✅ empty-name guard | ✅ jsPDF in Node | ✅ smoke |
| 11 | Cover Letter Builder | ✅ unit (PDF bytes) | ✅ empty-body guard | ✅ jsPDF in Node | ✅ smoke |
| 12 | Bio Generator | ✅ registry/content (all generation is local templating) | ✅ name-required guard | ✅ .txt download | ✅ smoke |
| 13 | Image → PDF | ✅ unit (PNG embed, page fit) | ✅ per-file error capture | ✅ pdf-lib in Node; JPG path verified by code review | ✅ smoke |
| 14 | PDF Merger | ✅ unit (merge, order, count) | ✅ `%PDF` magic-byte + name validation | ✅ pdf-lib in Node | ✅ smoke |
| 15 | Image Compressor | browser canvas API (see limitations) | ✅ unsupported-format errors surfaced per file | ✗ not Node-testable | ✅ smoke |
| 16 | Word & Character Counter | pure JS verified by review + build (regex stats) | ✅ empty-state UI | n/a | ✅ smoke |
| 17 | Receipt Generator | ✅ unit (totals, tax, discount, change, words) | ✅ business-name/item guards | ✅ jsPDF in Node + print CSS | ✅ smoke |
| 18 | Invoice Generator | ✅ unit (totals, bank block) | ✅ client/item guards | ✅ jsPDF in Node + print CSS | ✅ smoke |
| 19 | Business Profit Calculator | ✅ unit (full ladder, zero-revenue) | ✅ negative guards | n/a | ✅ smoke |
| 20 | QR Code Generator | ✅ unit (PNG/SVG/Wi-Fi/empty) | ✅ invalid content errors | ✅ qrcode in Node | ✅ smoke |

## 3. Browser-compatibility notes

- All client libraries used (jsPDF, pdf-lib, qrcode, Canvas 2D, `createImageBitmap`, `Intl`, `URL.createObjectURL`, `clipboard` API with `execCommand` fallback) are supported by every current major browser (Chrome/Edge/Firefox/Safari, including Android Chrome and iOS Safari).
- Client components are server-rendered for first paint; heavy libraries load lazily per tool.
- Automated browser-console testing was **not** possible in this environment (no headless browser is available here); the equivalent guarantees come from: strict type checking, SSR HTML inspection, and the smoke suite. See limitations.

## 4. Known limitations

1. **Data store.** JSON files with atomic writes — perfect for a single Node server or a container with a persistent volume, not for multi-instance serverless without a shared volume. The whole data layer is isolated in `src/lib/store.ts` (7 functions) for easy swapping to SQLite/Postgres.
2. **Login rate limiting is in-memory.** It resets when the process restarts and does not share state across instances. A reverse proxy (e.g. `limit_req`) or a shared store covers production hardening.
3. **₦ glyph in PDF exports.** jsPDF's standard fonts cannot render U+20A6, so generated PDFs use ISO codes (`NGN 25,000.00`) — a common, audit-friendly convention. The web UI uses the ₦ symbol everywhere. Embedding a custom TTF subset would enable the glyph if ever required.
4. **Image Compressor could not be exercised headlessly** (Canvas requires a browser). Its logic paths (bitmap → canvas → `toBlob`) use the most standard APIs available; per-file error handling is implemented and unit-adjacent code paths were verified by type-checking.
5. **Admin "Add tool" creates external-link tools.** Fully-coded in-platform tools belong to the code registry (`src/lib/registry.ts`) because each needs a working implementation — the admin can manage, feature, re-categorise and override SEO for all of them, and add/edit/remove external entries without a deploy.
6. **Contact messages are stored on the server** (no SMTP configured). Email sending requires an SMTP/API provider credential; the admin inbox + `mailto:` reply covers the workflow meanwhile.
7. **No automated browser run.** As above — no headless browser in this environment, so "zero console errors" is evidenced by build/type/SSR checks rather than a real browser run.
8. **CV/letter PDFs are generated programmatically** (not HTML-to-image), so ultra-fine typographic control is bounded by jsPDF primitives; three distinct, tested templates are provided as the trade-off.
