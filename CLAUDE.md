# CLAUDE.md

Guidance for Claude Code (and anyone else) working on **Bác Hơi**, a crowdsourced map of bia hơi spots across Vietnam, live at https://bachoi.app. It is a small, community-run app used by real people, so prefer small, tested changes.

See `README.md` (start here) and `ARCHITECTURE.md` (how the code and backend fit together) for more depth.

## Stack

- **Vanilla JavaScript, no framework, no build step.** Plain static files served as-is.
- `index.html` (single page shell), `styles.css` (all styles), `app.js` (all app code, ~10k lines, organised by feature section headers), `sw.js` (service worker), `manifest.json` (PWA).
- **Leaflet** for the map (CDN) with CARTO basemap tiles.
- **Supabase** (Postgres + Auth + Storage) via the Supabase JS client (CDN). Email + password auth, Row-Level Security on every table.
- **Cloudflare** Turnstile (captcha on sign-in and sign-up) and Cloudflare Web Analytics.
- **Hosting:** GitHub Pages from the `main` branch, custom domain `bachoi.app` (see `CNAME`), served at `/`.

## Run and test locally

```bash
python -m http.server 8080
# open http://localhost:8080/
```

- `node --check app.js` is the quick syntax check. Run it after every edit to `app.js`.
- There is no automated test suite. Test by hand in the browser: click through the feature you changed on a phone-sized viewport (375px) and on desktop, in **both light and dark mode**, and with Animations on and off where motion is involved.
- The local site talks to the **live** Supabase backend, so data and sign-in are real. Be careful with writes (use a test account, clean up test spots/reviews).
- Use a private/incognito window, or DevTools > Application > "Update on reload", so the service worker doesn't serve you stale files while developing.
- Playwright scripts have been used for one-off verification in the past; they are not part of the repo.
- **Test text boxes with real key presses**, one at a time (`page.keyboard.press` / `type`), including spaces at the start, middle and end, not only with `fill()` or by setting the value. `fill()` sets the whole text at once, so it misses a box that rewrites itself while someone types (v0.50.2: the map's Search box dropped a space typed at the end).
- **Never count local visits or tests in Cloudflare Web Analytics.** The counter only runs on `bachoi.app`: `index.html` and the sticker pages in `s/` add it only when `location.hostname` is `bachoi.app`, so a local copy never loads it. Keep that check on any page that gets the counter. Automated tests must still block or stub every request to `cloudflareinsights.com`. A test that needs the counter (the sticker pages) opens the pages as `https://bachoi.app`, pointed at the local copy, with the counter stubbed. It must never use the real site or the real counter.
- **Never download real photos in automated runs.** Every automated test, screenshot and Lighthouse run must block or stub image requests to Supabase Storage (`**/storage/v1/object/**`), routing them to a local placeholder image. Photos count against Supabase's egress quota (we went over the free 5 GB in December 2026). To know a photo's size, use a HEAD request (headers only), never a GET.

## Branch workflow

1. Branch off `main`: `feature/...`, `fix/...`, `chore/...` or `docs/...`.
2. Make the change, test it locally (see above).
3. Merge into `main` (fast-forward; history is linear, no merge commits) and push. Pushing `main` deploys the site.
4. Push the feature branch too, so it exists on GitHub.

Commit messages: an imperative, plain-English subject that says what changes for the user ("Show sign-in errors inline instead of in alert popups"), then a short body with bullets when there is more to say. When a commit carries a version bump, end the body with a line like `- v0.27.1, service worker cache v123.`

## Releases and deploys

Every release that changes the app needs **both** of these, together:

- `APP_VERSION` near the top of `app.js` (shown at the foot of the menu). SemVer while pre-launch: patch (`0.27.0 -> 0.27.1`) for fixes and tweaks, minor (`0.27.x -> 0.28.0`) for new features. `1.0.0` is reserved for the public launch.
- `SHELL_CACHE` in `sw.js` (`biahoi-shell-vNNN`), bumped by one.

**Bump once per batch.** When a piece of work spans several commits, leave both values alone in the earlier commits and bump them only in the batch's last commit.

Also add an entry to `CHANGELOG.md` (newest first, one heading per version).

Deploying is just pushing `main`. GitHub Pages publishes within a minute or two. If a Pages deploy hangs: repo Settings > Environments > github-pages, cancel the stuck run and re-run it (or push a trivial commit). After it's live, open the site; installed copies show "A new version is ready" with a Refresh button.

If a release needs a database change, the SQL is run by hand in the Supabase SQL editor **before** pushing the client code that depends on it. SQL files are deliberately not in the repo (see "Public repo" below).

## Coding conventions

- **`app.js` must stay a classic, non-module script** (`<script src="app.js" defer>`). The HTML and generated markup use hundreds of inline `onclick="fn(...)"` handlers that need global functions. Don't convert it to an ES module or wrap it in a closure.
- **Escape everything stored that goes into HTML** with `esc()`. Photo and avatar URLs must point at the app's own Supabase storage. Never build markup from stored values unescaped.
- **DB rows map to client objects in `dbToSpot()` / `dbToReview()`** (snake_case to camelCase). A new column must be added there to reach the UI.
- **Badges come from one list.** Each entry in `BADGES` has its `goal` and Quests section (`sec`); `badgeCounts(uid)` works out the number behind each one, and `badgesFor`, `badgeProgressList`, the Quests screen and the Help badge list all read from those two. There are 40 badges; never hard-code the total. Badge IDs are saved on profiles, so a renamed badge keeps its ID, and the database keeps its own list of valid IDs that must match `BADGES` (a new badge needs a database change too). Counts based on private data (check-ins, lists, closure credits) are `null` when they can't be read, and `null` never earns or removes a badge.
- **New full-screen views call `navPush('<signature>')` on open** so the phone's Back button closes them (see ARCHITECTURE.md, navigation model).
- **Design tokens** live in `:root` in `styles.css` (radii `--r-*`, shadows `--sh-*`, borders `--line*`, motion `--ease`/`--t-*`, skeleton `--sk*`). Use them instead of one-off values, and check every colour in dark mode.
- **Motion** respects the Animations setting (Follow system / On / Off), applied as a class on `<html>` before first paint, plus one global reduced-motion guard. The splash is the one exception and always animates.
- **Image uploads are compressed in the browser** (`compressImage`, ~1280px and under ~900 KB; avatars ~400px). This is the main control on storage and bandwidth cost. Keep it.
- **Photos come in three sizes** (see PHOTO SIZES in `app.js`), in folders next to the large one: `s123/abc.jpg` (~1280px, the full-screen photo viewer only), `s123/medium/abc.jpg` (~800px, the spot sheet's top photos and the spot page cover) and `s123/thumbs/abc.jpg` (~400px, everywhere else). New photo markup must use `photoSrc()`, never the photo's `url` directly. Deleting a photo removes all three (`photoPaths()`).
- **Encoding:** files are UTF-8 with Vietnamese diacritics (Bác Hơi, Hết bia, Một Hai Ba Dô). On Windows, edit with the file tools, not PowerShell `Get-Content`/`Set-Content`, which can mangle them.
- **Prettier-style formatting** in `app.js` (2-space indent, single quotes, semicolons).

## User-facing copy

- **Never use em dashes (—) in user-facing copy.** Use a comma, colon, full stop or parentheses instead. This covers anything a visitor can see: UI text, toasts, Help, About, Privacy, Terms, page titles, meta tags and structured data.
- Plain, friendly, short sentences. Say "Area", not "District".
- The app is framed as Vietnam-wide, born in Hanoi. The welcome card says "Vietnam's bia hơi map, born in Hanoi"; the splash screen keeps the short "Your bia hơi map". Keep "Vietnam" in the page title, meta description, share previews and manifest: they rank on Google.
- Areas: Hanoi's 12 old urban districts, plus "Outer Hanoi" (inside Hanoi, outside those 12) and "Outside Hanoi" (any other province). Only the 12 count toward the area badges and the areas-explored tracker.
- Keep Vietnamese terms with their diacritics.

## Known gotchas

- **Service worker cache.** If `SHELL_CACHE` in `sw.js` isn't bumped, the browser sees a byte-identical `sw.js`, no new worker installs, and installed users keep running old files. How updates work now:
  - A new worker installs and precaches with `{cache: 'reload'}` (bypasses the browser's HTTP cache, which GitHub Pages sets to ~10 minutes), then **waits**.
  - The app shows "A new version is ready" with a Refresh button; Refresh sends `SKIP_WAITING` and reloads once. Nothing reloads without a tap. The app checks for updates whenever it comes back into view.
  - Same-origin GETs are network-first with `{cache: 'no-cache'}`, falling back to the cache offline. Responses are cloned *before* being returned (cloning later caused "body is already used").
  - Supabase requests are never intercepted. CDN assets (Leaflet, fonts) are cache-first in a separate `CDN_CACHE`.
  - If you add a new file the shell needs, add it to `SHELL_URLS` in `sw.js`.
- **Every new Supabase table needs RLS policies *and* grants**, or reads/writes fail silently.
- **The database has the final say** on rules like one review per person per spot, check-in distance and timing, and name rules. The client mirrors those rules for a nicer message, but must handle the database refusing (show a readable message, don't assume success).
- **`helpful` on reviews is a Postgres `text[]`,** not JSON.
- **Hết bia** ("out of beer") flags expire at the first 6am Hanoi time after they were set, worked out from the timestamp. There is no overnight job.
- The **seating** column still exists in the database and the admin CSV, but it's no longer shown or sent by the form. Leave stored values alone.
- Mobile layout uses `dvh` with a `vh` fallback so menus stop above the bottom bar.

## Public repo: keep it clean

This repository is public. Never commit:

- Secrets, passwords, service-role keys, or personal details (names, emails) of the maintainer or users. The Supabase URL, publishable key and other browser keys in `app.js` are public by design; security comes from RLS, not from hiding them.
- `*.sql` files, user data backups (`APP BACKUPS/`), internal planning docs (`*.docx`, `PROGRESS-CHECKLIST.md`, specs, roadmaps) or the private review in `docs/`. These are all listed in `.gitignore`; check `git status` before committing and never force-add them.
- Details of how the database is secured (policies, functions, admin setup) in commit messages, the changelog or docs. Describe the user-facing effect instead.

## Other docs

- `CHANGELOG.md`: history of changes, newest first.
- `README.md`, `ARCHITECTURE.md`: overview and internals.
- `LICENSE`: proprietary, all rights reserved.
