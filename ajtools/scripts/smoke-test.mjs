#!/usr/bin/env node
/**
 * End-to-end smoke test against a running AJTOOLS server.
 * Usage: node scripts/smoke-test.mjs [baseUrl]
 *
 * Covers: public pages, all tool pages, SEO files, 404 handling, the full
 * admin lifecycle (setup → manage → logout → login), contact flow, ad config
 * honesty, and settings persistence.
 */
const BASE = (process.argv[2] ?? process.env.SMOKE_BASE ?? "http://localhost:3000").replace(/\/+$/, "");

const TOOL_SLUGS = [
  "percentage-calculator", "discount-calculator", "loan-repayment-estimator", "savings-calculator",
  "price-markup-calculator", "vat-calculator", "whatsapp-chat-link-generator", "whatsapp-message-link-generator",
  "phone-number-formatter", "cv-builder", "cover-letter-builder", "bio-generator", "image-to-pdf",
  "pdf-merger", "image-compressor", "word-counter", "receipt-generator", "invoice-generator",
  "business-profit-calculator", "qr-code-generator",
];

let passed = 0;
let failed = 0;
const failures = [];

function ok(name, condition, detail = "") {
  if (condition) {
    passed++;
    console.log(`  ✔ ${name}`);
  } else {
    failed++;
    failures.push(`${name}${detail ? ` — ${detail}` : ""}`);
    console.log(`  ✘ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function get(path, { redirect = "follow", cookie = "" } = {}) {
  const response = await fetch(`${BASE}${path}`, { redirect, headers: cookie ? { cookie } : {} });
  return response;
}

async function main() {
  console.log(`\nAJTOOLS smoke test → ${BASE}\n`);

  // ---------------------------------------------------------------- public
  console.log("Public pages:");
  const home = await get("/");
  ok("homepage 200", home.status === 200);
  const homeText = await home.text();
  ok("homepage contains hero + tools", homeText.includes("Useful tools") && homeText.includes("Popular tools"));

  for (const path of ["/tools", "/categories", "/faq", "/about", "/contact", "/privacy", "/terms", "/disclaimer", "/sitemap"]) {
    const r = await get(path);
    ok(`${path} 200`, r.status === 200);
  }

  const catPage = await get("/categories/financial");
  ok("/categories/financial 200", catPage.status === 200);
  const catText = await catPage.text();
  ok("category page lists tools", catText.includes("Percentage Calculator"));

  console.log("\nTool pages:");
  for (const slug of TOOL_SLUGS) {
    const r = await get(`/tools/${slug}`);
    const text = r.status === 200 ? await r.text() : "";
    ok(`/tools/${slug} 200`, r.status === 200, `status ${r.status}`);
    ok(`/tools/${slug} has canonical + JSON-LD`, text.includes('rel="canonical"') && text.includes("application/ld+json"));
  }

  console.log("\nSEO files:");
  const sitemap = await get("/sitemap.xml");
  const sitemapText = sitemap.status === 200 ? await sitemap.text() : "";
  ok("/sitemap.xml 200", sitemap.status === 200);
  ok("sitemap lists tools", sitemapText.includes("/tools/vat-calculator") && sitemapText.includes("<urlset"));
  const robots = await get("/robots.txt");
  const robotsText = robots.status === 200 ? await robots.text() : "";
  ok("/robots.txt 200 + disallows /admin", robots.status === 200 && robotsText.includes("Disallow: /admin") && robotsText.includes("Sitemap:"));

  console.log("\nError handling:");
  const missing = await get("/this-page-does-not-exist");
  const missingText = missing.status === 404 ? await missing.text() : "";
  ok("404 returns status 404 with custom page", missing.status === 404 && missingText.includes("404"));
  const missingTool = await get("/tools/does-not-exist");
  ok("unknown tool 404s", missingTool.status === 404);

  console.log("\nAdmin protection:");
  const adminNoAuth = await get("/admin", { redirect: "manual" });
  ok("/admin redirects to setup/login when unauthenticated", [302, 303, 307, 308].includes(adminNoAuth.status));
  const loginRedirect = adminNoAuth.headers.get("location") ?? "";
  ok("redirect target is /admin/setup or /admin/login", loginRedirect.includes("/admin/setup") || loginRedirect.includes("/admin/login"));
  const setupStatus = (await get("/api/admin/settings", { redirect: "manual" })).status;
  ok("admin API rejects unauthenticated requests", setupStatus === 401);

  // ---------------------------------------------------------------- admin
  console.log("\nAdmin lifecycle:");
  const setupRes = await fetch(`${BASE}/api/auth/setup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "smoke-admin", password: "smoke-test-password-1" }),
  });
  if (setupRes.status === 409) {
    console.log("  (admin already exists — logging in instead)");
    const loginRes = await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "smoke-admin", password: "smoke-test-password-1" }),
    });
    ok("existing admin login 200", loginRes.status === 200, `status ${loginRes.status}`);
  } else {
    ok("admin setup 200", setupRes.status === 200, `status ${setupRes.status}`);
  }

  const login = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "smoke-admin", password: "smoke-test-password-1" }),
  });
  ok("login 200", login.status === 200, `status ${login.status}`);
  const setCookie = login.headers.get("set-cookie") ?? "";
  const sessionCookie = /aj_admin_session=[^;]+/.exec(setCookie)?.[0] ?? "";
  ok("session cookie issued", sessionCookie.length > 0);

  const adminPage = await get("/admin", { cookie: sessionCookie });
  const adminText = adminPage.status === 200 ? await adminPage.text() : "";
  ok("/admin 200 with session", adminPage.status === 200, `status ${adminPage.status}`);
  ok("dashboard shows stats", adminText.includes("Overview") && adminText.includes("Total tools"));

  console.log("\nAdmin tool management:");
  const patch = await fetch(`${BASE}/api/admin/tools/word-counter`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", cookie: sessionCookie },
    body: JSON.stringify({ enabled: false, seoTitle: "Word & Character Counter — Count Words Free" }),
  });
  ok("PATCH tool 200", patch.status === 200, `status ${patch.status}`);
  const disabledPage = await get("/tools/word-counter");
  ok("disabled tool returns 404", disabledPage.status === 404, `status ${disabledPage.status}`);
  const dirPage = await get("/tools");
  ok("disabled tool hidden from directory", !(await dirPage.text()).includes("Word and Character Counter"));
  const reenable = await fetch(`${BASE}/api/admin/tools/word-counter`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", cookie: sessionCookie },
    body: JSON.stringify({ enabled: true, seoTitle: "" }),
  });
  ok("re-enable tool 200", reenable.status === 200);
  ok("tool page back online", (await get("/tools/word-counter")).status === 200);

  const customCreate = await fetch(`${BASE}/api/admin/tools`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie: sessionCookie },
    body: JSON.stringify({
      name: "CBN Exchange Rates",
      slug: "cbn-exchange-rates",
      category: "financial",
      shortDescription: "Live official exchange rates published by the Central Bank of Nigeria.",
      externalUrl: "https://www.cbn.gov.ng/rates/exchchangerate.asp",
    }),
  });
  ok("custom external tool created", customCreate.status === 201, `status ${customCreate.status}`);
  const customDeleted = await fetch(`${BASE}/api/admin/tools/cbn-exchange-rates`, {
    method: "DELETE",
    headers: { cookie: sessionCookie },
  });
  ok("custom external tool deleted", customDeleted.status === 200);

  console.log("\nContact flow:");
  const contact = await fetch(`${BASE}/api/contact`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Smoke Bot", email: "smoke@example.com", subject: "Automated test message", message: "This is an automated smoke test message with enough characters." }),
  });
  ok("contact submission 201", contact.status === 201, `status ${contact.status}`);
  const badContact = await fetch(`${BASE}/api/contact`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "x", email: "not-an-email", subject: "", message: "" }),
  });
  ok("invalid contact rejected 400", badContact.status === 400);
  const messagesRes = await fetch(`${BASE}/api/admin/messages`, { headers: { cookie: sessionCookie } });
  const messages = (await messagesRes.json()).messages ?? [];
  const found = messages.find((m) => m.subject === "Automated test message");
  ok("message visible in admin inbox", Boolean(found));
  if (found) {
    const markRead = await fetch(`${BASE}/api/admin/messages/${found.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", cookie: sessionCookie },
      body: JSON.stringify({ read: true }),
    });
    ok("mark message read", markRead.status === 200);
    const del = await fetch(`${BASE}/api/admin/messages/${found.id}`, {
      method: "DELETE",
      headers: { cookie: sessionCookie },
    });
    ok("delete message", del.status === 200);
  }

  console.log("\nSettings & ads honesty:");
  const adsPatch = await fetch(`${BASE}/api/admin/ads`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", cookie: sessionCookie },
    body: JSON.stringify({
      enabled: true,
      slots: {
        header: { enabled: true, provider: "adsense", clientId: "ca-pub-0000000000000000", slotId: "", html: "" },
        inContent: { enabled: false, provider: "adsense", clientId: "", slotId: "", html: "" },
        sidebar: { enabled: false, provider: "adsense", clientId: "", slotId: "", html: "" },
        footer: { enabled: false, provider: "adsense", clientId: "", slotId: "", html: "" },
      },
    }),
  });
  ok("ads config saved", adsPatch.status === 200, `status ${adsPatch.status}`);
  const homeAfterAds = await (await get("/")).text();
  ok("no fake ad markup without a real slot ID", !homeAfterAds.includes("adsbygoogle") && !homeAfterAds.includes("data-ad-client"));

  const adsOff = await fetch(`${BASE}/api/admin/ads`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", cookie: sessionCookie },
    body: JSON.stringify({
      enabled: false,
      slots: {
        header: { enabled: false, provider: "adsense", clientId: "", slotId: "", html: "" },
        inContent: { enabled: false, provider: "adsense", clientId: "", slotId: "", html: "" },
        sidebar: { enabled: false, provider: "adsense", clientId: "", slotId: "", html: "" },
        footer: { enabled: false, provider: "adsense", clientId: "", slotId: "", html: "" },
      },
    }),
  });
  ok("ads restored to off", adsOff.status === 200);

  const viewPing = await fetch(`${BASE}/api/tools/view`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug: "vat-calculator" }),
  });
  ok("view tracking beacon accepted", viewPing.status === 204, `status ${viewPing.status}`);

  console.log("\nSession management:");
  const logout = await fetch(`${BASE}/api/auth/logout`, { method: "POST" });
  ok("logout 200", logout.status === 200);
  const adminAfterLogout = await get("/admin", { redirect: "manual" });
  ok("/admin redirects after logout", [302, 303, 307, 308].includes(adminAfterLogout.status));

  // ---------------------------------------------------------------- report
  console.log(`\n${"=".repeat(56)}`);
  console.log(`PASSED: ${passed}  FAILED: ${failed}`);
  if (failed > 0) {
    console.log("\nFailures:");
    for (const failure of failures) console.log(`  ✘ ${failure}`);
    process.exit(1);
  }
  console.log("All smoke tests passed.\n");
}

main().catch((error) => {
  console.error("Smoke test crashed:", error);
  process.exit(1);
});
