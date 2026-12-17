import json, shutil
K = '/home/claude/kit/bachoi-design-kit'
shutil.copy('/home/claude/mockgen/reward-moments.css', f'{K}/css/reward-moments.css')
icons = json.load(open(f'{K}/icons/icon-map.json')); bad = json.load(open(f'{K}/badges/badges.json'))

icon_tiles = ''.join(f'<figure><img src="icons/{r["name"]}.svg" alt="">' + (f'<img src="icons/{r["name"]}-full.svg" alt="">' if r['has_full'] else '') + f'<figcaption><b>{r["name"]}</b><br>{r["replaces"]}</figcaption></figure>' for r in icons)
badge_tiles = ''.join(f'<figure class="b"><img src="badges/{b["id"]}.svg" alt=""><img src="badges/{b["id"]}-locked.svg" alt=""><figcaption><b>{b["name"]}</b><br>{b["section"]} · {b["rim"]}</figcaption></figure>' for b in bad)
open(f'{K}/preview.html', 'w').write(f'''<!doctype html><html lang="en"><meta charset="utf-8"><title>Bác Hơi design kit preview</title>
<style>body{{font:14px system-ui,sans-serif;background:#f6f1e7;color:#241d14;margin:32px}}h1{{margin:0 0 4px}}p{{color:#6b6457}}
.g{{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:10px}}figure{{margin:0;background:#fff;border:1px solid #e2dacb;border-radius:12px;padding:12px 8px;text-align:center}}
figure img{{width:32px;height:32px;margin:0 3px}}figure.b img{{width:64px;height:64px}}figcaption{{font-size:11px;color:#6b6457;margin-top:6px}}figcaption b{{color:#241d14}}</style>
<h1>Bác Hơi design kit</h1><p>{len(icons)} icons (normal, and full where they hold beer) and {len(bad)} badges (earned and locked). Open this file in a browser to check the SVGs.</p>
<h2>Icons</h2><div class="g">{icon_tiles}</div><h2>Badges</h2><div class="g">{badge_tiles}</div></html>''')

esc = lambda t: str(t).replace('|', '\\|')
table = '\n'.join(f'| `{r["name"]}` | {esc(r["replaces"])} | {esc(r["used_for"])} | {"yes" if r["has_full"] else ""} | {r["source"]} |' for r in icons)
btable = '\n'.join(f'| `{b["id"]}` | {b["name"]} | {b["section"]} | {b["rim"]} | {b["picture"]} |' for b in bad)
readme = f'''# Bác Hơi design kit (icon set v1 + badge art)

Made in claude.ai on 17 Dec 2026 and approved by the maintainer.

Use it in the redesign's icons stage and badges stage. Nothing here is secret, so it is fine in the public repo
(suggested place: `assets/icons/` and `assets/badges/`). Open `preview.html` in a browser to see everything.

## What's inside

- `icons/`: {len(icons)} icons as separate SVGs, plus `sprite.svg` (all of them as `<symbol id="bh-NAME">`), `icon-map.json`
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
- "The pour": icons that could hold a drink have a little gold beer. `NAME-full.svg` (or `#bh-NAME-full`) is the
  selected state, filled to the top: Saved, Liked, the active tab.
- Lines never hold beer (arrows, close, menu, lists): those have no `-full` version.
- Inline use, best for colour and animation: `<svg class="ic"><use href="#bh-save"/></svg>` with `sprite.svg` pasted once
  into index.html. Size with CSS (`.ic{{width:20px;height:20px}}`).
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
{table}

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
{btable}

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

Confetti markup: `<span class="bh-confetti">` holding eight `<i style="--dx:-34px;--dy:-40px;--r:120deg;background:#f5b301">`
(vary the values; colours gold, teal, red, cream, blue). Set `--bh-travel: 200px` on the wrapper for Phosphor-based icons and
leave the default 16px for custom ones. To play again, restart the classes:

```js
function bhPlay(el, classes) {{
  el.classList.remove('is-fill', 'is-pop', 'is-flip', 'is-stamp', 'is-confetti', 'is-drain');
  void el.offsetWidth; // restart the animation
  el.classList.add(...classes.split(' '));
}}
```

Pop and flip are the only bounces in the app. Everything is off under `prefers-reduced-motion` and when the app's
Animations setting adds `.no-motion` to `<html>`.

## Redrawing

`source/` needs Python 3 and `npm i @phosphor-icons/core@2.1.1`. The scripts were written for the claude.ai workspace, so
adjust the paths at the top (`PH` in `iconset.py` and `badge_glyphs.py`, `OUT`, and `KIT` in `build_kit.py` and
`kit_docs.py`), then run `python3 build_kit.py` and `python3 kit_docs.py`. `badge_glyphs.py` holds every badge picture;
`iconset.py` holds the custom icons.

## Licence

Phosphor Icons are MIT licensed (`icons/PHOSPHOR-LICENSE.txt`); keep that file with the icons. The custom Bác Hơi icons and
badge art are part of Bác Hơi and fall under the repo's LICENSE (all rights reserved).
'''
assert '—' not in readme
open(f'{K}/README.md', 'w').write(readme)
for f in ('build_kit.py', 'kit_docs.py', 'reward-moments.css'):
    shutil.copy(f'/home/claude/mockgen/{f}', f'{K}/source/{f}')
print('docs ok')
