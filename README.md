# Bác Hơi

**Bác Hơi** is a crowdsourced map of *bia hơi* (fresh, cheap draft beer) spots across Vietnam — born in Hanoi. Anyone can find spots near them, read and write reviews, add photos, earn badges, follow other contributors, check in to confirm a spot is still open, and browse a memorial of spots that have closed. It is a small, community-run project.

This README is the **start-here** for anyone (including a future developer) picking up the code. For how it works under the hood, see **`ARCHITECTURE.md`**.

---

## What it's built with
- **Vanilla JavaScript** — no framework.
- **Leaflet** (via CDN) for the map.
- **Supabase** (Postgres + Auth + Storage) for the backend, via the Supabase JS client (CDN).
- **Progressive Web App (PWA)** — installable, works offline, with a service worker.
- **No build step.** It is a static site: plain HTML/CSS/JS files served as-is.

## The files
| File | What it is |
|------|------------|
| `index.html` | The single page. Small shell that loads the CSS and JS. |
| `styles.css` | All styles, except the map pins. |
| `assets/map-pins.css` | The map pin (`.bia-pin`), shared by the app's map and the spot pages' maps. |
| `app.js` | All application code (one classic, non-module script — see note below). |
| `sw.js` | Service worker (offline cache). Its `SHELL_CACHE` version is bumped on every deploy. |
| `manifest.json` | PWA manifest. |
| `icon-192.png`, `icon-512.png`, `LOGO.png` | App icons / logo (the iPhone icon, the website and the app's own logo). |
| `icon-maskable-192.png`, `icon-maskable-512.png` | The installed app's icon on Android, which trims it to a circle or other shape: the whole logo sits inside the centre circle Android always keeps (40% radius). Only the browser uses them, at install and update, so they aren't precached in `sw.js`. A new picture needs a new file name, or installed copies keep the old one. |
| `scripts/build-pages.mjs`, `scripts/pages/` | Builds the public pages: one per spot (`/spot/<slug>/`), per province and place (`/place/<province>/<place>/`), redirects from the old `/area/<slug>/` pages, `/spots/`, the guides (`/guide/…`) and `sitemap.xml`. Run nightly by `.github/workflows/build-pages.yml`. Place intros and guide texts are in `scripts/pages/content.mjs`. |
| `data/slugs.json` | Spot id to page slug. Slugs never change once given. |
| `assets/pages.css`, `assets/pages.js` | Styles and the small script for those pages. |
| `*.sql` | Supabase setup scripts (schema, RLS, grants, RPCs). **Do not edit casually — the live database depends on them.** |
| `*.md` | Project docs (see “Other docs” below). |

> **Important:** `app.js` is loaded as a **classic, non-module** script (`<script src="app.js" defer>`). The HTML uses hundreds of inline handlers like `onclick="showDetail('x')"`, which require the functions to be **global**. Do not convert `app.js` to an ES module or wrap it in a closure without also rewiring every inline handler.

## Run it locally
It's a static site, so any local web server works. From the project folder:

```bash
# Option A (Python)
python -m http.server 8080
# then open http://localhost:8080/

# Option B (Node)
npx serve
```

Notes:
- The app talks to the **live** Supabase backend over the internet, so data and sign-in work locally.
- The app is served from the site root (`/`) both locally and in production, so the service worker and offline caching work on `localhost` too. While developing, use a private window or DevTools → Application → "Update on reload" so the service worker doesn't serve you stale files.

## Deploy it
The app is hosted on **GitHub Pages** from the `main` branch, on the custom domain **bachoi.app** (see `CNAME`), served at the root (`/`).

1. Merge the change into `main` and push. Pushing `main` deploys the site; GitHub Pages publishes within a minute or two.
2. Every deploy that changes the app should **bump the `SHELL_CACHE` version string in `sw.js`** (e.g. `biahoi-shell-v57` → `v58`) and `APP_VERSION` in `app.js`. Without the `sw.js` change, installed copies never pick up the new version.
3. After it publishes, installed copies show "A new version is ready" with a Refresh button. In a normal browser tab, a refresh loads the new version.

## The backend (Supabase)
- Auth is email + password. User records live in the `profiles` table; roles are `newcomer`, `active`, `admin`.
- Data lives in Postgres tables (spots, reviews, photos, follows, check-ins, etc.) — all protected by **Row-Level Security (RLS)**.
- Photos live in a Storage bucket named **`spot-photos`** (avatars live under an `avatars/` path in the same bucket). Uploads are compressed in the browser before storing.
- The Supabase **URL and publishable key** (`sb_publishable_...`) are near the top of `app.js`. The publishable key is meant to be public; security is enforced by RLS, not by hiding the key. It is sent in the `apikey` header only, never as a Bearer token.
- The `*.sql` files are the setup scripts, run once each in the Supabase SQL editor. See `ARCHITECTURE.md` for the full table + RPC list.

## Other docs
- **`ARCHITECTURE.md`** — how the code and backend are structured; conventions and gotchas; a suggested modernization path.
- **`REFACTOR-BRIEF.md`** — the brief used to clean up the codebase (single source of truth, CSS/JS split out).
- **`SPEC-social-and-archive.md`** — the design spec for the social layer and the “living archive” features.
- **`STATUS-AND-ROADMAP.md`** — where the project is and what’s planned next.
- **`CHANGELOG.md`** — history of changes, newest first.

## Housekeeping conventions
- Edit with care: this is a live app used by real people. Prefer small, tested changes.
- Bump the `sw.js` cache version on every deploy.
- New Supabase tables need **both** RLS policies **and** `grant`s.
- Test in a private/incognito browser tab (clean cache) before deploying.
