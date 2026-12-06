# Deployment quick reference

Full details live in the [README → Deployment](../README.md#deployment). This page is the condensed checklist.

## 1. Node host (VPS / container)

```bash
npm ci
NEXT_PUBLIC_SITE_URL=https://ajtools.com.ng npm run build
NEXT_PUBLIC_SITE_URL=https://ajtools.com.ng npm run start   # binds 0.0.0.0:3000
```

- Put Nginx/Caddy in front for TLS; proxy to port 3000.
- Keep `ajtools/data/` on a persistent volume (it holds the admin account, settings, tool overrides, messages).
- Optional hardening at the proxy: add `X-Frame-Options: SAMEORIGIN` (omitted in-app so previews/embeds work), and `limit_req` for `/api/auth/login`.

## 2. Vercel / serverless

- Import the repo with **root directory = `ajtools`**.
- Set `NEXT_PUBLIC_SITE_URL`.
- Provide a persistent `DATA_DIR` (mounted volume) or replace `src/lib/store.ts` with a database adapter — every persistence call goes through `readJson`/`writeJson`.

## 3. Docker

See the Dockerfile snippet in the README. Mount `/app/data` as a volume.

## First-boot checklist

1. `https://your-domain/admin/setup` → create the admin account.
2. Admin → Settings → set Base URL + contact email.
3. Admin → SEO → review titles/descriptions.
4. Google Search Console → submit `/sitemap.xml`.
5. After AdSense approval → Admin → Ads → enter client + slot IDs per placement.

## Updating

```bash
git pull && npm ci && npm run build && pm2 restart ajtools   # data/ is untouched
```
