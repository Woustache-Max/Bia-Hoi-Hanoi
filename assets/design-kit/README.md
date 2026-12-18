# Bác Hơi design kit (icon set v1 + badge art)

Made in claude.ai on 17 Dec 2026 and approved by the maintainer.

Use it in the redesign's icons stage and badges stage. Nothing here is secret, so it is fine in the public repo
(suggested place: `assets/icons/` and `assets/badges/`). Open `preview.html` in a browser to see everything.

## What's inside

- `icons/`: 103 icons as separate SVGs, plus `sprite.svg` (all of them as `<symbol id="bh-NAME">`), `icon-map.json`
  (which emoji each one replaces) and the Phosphor licence.
- `badges/`: the 40 badges plus Hall of Fame, each as `ID.svg` (earned) and `ID-locked.svg`, with `badges.json` (section,
  rim, picture) and `colours.json` (enamel and rim colours). File names are the `id`s in `BADGES` in app.js;
  `hall_of_fame` is the special unlock.
- `css/reward-moments.css`: the seven reward animations.
- `source/`: the Python that drew all of it, to change or redraw later.
- `preview.html`: every icon and badge on one page.

## Icons

- Line colour is `currentColor`, so icons follow the text colour (light and dark mode just work).
- A few icons cut a gap with the background colour (for example the Hết bia slash). That uses
  `var(--bh-surface, #fff)`: set `--bh-surface` to the card or page colour in dark mode.
- "The pour": icons that could hold a drink have a gold beer. `NAME.svg` is half full; `NAME-full.svg` (or
  `#bh-NAME-full`) is filled to the top.
- **State rule.** An icon with an on/off state shows **half full when not done or not chosen** and **full when done**:
  Verified (half seal = unverified, `verified-cut` on the Verified chip), Save, Like, Helpful, Check in (full once
  you've checked in), the active tab. Hết bia is the reverse: `hetbia-report` (full glass) = beer available,
  `hetbia` (drained, with the slash) = finished. Pure action and navigation icons (Directions, Add, Share, Close,
  More, Search) stay as they are.
- **Half means half by area.** Every half icon holds 50% of its shape by area, not 50% of its height (which reads as
  nearly empty on shapes that narrow at the top). The levels are in `source/half-levels.json`.
- **Beer colour follows the background.** Gold on neutral surfaces (cards, pages, the neutral rating pill). On gold
  buttons and coloured chips, draw the beer light cream so the fill level still shows. The beer reads three CSS custom
  properties, which reach inside `<use>`: `--bh-beer` (default `#f5b301`), `--bh-beer-edge` (default `#d99400`) and
  `--bh-bubble` (default `#fff3c4`). The app uses `#fff4d6`, `#c98a00` and `#f2c94c` on gold and coloured backgrounds.
  The Verified chip keeps a gold seal so its cut-out tick reads against the chip in light and dark.
- Lines never hold beer (arrows, close, menu, lists): those have no `-full` version.
- Inline use, best for colour and animation: `<svg class="ic"><use href="#bh-save"/></svg>` with `sprite.svg` pasted once
  into index.html. Size with CSS (`.ic{width:20px;height:20px}`).
- Card-game suits stay plain text characters. Empty states use the same icons, large.

### Special rules

- **Rating**: the score sits next to `glass` ("4.5" then the glass).
- **Hết bia**: `hetbia-report` (full glass) is the report button; when tapped it drains (reward CSS `is-drain`) and becomes
  `hetbia` (drained, with the slash), which is also the status icon.
- **Leaderboard**: `gold`, `silver`, `bronze` numbered caps replace the medal emoji.
- **Titles**: Grand Uncle / Auntie uses `tap`. Bia Hơi King / Queen uses `crown` (default) or `crown-glass`: the title
  holder picks one in Profile → Edit (only they see the picker), it is saved on their profile, shows everywhere the
  title does, and is cleared if they lose the title.
- **Choices**: Admin = `admin` (shield with star), Featured = `featured` (star), What's new = `whatsnew` (gift),
  Open now = `opennow` (open door), Local favourite and nicknames = `nonla`.

### Emoji → icon map

| Icon | Replaces | Used for | Full | Source |
|---|---|---|---|---|
| `glass` | 🍺 | Brand, rating score, "Beer's back" | yes | custom |
| `pin` | 🍺 📍 | Map pins and "a spot" | yes | custom |
| `checkin` | 🍺 | Check in, check-in history | yes | custom |
| `hetbia-report` | 🚫 | The report button. Full glass; tapping drains it |  | custom |
| `hetbia` | 🚫 | Status once marked finished: drained, with the slash |  | custom |
| `stool` | 🪑 | Street seating, Plastic Stool Regular | yes | custom |
| `nonla` | new | Local favourite, nicknames | yes | custom |
| `candle` | 🕯️ | Closed spots, Lost spots, "Closed down" | yes | custom |
| `tap` | 🏮 | Grand Uncle / Auntie title | yes | custom |
| `cap` | 🎯 🏅 | Badges & Quests (bottle cap) | yes | custom |
| `gold` | 🥇 | Leaderboard 1st |  | custom |
| `silver` | 🥈 | Leaderboard 2nd |  | custom |
| `bronze` | 🥉 | Leaderboard 3rd |  | custom |
| `back` | ← | Back links |  | phosphor:caret-left |
| `next` | → | "View details", menu paths |  | phosphor:caret-right |
| `close` | ✕ | Close, clear |  | phosphor:x |
| `menu` | ☰ | Menu (until the drawer) |  | phosphor:list |
| `more` | ⋯ | More options |  | phosphor:dots-three |
| `search` | 🔍 🔎 | Search tab, no results | yes | phosphor:magnifying-glass |
| `random` | 🔀 | Random spot (header) |  | phosphor:shuffle |
| `filters` | ⚲ | Filters | yes | phosphor:sliders-horizontal |
| `latest` | ✨ | Latest tab | yes | phosphor:sparkle |
| `home` | 🏠 | Home | yes | phosphor:house |
| `down` | ▾ ▼ | Dropdowns |  | phosphor:caret-down |
| `up` | ↑ ▲ | Full details, scroll cue |  | phosphor:caret-up |
| `help` | ❓ | Help & FAQ | yes | phosphor:question |
| `settings` | ⚙ | Settings, admin Status | yes | phosphor:gear |
| `dark` | 🌙 | Dark mode on | yes | phosphor:moon |
| `light` | ☀️ | Light mode on | yes | phosphor:sun |
| `motion` | ✨ | Animations setting | yes | phosphor:film-strip |
| `signout` | text | Sign out |  | phosphor:sign-out |
| `locate` | 📡 | Use my location |  | phosphor:crosshair-simple |
| `nearme` | 📍 | Nearby tab, Near me | yes | phosphor:navigation-arrow |
| `directions` | 🧭 | Directions button on the spot page (not nearme: that is the Nearby tab) |  | phosphor:signpost |
| `addspot` | ➕ | Add spot | yes | phosphor:map-pin-plus |
| `movepin` | ↺ | Move pin |  | phosphor:arrows-out-cardinal |
| `droppin` | 📌 | Drag-the-pin hints |  | phosphor:hand-pointing |
| `areas` | 🗺️ | Areas, explorer | yes | phosphor:map-trifold |
| `hours` | 🕓 | Opening hours | yes | phosphor:clock |
| `lastcheckin` | 🕓 | Freshness, last checked in | yes | phosphor:clock-counter-clockwise |
| `opennow` | text | Open now filter | yes | phosphor:door-open |
| `price` | text | Price per glass | yes | phosphor:coins |
| `popular` | 🔥 | Popular this week | yes | phosphor:fire |
| `photos` | 📷 | Photos, add photo | yes | phosphor:camera |
| `gallery` | 📷 | Photo counter | yes | phosphor:images |
| `cover` | ★ ☆ | Set as cover | yes | phosphor:image |
| `featured` | ⭐ 🌟 | Featured lists | yes | phosphor:star |
| `topspots` | ★ | A profile's top spots |  | phosphor:list-numbers |
| `verified` | ✅ ✓ | Verify button; half seal = unverified | yes | phosphor:seal-check |
| `verified-cut` | ✅ | Verified chip: full seal, tick cut out |  | phosphor:seal-check (fill) + seal |
| `unverified` | ⚠ ✗ | Unverified chip | yes | phosphor:seal-question |
| `atrisk` | ⚠ | At risk, warnings | yes | phosphor:warning |
| `ghost` | 👻 | Ghost pins | yes | phosphor:ghost |
| `save` | 🔖 | Save, Saved tab | yes | phosphor:bookmark-simple |
| `share` | 📲 📤 | Share spot, list, invite | yes | phosphor:share-network |
| `link` | 🔗 | Copy link |  | phosphor:link |
| `edit` | ✎ ✏️ | Edit |  | phosphor:pencil-simple |
| `delete` | 🗑 | Delete forever | yes | phosphor:trash |
| `report` | ⚑ | Report, Reports tab | yes | phosphor:flag |
| `lists` | 📋 | Lists |  | phosphor:list-bullets |
| `addtolist` | ➕ | Add to list |  | phosphor:list-plus |
| `like` | ❤️ 🤍 | Like photo | yes | phosphor:heart |
| `helpful` | 👍 | Helpful vote | yes | phosphor:thumbs-up |
| `reply` | 💬 | Reply | yes | phosphor:chat-circle |
| `review` | ✍️ 📝 | Write a review, Reviews | yes | phosphor:note-pencil |
| `private` | 🔒 | Private list, sign-in walls | yes | phosphor:lock |
| `public` | 🌐 | Public list | yes | phosphor:globe |
| `confirm` | ✓ | Confirm, Dismiss |  | phosphor:check |
| `undo` | ↺ | Recalculate (admin) |  | phosphor:arrow-counter-clockwise |
| `install` | 📲 | Install Bác Hơi | yes | phosphor:device-mobile |
| `download` | ⬇ 📥 | Backup, export CSV |  | phosphor:download-simple |
| `profile` | 👤 | Profile, avatar placeholder | yes | phosphor:user |
| `community` | 👥 | Community, Users tab | yes | phosphor:users |
| `invite` | 👥 | Invite a friend | yes | phosphor:user-plus |
| `admin` | 👑 | Admin | yes | phosphor:shield-star |
| `bell` | 🔔 | Notifications | yes | phosphor:bell |
| `announce` | 📣 | Announcements | yes | phosphor:megaphone |
| `whatsnew` | ✨ 🎁 | What's new | yes | phosphor:gift |
| `key` | 🔑 | Password, account | yes | phosphor:key |
| `email` | 📧 📨 | Email | yes | phosphor:envelope |
| `age` | 🔞 | Age check | yes | phosphor:identification-card |
| `leaderboard` | 🏆 | Leaderboard | yes | phosphor:ranking |
| `awards` | 🏅 | Monthly awards | yes | phosphor:medal |
| `legend` | 🏆 🌟 | Hall of Fame, Legend | yes | phosphor:trophy |
| `prestige` | 🏛️ | Award prestige | yes | phosphor:bank |
| `celebrate` | 🎉 | Unlocked, upgraded | yes | phosphor:confetti |
| `games` | 🎲 | Games at the Hơi | yes | phosphor:dice-five |
| `cards` | 🃏 | Card games | yes | phosphor:cards |
| `wrapped` | 📊 | Your year in bia hơi | yes | phosphor:chart-bar |
| `success` | ✅ | Success toasts | yes | phosphor:check-circle |
| `warning` | ⚠️ | Warnings | yes | phosphor:warning |
| `blocked` | 🚫 | Blocked, refused | yes | phosphor:prohibit |
| `wait` | ⏳ | Uploading (spins) |  | phosphor:spinner-gap |
| `info` | text | Hints and tips | yes | phosphor:info |
| `error` | text | Errors | yes | phosphor:x-circle |
| `closing` | ⏳ | Reason: might be closing | yes | phosphor:hourglass-medium |
| `wrongloc` | 📍 | Reason: wrong location |  | phosphor:push-pin-slash |
| `duplicate` | 👯 | Reason: duplicate | yes | phosphor:copy |
| `inapprop` | 🔞 ⚠️ | Reason: inappropriate |  | phosphor:eye-slash |
| `spam` | 📢 | Reason: advertising | yes | phosphor:tag |
| `other` | ✏️ | Reason: other | yes | phosphor:dots-three-circle |
| `crown` | 👑 | Title holder picks this or Crowned glass | yes | custom |
| `crown-glass` | 👑 | Title holder picks this or Cap crown | yes | custom |

## Badges

- Bottle caps, 120 × 120 viewBox. Earned = coloured enamel + metal rim. Locked = grey face, faded picture, padlock.
- **In progress** ("filling up"): build it from the locked look with a gold beer level clipped to the face
  (circle r 40.5 at 60,60): level y = 100.5 − 81 × progress, then the picture at 95% opacity. `source/badges.py`, function
  `cap(..., state="progress", progress=0.7)`, draws exactly this; the demo is on the Mockups page.
- When a badge is earned the earned cap fades in over it (0.42 s), and the badge-earned popup plays the reward flip.
- Enamel = the badge's section in the app; rim = how hard (bronze first step, silver middle, gold big ones).
- Hơi Hopper is a grasshopper (no scooter: no drink-driving hint). Deep in the Districts is a compass (the crown now
  means King / Queen). Night Owl is an owl; the moon moved to Bia Crawl.

| id | Name | Section | Rim | Picture |
|---|---|---|---|---|
| `first_spot` | First Pour | Spots | bronze | glass |
| `scout` | Scout | Spots | silver | binoculars |
| `cartographer` | Cartographer | Spots | gold | map |
| `completionist` | Completionist | Spots | silver | checklist |
| `trendsetter` | Trendsetter | Spots | gold | sprout |
| `verified_spot` | Legit | Spots | bronze | seal |
| `trusted` | Trusted Local | Spots | gold | nonla |
| `first_review` | First Words | Reviews | bronze | pencil |
| `regular` | Opinionated | Reviews | bronze | cards |
| `critic` | Bia Hơi Critic | Reviews | silver | critic |
| `century_club` | Century Club | Reviews | gold | century |
| `pioneer` | Pioneer | Reviews | silver | flag |
| `wordsmith` | Wordsmith | Reviews | silver | nib |
| `all_rounder` | All-Rounder | Reviews | gold | radar |
| `beer_sommelier` | Beer Sommelier | Reviews | silver | sommelier |
| `foodie` | Foodie | Reviews | silver | noodles |
| `the_usual` | The Usual | Check-ins | bronze | loop |
| `hoi_hopper` | Hơi Hopper | Check-ins | silver | grasshopper |
| `bia_crawl` | Bia Crawl | Check-ins | silver | crawl |
| `photographer` | Photographer | Photos | bronze | camera |
| `gallery_owner` | Gallery Owner | Photos | silver | frames |
| `snapshot_star` | Snapshot Star | Photos | gold | polaroid |
| `district_explorer` | City-Wide | Areas | silver | skyline |
| `all_districts` | Deep in the Districts | Areas | gold | compass |
| `old_quarter` | Old Quarter Crawler | Areas | gold | tubehouses |
| `tay_ho` | Tây Hồ Regular | Areas | silver | pagoda |
| `early_bird` | Early Bird | Time & vibe | bronze | alarm |
| `golden_hour` | Golden Hours | Time & vibe | bronze | sunset |
| `night_owl` | Night Owl | Time & vibe | silver | owl |
| `plastic_stool` | Plastic Stool Regular | Time & vibe | silver | stool |
| `helpful` | Uncle Approved | People | silver | thumbs |
| `community_pillar` | Full Uncle | People | gold | thumbs_wreath |
| `keeper_candle` | Keeper of the Candle | People | silver | candle |
| `first_invite` | Bring a Friend | People | bronze | handshake |
| `crew` | The Crew | People | silver | crew |
| `hype_uncle` | Hype Uncle | People | gold | megaphone |
| `family` | Part of the Family | People | bronze | home |
| `curator` | Curator | Lists & saves | bronze | list |
| `hoarder` | Hoarder | Lists & saves | bronze | bookmarks |
| `legend` | Bác Hơi Legend | Legend | gold | trophy |
| `hall_of_fame` | Hall of Fame | Legend | gold | fame |

## Reward moments (`css/reward-moments.css`)

| Moment | Classes on `.bh-reward` | Icon |
|---|---|---|
| Helpful vote (new only) | `is-fill is-pop is-confetti` | `helpful-full` |
| Like (new only; un-liking is quiet) | `is-fill is-pop is-confetti` | `like-full` |
| Check in | `is-fill is-stamp` | `checkin-full` |
| Save | `is-fill is-pop` | `save-full` |
| Badge unlocked (in the popup) | `is-fill is-flip is-confetti` | the badge cap |
| First spot added (first time only) | `is-fill is-pop is-confetti` | `pin-full` |
| Hết bia marked | `is-drain` | `hetbia-report`, with `hetbia` in a `.bh-drained` layer |
| Spot verified | `is-fill is-pop is-confetti is-light` | `verified-full` |

**Spot verified.** When someone taps Verify, the seal fills, pops slightly and throws light confetti (`is-light`: four
pieces, shorter travel). The spot's creator sees the same moment once, the next time they open that spot (remember
which spots they've seen it on, per device).

Confetti markup: `<span class="bh-confetti">` holding eight `<i style="--dx:-34px;--dy:-40px;--r:120deg;background:#f5b301">`
(vary the values; colours gold, teal, red, cream, blue). Set `--bh-travel: 200px` on the wrapper for Phosphor-based icons and
leave the default 16px for custom ones. To play again, restart the classes:

```js
function bhPlay(el, classes) {
  el.classList.remove('is-fill', 'is-pop', 'is-flip', 'is-stamp', 'is-confetti', 'is-drain', 'is-light');
  void el.offsetWidth; // restart the animation
  el.classList.add(...classes.split(' '));
}
```

Pop and flip are the only bounces in the app. Everything is off under `prefers-reduced-motion` and when the app's
Animations setting adds `.no-motion` to `<html>`.

## Redrawing

`source/` needs Python 3 and `npm i @phosphor-icons/core@2.1.1`. The scripts were written for the claude.ai workspace, so
adjust the paths at the top (`PH` in `iconset.py` and `badge_glyphs.py`, `OUT`, and `KIT` in `build_kit.py` and
`kit_docs.py`), then run `python3 build_kit.py` and `python3 kit_docs.py`. `badge_glyphs.py` holds every badge picture;
`iconset.py` holds the custom icons.

After a redraw, run `python3 apply_states.py PH` (PH = the Phosphor `assets` folder): it sets the half levels from
`half-levels.json`, switches the beer to the `--bh-beer` custom properties and adds `verified-cut`. The README
sections on the state rule, beer colour, `directions`, `verified-cut` and the Spot verified moment were added by hand
after `kit_docs.py`, so carry them over.

## Licence

Phosphor Icons are MIT licensed (`icons/PHOSPHOR-LICENSE.txt`); keep that file with the icons. The custom Bác Hơi icons and
badge art are part of Bác Hơi and fall under the repo's LICENSE (all rights reserved).
