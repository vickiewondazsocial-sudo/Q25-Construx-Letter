# Q25 Construx Letter

Official correspondence studio and letterhead archive for Q25 Luxury Construx
(RC 8786514). Compose letters, preview them on authentic Q25 letterhead,
import BOQs/scans, and export print-ready A4 PDFs.

## Tech stack

- React 19 + Vite 8 + TypeScript + Tailwind CSS 4
- Firebase Auth (Google sign-in) + Firestore for the letter archive
- Installable PWA (`vite-plugin-pwa`): precached app shell, offline letterhead
  assets, install prompt (Android/desktop) and update prompt

## Develop

```bash
npm install --legacy-peer-deps   # peer ranges in this repo require it
npm run dev                      # http://localhost:3000
npm run build                    # production build into dist/ (includes sw.js + manifest.webmanifest)
npm run lint                     # tsc --noEmit
```

> Why `--legacy-peer-deps`? The pinned `esbuild`/`vite`/`tsx` peer ranges
> conflict under npm's strict resolver (the project was originally built with
> Bun). `package-lock.json` is committed so deploys are reproducible.

## Hosting — Cloudflare Pages

Live at **https://q25-construx-letter.pages.dev/**

| Setting             | Value                                                                 |
| ------------------- | --------------------------------------------------------------------- |
| Project name        | `q25-construx-letter`                                                  |
| Production branch   | `main`                                                                 |
| Build command       | `npm install --legacy-peer-deps --no-audit --no-fund && npm run build` |
| Build output dir    | `dist`                                                                 |
| Root directory      | `/`                                                                    |

Git-connected deploys: pushing to `main` on GitHub automatically builds and
deploys to production via GitHub Actions (`.github/workflows/deploy.yml`,
using the `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` repo secrets —
a Pages-Write-scoped token for the `q25-construx-letter` account). The
project's Cloudflare build settings above are kept in sync for the optional
native Pages Git integration.

Manual deploy (without a push):

```bash
npm run deploy
```

Caching is defined in `public/_headers` (service worker is always revalidated,
hashed `/assets/*` are immutable, icons cached for a week) and
`public/_redirects` provides the SPA fallback to `index.html`.
Service-worker update flow: `registerType: 'prompt'` — users see a
"New version available — Reload" banner instead of a silent reload.

## One-time setup still required in Firebase

Google sign-in only works on domains authorized in Firebase:

1. Firebase Console → project `gen-lang-client-0352245630`
2. Authentication → Settings → Authorized domains → Add domain
3. Add `q25-construx-letter.pages.dev` (and any future custom domain)

Until then the site loads, but "Sign in with Google" will be rejected by
Firebase with `auth/unauthorized-domain`.

## PWA notes

- Icons are generated from the Q25 mark in `public/logo.png`:
  `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`,
  `apple-touch-icon.png`, `favicon-64.png`.
- Precached: app JS/CSS, HTML, manifest, icons, PDF fonts.
- Runtime-cached (CacheFirst, 30 days): letterhead images and PDF fonts after
  first online view; Google Fonts via StaleWhileRevalidate/CacheFirst.
- Firebase/Firestore/Auth traffic is never intercepted by the service worker.
