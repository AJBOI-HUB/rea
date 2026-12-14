# Orbit Scientific Calculator

A lightweight, offline-first scientific calculator built with a responsive static web app and a hand-written recursive-descent parser. No expression is passed to JavaScript `eval` or `Function`.

## Run locally

Serve this directory from any static HTTP server. Service-worker installation and clipboard permissions require a secure context (HTTPS or localhost).

```sh
python3 -m http.server 4173 --directory scientific-calculator
```

Then open `http://localhost:4173`.

## Publish and install

The current branch includes a Cloudflare Workers deployment workflow. On a push to `arena/f700aea0-rea`, it stages only the public app files and deploys the app as a static-assets Worker named `orbit-scientific-calculator`. It expects repository Actions secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; the deployment run reports the resulting `workers.dev` URL. Keep the manifest and service worker at the app's root path. Once opened in Chrome on Android, use **Install app** in Orbit or Chrome's **⋮ → Install app / Add to Home screen**. On iPhone/iPad Safari use **Share → Add to Home Screen**.

For an Android APK from a published site, use Google's Bubblewrap CLI / Trusted Web Activity workflow: install Bubblewrap, run `bubblewrap init --manifest=https://YOUR-DOMAIN/manifest.webmanifest`, review the generated TWA configuration and signing details, then build with `bubblewrap build`. The site must be served over HTTPS, the manifest must be reachable at the configured scope, and a Digital Asset Links `/.well-known/assetlinks.json` file must be published for full-screen verified TWA operation. The generated Android project can also be opened and packaged using Android Studio. This repository does not contain an APK or signing key.

## Verification

Run the standalone math-engine regression suite with `node --test scientific-calculator/math-engine.test.js`.
