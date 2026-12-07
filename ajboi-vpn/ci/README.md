# CI for ajboi-vpn

`backend.yml` is a ready-to-use GitHub Actions workflow. It is **not** installed at the
repository root because a monorepo should not gain a second, unrelated CI surface — and
because GitHub only executes workflows from the root `.github/workflows/`, so a nested copy
would silently never run.

## Use it standalone (recommended)

`ajboi-vpn/` is self-contained. Move or clone it into its own repository, then:

```bash
mkdir -p .github/workflows
cp ajboi-vpn/ci/backend.yml .github/workflows/ajboi-vpn.yml
```

The `backend` job needs only Node 22 and Python 3. The `android` job installs JDK 17, Android
SDK 35, NDK 27 and CMake, runs `:app:testDebugUnitTest` and `:app:assembleDebug`, lints, and
uploads the debug APK as an artifact — that job is the gate for acceptance criteria 1–2.

## Or run the same steps by hand

```bash
# server side (no SDK needed)
cd ajboi-vpn/backend && npm ci && npx tsc --noEmit
node --experimental-strip-types --test test/*.test.ts
cd ../infra && node --test test/agent.test.mjs && node test/local-e2e.mjs

# android
cd ../android && ./gradlew :app:testDebugUnitTest :app:assembleDebug :app:lintDebug
```

## Opting into the monorepo

If maintainers do want this running on the REA repository, add a root workflow whose only
step delegates to the paths above (for example a job with
`working-directory: ajboi-vpn/backend`). That is a maintainer decision, so this drop leaves the
root `.github/` untouched.
