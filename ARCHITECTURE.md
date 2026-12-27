# Bác Hơi — Architecture

Technical companion to `README.md`. Written for a developer inheriting the project. It explains how the front end is organised, how the Supabase backend is shaped, the conventions to respect, the known gotchas, and a sensible path to modernise if you want to.

---

## 1. Big picture
A single-page, no-build, vanilla-JS PWA. `index.html` loads Leaflet + the Supabase client (CDN), `styles.css`, and `app.js`. On load, `app.js` connects to Supabase, pulls all spots (+ nested reviews and photos) into memory, renders the Leaflet map and the sidebar list, and wires up the UI. Everything after that is client-side rendering driven by in-memory state and Supabase reads/writes.

There is no router and no component framework. UI is rendered by functions that set `innerHTML` on a few containers (mainly `#sidebarBody`) and by Leaflet for the map.

## 2. Front-end state (globals in `app.js`)
- `spots` — array of all spots, each with nested `reviews` and `photos`. The master client-side dataset.
- `cur` — the current signed-in user (their `profiles` row + email), or `null`.
- `profilesCache` — id → profile, populated as needed (reviewers, spot creators, leaderboard, feed authors).
- `map`, `cluster` — the Leaflet map and marker cluster group.
- `window._following` — a `Set` of user ids the current user follows (lazy-loaded via `ensureFollowing()`).
- `window._feedTab` (`'everyone'|'following'`), `window._lbScope` (`'all'|'following'`), `window._showGhosts` (bool, persisted in `localStorage`), `window._addDraftCoords`, `_peekSpotId`, `_navSig`, etc. — small pieces of view state.

Data mapping: DB rows are converted to client shape by `dbToSpot()` and `dbToReview()` (snake_case columns → camelCase fields). When adding a DB column you must add it to `dbToSpot`/`dbToReview` to use it on the client.

## 3. How the UI is organised
`app.js` is one file, organised by feature (look for the section-header comments). The rough map of features → functions:
- **Map:** `drawMarkers`, `visibleSpots`, `pinIcon`, `ghostIcon`, `highlightMarker`.
- **List / feed:** `renderList`, `showWhatsNew` (the “Latest” feed with Everyone/Following toggle), `followSuggestHTML`.
- **Spot detail / peek:** `showDetail`, `peekDetail`, `toggleMore`, `spotMoreMenu`.
- **Add / edit spot:** `startAdd`, `startPinDrop`, `confirmPinDrop`, `renderAddForm`, `saveSpot`.
- **Reviews:** `reviewFormHTML`, `submitReview`, `saveReviewEdit`, `sortedReviews`, `voteHelpful`, replies.
- **Photos:** `uploadPhoto`, `proceedUpload`, `compressImage` (client-side compression), `viewPhoto`, `likePhoto`.
- **Social:** `showProfile`, `toggleFollow`, `ensureFollowing`, `editBio`, `editTopSpots`, `showLeaderboard` (with All/Following scope).
- **Archive:** `checkIn`, `checkinAgo`, at-risk flagging (via report reason), `applyStatus`/`applyAtRisk`, `showLostSpots`, ghost pins.
- **Badges / quests:** `badgesFor`, `badgeProgressList`, `showQuests`, `checkBadges`, `showBadgeToast`, monthly awards.
- **Auth:** `authModal`, `doSignup`, `doLogin`, `logout`, `nameIssue` (unique display names).
- **Admin:** the admin panel, `setStatus`, moderation, backups.
- **Menus / chrome:** header (shuffle = `surpriseSpot`, avatar opens the menu), the push-over menu (`openDrawer`, `renderDrawer`, `drawerGo`: Dark mode and, for admins, Admin at the top, then You / Explore / Bác Hơi / Settings sections that fold open and shut, `toggleMenuSec`, remembered on the device), the Settings screens `showAppearance` and `showPrivacyAccount`, `showAbout`, `showPrivacy`, `showTerms`, `showWelcomeGate`.
- **Tab bar (phones):** `fiNav`, `setTabActive`, `fiBusy` (shrinks while the map or a list moves), `updateLatestDot`, `saveFly` (the Save arc).
- **Search tab:** `openSearchTab`, `searchExtrasHTML` (chips, recent searches), Places (`placesSchedule`, `photonPlaces` shared with the add form's "Where is it?", `nominatimPlaces` on Enter only), `placePick` (nearest spots to a place).
- **Search on the map (desktop, side panel hidden):** `msPaint` and friends. `#msBox` mirrors the panel's `#searchBox` (`msInput` fills it and runs `onSearch`; `msSync` copies it back), so the spots come from `visibleSpots` and `listOrder` (the list's own order), Places from the same `placesSchedule`, and a map link from `searchLinkGo`. With nothing typed, a picked place (`_placeOrigin`, the panel's "Nearest to") shows by name in the box (`msPlaced`); its x, Escape or `placeClear` remove pin, name and "Nearest to" together. Near me there is the same `nearMe`, drawn by `msNearPaint` from `nearUI`. `openSidebar` brings a hidden desktop panel back, so whatever opens in it (a spot, a form, a menu screen) is seen.
- **Not on Bác Hơi yet:** Places marks bars, pubs, beer gardens, restaurants and cafes from OpenStreetMap (`venue`, from `VENUE_TYPES`). `placesKeep` leaves out any that may already be ours (`venueKnown`: a spot within about 50 m, `spotMatches`, or for a name of only general words one of ours close by on the same street), and Search lists the rest under their own heading. Picking one (`venuePick`) moves the map and shows its pin with one card (`npShow`, `#npCard`); "Add it" goes through `shareGo`, the same way as a map link. Add a spot's "Where is it?" and Drop a pin don't use this.
- **Near me:** `nearMe`, `nearStart`, `nearOff`, `nearCircle`, `nearRefresh` (chip count, closest-spot card). Nothing is hidden: spots beyond the circle fade and lists sort by distance.
- **Places map (zoomed out):** `plRender` from `drawMarkers` (below zoom 12 the spots give way to gold count circles: whole provinces below zoom 9, places from 9 to 11, dashed "+" circles for northern provinces and Hanoi areas with no spots; tapping zooms in, `plZoomTo`), `plOutlines` (Hanoi's 12 old districts at city zoom, from `data/hanoi-districts-2024.json`, shared with `oldDistrictAt`), `plCardSync` (the "47 in Hanoi, 4 across the north" card), `passportHTML` (Hanoi's 12 areas, then every other place), `districtVisits` / `urbanVisited` (your own check-ins plus reviews: the count behind the two area badges) and `placeVisits`, `showDistrictStamp` (the New place stamp; badge popups wait for it), `distSuggestion` (the Try somewhere new card, Hanoi areas).
- **Districts view (the layers button, top right):** `_distOn` (saved as `bhLayer`), `toggleDistricts` / `setDistricts`, `markLayersBtn` (gold with a "Districts" label and `aria-pressed` while on). While on, `plLevel()` is `'dist'` (or `'distprov'` below zoom 9, where Hanoi folds into one circle, `distZoomHanoi`) and `distRender` draws Hanoi's 12 districts as outlined, tinted count pins (dashed when empty), plus the place circles and dashed northern provinces beyond. Everything is keyed by `distKeyOf` (`a:<area>`, `i:<place id>`, `p:<province>`); `distStats` counts per key. Tapping one opens `openDistSheet` (`navPush('dist:<key>')`): its spot count, `distShowPick` (signed in: the nearest spot you haven't tried), `distSeeAll` (the list filtered to that place; `_distFocus` shows its spots on the map) and `distAddFirst`.
- **Joining:** `showWelcomeGate` / `acceptWelcome('signup' | true | nothing)` (first visit: Create a free account or Look around first, either confirming 18+; shared links keep the short card), `openJoin` (the header's Join free, the menu), `authModal` ("Have an account? Sign in" at the top, the friend line when `bhRefCode` is set; new members start as Newcomer), `joinPrompt(kind, spotId)` (the one card for signed-out Add, Save, Check in, Rate, review and photo taps) and `joinGo`, which store where to return in `bhResume` (localStorage, 12 hours, so an email confirmation tab can use it); `afterSignInGo` runs `joinResumeRun`. The menu's Invite friends (`inviteFriends`) opens `showInvite` signed in (the invite link from `inviteUrl(ensureReferralCode())`, its QR code, `shareInvite`, `copyInviteLink`; the plain link if no code can be made) and `openShare`, the plain share card, signed out.
- **Places:** `_plRows` (from the `places` table: approved places, plus your own pending ones), `placeOf` / `spotProvince` / `spotWhere` (a spot's place and province, and how lists label it), the Where filter (`_where`, `whereMatches`, `whereChipHTML` on every list, `openWherePicker`, `wpApply`), the Place field in the add and edit form (`placeFieldHTML`, `plGuess` from the pin's address or the nearest known place, `placeChangeOpen`, `placeForSave`, which adds a new name as a pending place), and the admin New places tab (`adminPlacesHTML`). Spots keep the old `district` column in step for the badges, the passport and the Districts view.
- **Games (table games):** `openGames` (the list, `navPush('games')`), `openGame` (a game's page, `navPush('game:<i>')`; Back returns to the list), `GAMES` (words, chips and diagrams drawn as inline SVG by the `gm*` helpers), `openForfeit` / `FORFEITS` (the forfeit sheet; `forfeitRateSpot` decides whether "Rate it now" shows). `modalGo(fn)` closes a modal and drops its history entry before opening another view.
- **Helpers:** `esc`, `byId`, `spotAvg`, `revAvg`, `dist`, `timeAgo`, `isOpen`, `showToast`, `modal`/`closeModal`.

## 4. Navigation / back-button model
Mobile back-button support is handled manually with the History API. Each time the user opens a level (peek, detail, panel, modal) the code calls `navPush('<signature>')`, which pushes one history entry keyed by a signature string. A single `popstate` handler closes the current level. `bhBack()` is the in-app back link. If you add a new full-screen view, give it a `navPush('...')` on open so Back works. The menu pushes `drawer`; its items run through `drawerGo(fn)`, which drops that entry first so the view they open keeps its own.

**Swipe to close (phones).** `setupSwipe` makes the bottom sheet follow a finger dragged down (from its top, or from content scrolled to the top); past the threshold or on a flick, `sheetSwipeClose` runs what the close button runs (`collapseToPeek`, `closeSpotSheet` or `closeSheet`), so history stays as it is for a tap. `setupDrawerSwipe` does the same for the menu with a swipe right (`closeDrawer`). `setupPtrGuard` keeps `html.no-ptr` on while anything is open over the map (`overlayOpen`), which turns off pull-to-refresh. A new overlay that isn't the sheet, the menu or `#modal` should be added to `overlayOpen`.

## 5. Roles and progression
Roles: `newcomer` → `active` → `admin`.
- Newcomers have a review character limit; writing **2 reviews** auto-promotes them to `active` (`questComplete` / `checkAndUpgrade`). An invite code (`ACTIVE_CODE`) can also grant `active`.
- Admin is granted only by an existing admin (there is deliberately no admin invite code in the client).

## 6. Backend (Supabase)
**Project:** a single Supabase project (Postgres + Auth + Storage). URL + publishable key (`sb_publishable_...`, sent in the `apikey` header only) are near the top of `app.js`. Signed out, requests run as the `anon` role; signed in, the person's own session token goes in `Authorization`.

**Tables (all with RLS):** `spots`, `reviews`, `review_replies`, `profiles`, `photos`, `photo_likes`, `follows`, `check_ins`, `announcements`, `app_settings`, `monthly_awards`, `notifications`.

**Storage:** bucket `spot-photos` (also holds `avatars/`). Recommended bucket settings: a ~2 MB file-size limit and image-only MIME types, as a server-side backstop behind the client compression.

**RPCs / functions / triggers:**
- `add_report(...)` — lets any signed-in user file a report (RLS-safe).
- `toggle_helpful(...)` — toggles a helpful vote on a review (`helpful` is a `text[]`).
- `crown_monthly_winners(period)` — monthly awards (Reviewer / Explorer / Photo of the Month); scheduled via `pg_cron`.
- `bump_spot_checkin` — trigger on `check_ins` that updates `spots.last_checkin_at`.
- Notification triggers create rows in `notifications` for helpful votes, photo likes, replies, verification, new follower.

**Setup scripts:** the `*.sql` files are each run once in the Supabase SQL editor. Roughly: `supabase_setup.sql` (core), `photos_setup.sql`, `photo_likes_setup.sql`, `badges_setup.sql`, `announcements_setup.sql`, `settings_setup.sql`, `reports_rpc_setup.sql`, `helpful_votes_rpc_setup.sql`, `review_replies_setup.sql`, `reviews_created_at.sql`, `monthly_awards_setup.sql`, `notifications_setup.sql`, `unique_usernames_setup.sql`, `phase1_social_setup.sql` (follows + profile columns), `phase2_archive_setup.sql` (check-ins + freshness/closure columns + trigger).

**Golden rule:** every new table needs **both** RLS policies **and** `grant`s to `anon`/`authenticated`, or reads/writes silently fail.

## 7. Conventions & gotchas (please respect)
- **Global functions.** `app.js` must stay a classic script; inline `onclick` handlers depend on globals. (See README.)
- **Service worker versioning.** Bump `SHELL_CACHE` in `sw.js` on every deploy, or users get stale files.
- **`dbToSpot` mapping.** New spot columns must be added there to reach the client.
- **Badge thresholds live in three places** — `badgesFor()`, `badgeProgressList()`, and `showQuests()` — keep them in sync, or the descriptions and progress bars disagree.
- **Image uploads are compressed client-side** (`compressImage`, ~1280px / iterative quality to stay under ~900 KB; avatars ~400px). This is the main control on storage + bandwidth cost — keep it.
- **Three sizes per photo.** Each upload also stores a ~800px medium size at `medium/` and a ~400px thumbnail at `thumbs/` next to the photo (`s123/medium/abc.jpg`, `s123/thumbs/abc.jpg`), all cached for a year. The spot sheet's top photos and the spot page cover use medium; lists, map cards, the gallery strip, admin and the rest of the public pages use the thumbnail (`photoSrc()`); only the full-screen viewer loads the large one. A missing size falls back to the next: medium, thumbnail, large. The page build checks each size with a HEAD request; share previews (`og:image`) keep the large one.
- **`helpful` is a Postgres `text[]`,** not JSON — array operators, not JSON operators.
- **Start-up can end after the splash has gone** (slow data, the splash gives up after 4.5 s). Its last steps check first: the list is redrawn only while the list or start-up's skeleton shows (`startupMayRedraw`), and fitting the map, the announcement and reopening a saved draft wait until nothing has been opened (`startupUntouched`). Anything that runs late at start-up should do the same. Before the spots are in (`spotsLoaded`, `spotsReady`), a map link pasted in Search shows "Opening the link…" in place of the skeleton and waits for them, and the list keeps the skeleton rather than "No spots".
- **Encoding:** files are UTF-8 and contain Vietnamese diacritics. On Windows tooling, always read/write as UTF-8 (PowerShell’s default `Get-Content` can mangle them).
- **Deploy base path** is the site root (`/`) on the custom domain `bachoi.app`. The service worker caches absolute paths from the root, so offline caching works the same on `localhost` as on the live site.

## 7a. Public pages (SEO)
Besides the app, every spot has its own static page at `/spot/<slug>/`, every province and place with spots one at `/place/<province>/` and `/place/<province>/<place>/` (with a breadcrumb: Bia hơi map › Northern Vietnam › Hải Phòng › Cát Bà), plus `/spots/` (by province and place) and two guides under `/guide/`. The old `/area/<slug>/` addresses are small redirect pages (canonical and meta refresh) to the matching `/place/` page, and `/area/outside-hanoi/` to `/spots/`. `scripts/build-pages.mjs` builds them (and `sitemap.xml`) from public data, read with the same public key as the app and nothing a signed-out visitor can't already see. `.github/workflows/build-pages.yml` runs it every night at about 02:00 Hanoi time and commits to `main` only when something changed, so **`git pull` before working on `main`**. Preview a build without touching the repo: `node scripts/build-pages.mjs --out <folder>`, then serve that folder.

- `data/slugs.json` maps spot ids to slugs. A slug is given once (nickname, else sign name, unaccented) and never changes, even if the spot is renamed; a deleted spot's page goes but its slug stays reserved.
- The pages are plain HTML with `assets/pages.css` and a small `assets/pages.js` (Open now, today's hours, "2 days ago" and Share, worked out on the reader's phone in Hanoi time).
- Spot pages have a small map in the Where card. The build copies the tile settings from the one tile block in `app.js` (`cartoTiles`, `TILE_OPTS`, `CARTO_ATTR`, `BASEMAPS`), and `assets/pages.css` repeats the two dark-tile filters from `styles.css`: change them together. `pages.js` loads Leaflet from the same URL as the app, after the page has loaded and only when the map nears the screen. A link covers the map, so it never takes over page scrolling, and a bar under the map ("Open in the map", or "See it on the map" when there's no map) is the link people read.
- The map pins are the app's own: `pages.js` builds the same markup as `pinIcon()` in `app.js`, and both load `assets/map-pins.css`, so a pin looks the same everywhere. The pages' icon sheet is hidden by size, like the app's, never with `display:none`: the icons clip their fill, and a `display:none` sheet draws them unclipped.
- The service worker never caches `/spot/`, `/place/`, `/area/`, `/spots/` or `/guide/`.
- In the app, Share on a spot uses the spot's page link once `data/slugs.json` has it; `?spot=ID` links keep working. `/?place=<province>` and `/?place=<province>/<place>` (from the place pages) open the map on that province or place, as does the older `/?area=<slug>` (for this visit only).
- The rating and review rules on the pages mirror `countedReviews`, `scoredReviews` and `spotAvg` in `app.js`; change them together.

## 7b. Table sticker addresses
`/s/` and `/s/gold/`, `/s/cream/`, `/s/green/` are the addresses behind the table stickers' QR codes. Each is a tiny page (`s/<code>/index.html`, identical apart from `CODE`) that shows the first moment of the splash (its colour and bubbles, no text), loads the same Cloudflare Web Analytics beacon as the app, and opens the app with `location.replace('/')` once the beacon's page view has gone (it watches the beacon's request finish, or its `sendBeacon`), or after 1.5 s at most, or at once if the beacon is blocked. So each sticker shows in Cloudflare as its own path, Back never returns to it, and the address bar ends at `bachoi.app/`.

- `/s/gold` (no slash) gets GitHub Pages' 301 to `/s/gold/`. Capitals (`/S/GOLD`) and unknown codes (`/s/xyz`) reach `404.html`, whose first script sends them on to the right page (`/s/` for an unknown code).
- The beacon only loads on `bachoi.app` (a `location.hostname` check, as in `index.html`), so local copies and tests are never counted; there the page opens the app at once. A test that needs the counter opens the page as `https://bachoi.app` pointed at the local copy, with the counter stubbed.
- The pages are `noindex`, never in the sitemap, and not blocked in `robots.txt` (so the `noindex` can be read).
- The service worker never caches them and always fetches them from the network; offline it opens the app.
- A new sticker: copy `s/gold/` to `s/<code>/`, change `CODE`, and add the code to the list in `404.html`.

## 8. Capacity notes
On the Supabase free tier the practical limits are **photo storage (1 GB)** and **monthly egress (5 GB)** — not the database (text data is tiny). Client-side image compression and the thumbnails are what keep both in check. Storage photos are served through Supabase's CDN, which counts as **Cached Egress** (its own 5 GB a month). See `STATUS-AND-ROADMAP.md` for the plan to move to a paid tier + custom domain + Cloudflare when traffic grows.

## 9. If you want to modernise it
The current buildless, single-file setup is deliberate — it keeps deployment to “upload static files”. If you want a more conventional structure, a low-risk path:
1. Introduce a bundler (e.g. **Vite** or **esbuild**). This removes the “functions must be global / load order matters” constraint, so you can safely split code into ES modules.
2. Split `app.js` along the feature boundaries in section 3 (map, spots, reviews, social, archive, badges, auth, admin, ui-helpers).
3. Replace inline `onclick="..."` handlers with `addEventListener` wiring as you modularise (this is the main mechanical task).
4. Consider TypeScript for the data shapes (`Spot`, `Review`, `Profile`) — they’re well-defined via `dbToSpot`/`dbToReview`.
5. Keep the Supabase schema and RLS as-is; they are independent of the front-end structure.
6. Add automated backups and move off the free tier before/at wider launch (see roadmap).

None of this is required — the app is fully functional as-is. Modularise only if a human team will be actively developing it.
