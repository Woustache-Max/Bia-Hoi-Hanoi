#!/usr/bin/env node
// Builds the public pages: /spot/<slug>/ for every spot, /area/<slug>/ for every
// area, /spots/ (all spots by area), the two guides, and sitemap.xml.
//
//   node scripts/build-pages.mjs                 writes into the repo (what the nightly job runs)
//   node scripts/build-pages.mjs --out <folder>  writes a preview copy there instead
//
// Uses only data a signed-out visitor can already see in the app, read with the
// app's public key (taken from app.js, not copied here). Never on the pages:
// emails, member ids, per-person check-ins, suggestions, reports, blocks or
// anything from Admin. No npm packages: Node 18 or later.
//
// URLs never change: data/slugs.json maps each spot id to its slug. A new spot
// gets a slug once; a renamed spot keeps its old one. A deleted spot's page goes
// (its slug stays in the map, so the URL is never given to another spot).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from './pages/templates.mjs';
import { AREA_INTROS, GUIDES, TOWN_OVERRIDES, CONTENT_DATE } from './pages/content.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argOut = process.argv.indexOf('--out');
const OUT = argOut > -1 ? path.resolve(process.argv[argOut + 1]) : ROOT;
const PREVIEW = OUT !== ROOT;
const SITE = 'https://bachoi.app';
const SLUGS_FILE = path.join(ROOT, 'data', 'slugs.json');
const BUILT_DIRS = ['spot', 'area', 'spots', 'guide'];

// ── The app's config: public key and area names, read from app.js ──
const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const pick = (re, what) => {
  const m = appSrc.match(re);
  if (!m) throw new Error('Could not read ' + what + ' from app.js');
  return m[1];
};
const SUPABASE_URL = pick(/const SUPABASE_URL = '([^']+)'/, 'SUPABASE_URL');
const SUPABASE_ANON = pick(/const SUPABASE_ANON =\s*'([^']+)'/, 'SUPABASE_ANON');
const URBAN = [...pick(/const URBAN_DISTRICTS = \[([^\]]+)\]/, 'URBAN_DISTRICTS').matchAll(/'([^']+)'/g)].map((m) => m[1]);
const OUTER = pick(/const OUTER_HANOI = '([^']+)'/, 'OUTER_HANOI');
const OUTSIDE = pick(/const OUTSIDE_HANOI = '([^']+)'/, 'OUTSIDE_HANOI');
const AREAS = [...URBAN, OUTER, OUTSIDE];
const RCATS = [...pick(/const RCATS = \[([\s\S]*?)\];/, 'RCATS').matchAll(/\['(\w+)', '([^']+)'\]/g)].map((m) => [m[1], m[2]]);
const PHOTO_BASE = SUPABASE_URL + '/storage/v1/object/public/';
// The map on spot pages uses the app's own tiles: the one tile block in app.js
// (cartoTiles, TILE_OPTS, CARTO_ATTR and the styles in BASEMAPS).
const TILES = (() => {
  const m = appSrc.match(/const cartoTiles = \(style\) =>\s*'([^']+)' \+\s*style \+\s*'([^']+)'/);
  if (!m) throw new Error('Could not read cartoTiles from app.js');
  const opts = appSrc.match(/const TILE_OPTS = \{ maxZoom: (\d+), maxNativeZoom: (\d+)/);
  if (!opts) throw new Error('Could not read TILE_OPTS from app.js');
  const bm = pick(/const BASEMAPS = \{([\s\S]*?)\n\};/, 'BASEMAPS');
  const styles = [...bm.matchAll(/cartoTiles\('(\w+)'\)/g)].map((x) => x[1]);
  if (styles.length !== 3) throw new Error('Expected 3 tile styles in BASEMAPS, found ' + styles.length);
  return {
    url: m[1] + '{style}' + m[2],
    light: styles[0],
    darkBase: styles[1],
    darkLabels: styles[2],
    maxZoom: +opts[1],
    maxNativeZoom: +opts[2],
    attr: pick(/const CARTO_ATTR =\s*'([^']+)'/, 'CARTO_ATTR'),
  };
})();
// pages.js loads Leaflet from the same URL as the app, so a visitor who has the
// app reuses its copy. Say so if the app has moved to another version.
{
  const ver = (src) => (src.match(/leaflet@([\d.]+)\/dist\//) || [])[1];
  const app = ver(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'));
  const pages = ver(fs.readFileSync(path.join(ROOT, 'assets', 'pages.js'), 'utf8'));
  if (app !== pages) console.warn(`Warning: the app loads Leaflet ${app}, but assets/pages.js loads ${pages}. Use the same version in both.`);
}

// ── Reading the data (public, read-only) ──
async function rest(pathAndQuery) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(SUPABASE_URL + '/rest/v1/' + pathAndQuery, {
      headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + SUPABASE_ANON, Range: from + '-' + (from + 999) },
    });
    if (!r.ok) throw new Error(pathAndQuery.split('?')[0] + ': HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
    const page = await r.json();
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}
async function rpc(name) {
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + SUPABASE_ANON, 'Content-Type': 'application/json' },
      body: '{}',
    });
    return r.ok ? await r.json() : [];
  } catch (e) {
    return [];
  }
}

// ── The app's rules, mirrored (keep in step with app.js) ──
const isFormer = (id) => /^former:/.test(String(id || ''));
const isPerson = (id) => !!id && id !== 'anon' && id !== 'seed' && !isFormer(id);
const FORMER_MEMBER = 'A former member';
const safeId = (id) => /^[A-Za-z0-9_-]+$/.test(String(id));
const revAvg = (r) => {
  const v = RCATS.map((c) => (r.ratings || {})[c[0]]).filter((x) => x > 0);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
};
// Only each person's latest review counts (countedReviews in app.js).
function countedReviews(s) {
  const when = (r) => new Date(r.created_at || r.review_date || 0).getTime() || 0;
  const idTime = (r) => parseInt(String(r.id).slice(1), 10) || 0;
  const seen = new Set();
  return [...s.reviews]
    .sort((a, b) => when(b) - when(a) || idTime(b) - idTime(a))
    .filter((r) => {
      const uid = r.user_id || (r.former_key ? 'former:' + r.former_key : 'anon');
      if (uid === 'anon') return true;
      if (seen.has(uid)) return false;
      seen.add(uid);
      return true;
    });
}
// A creator's own review doesn't count toward the score (scoredReviews).
const scoredReviews = (s) => countedReviews(s).filter((r) => !(r.user_id && r.user_id === s.created_by));
function spotAvg(s) {
  const a = scoredReviews(s).map(revAvg).filter((x) => x > 0);
  return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
}
const ratingCount = (s) => scoredReviews(s).filter((r) => revAvg(r) > 0).length;
function dist(a, b, c, d) {
  const R = 6371,
    dx = ((c - a) * Math.PI) / 180,
    dy = ((d - b) * Math.PI) / 180;
  const x = Math.sin(dx / 2) ** 2 + Math.cos((a * Math.PI) / 180) * Math.cos((c * Math.PI) / 180) * Math.sin(dy / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

// ── Slugs ──
export function slugify(t, max = 60) {
  let s = String(t || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (s.length > max) s = s.slice(0, max).replace(/-[^-]*$/, '') || s.slice(0, max);
  return s || 'spot';
}
function loadSlugs() {
  try {
    const j = JSON.parse(fs.readFileSync(SLUGS_FILE, 'utf8'));
    return j && j.spots ? j : { spots: {} };
  } catch (e) {
    return { spots: {} };
  }
}

// ── Build ──
async function main() {
  const [spotsRaw, reviewsRaw, photosRaw, week] = await Promise.all([
    rest('spots?select=id,name,nickname,nickname_by,lat,lng,district,address,price_per_glass,open_h,close_h,hours_note,description,vibes,status,created_by,created_at,verified,cover_photo_url,last_checkin_at,closed_at&order=created_at.asc'),
    rest('reviews?select=id,spot_id,user_id,who,ratings,txt,review_date,created_at,former_key'),
    rest('photos?select=id,spot_id,url,caption,created_at&flagged=eq.false&order=created_at.asc'),
    rpc('week_checkin_counts'),
  ]);
  // A safety net: never wipe the pages because a read came back empty.
  if (!spotsRaw.length) throw new Error('No spots came back; not building, so nothing is deleted.');

  const spots = spotsRaw.filter((s) => safeId(s.id) && typeof s.lat === 'number' && typeof s.lng === 'number');
  const byId = new Map(spots.map((s) => [s.id, s]));
  spots.forEach((s) => {
    s.name = String(s.name || '').replace(/\s+/g, ' ').trim();
    s.nickname = String(s.nickname || '').replace(/\s+/g, ' ').trim();
    s.reviews = [];
    s.photos = [];
    s.vibes = Array.isArray(s.vibes) ? s.vibes : [];
    if (!AREAS.includes(s.district)) s.district = s.district || OUTSIDE;
  });
  reviewsRaw.forEach((r) => {
    r._avg = revAvg(r);
    byId.get(r.spot_id)?.reviews.push(r);
  });
  // Photos only from the app's own storage.
  photosRaw.forEach((p) => {
    if (typeof p.url === 'string' && p.url.startsWith(PHOTO_BASE)) byId.get(p.spot_id)?.photos.push(p);
  });
  const weekCounts = {};
  (Array.isArray(week) ? week : []).forEach((w) => (weekCounts[w.spot_id] = w.n));

  // Names for Added by / Named by: public profile names, nothing else.
  const pids = [...new Set(spots.flatMap((s) => [s.created_by, s.nickname_by]).filter(isPerson))];
  const names = {};
  for (let i = 0; i < pids.length; i += 100) {
    const chunk = pids.slice(i, i + 100);
    const rows = await rest('profiles?select=id,name&id=in.(' + chunk.map(encodeURIComponent).join(',') + ')');
    rows.forEach((p) => (names[p.id] = p.name));
  }
  const memberName = (id) => (isFormer(id) ? FORMER_MEMBER : isPerson(id) && names[id] ? names[id] : 'Anonymous');

  // Slugs: existing ones never change.
  const slugMap = loadSlugs();
  const used = new Set(Object.values(slugMap.spots));
  let added = 0;
  spots.forEach((s) => {
    if (slugMap.spots[s.id]) return;
    const base = slugify(s.nickname || s.name);
    let slug = base,
      n = 2;
    while (used.has(slug)) slug = base + '-' + n++;
    slugMap.spots[s.id] = slug;
    used.add(slug);
    added++;
  });
  const areaSlug = (a) => slugify(a);

  // Derived values the templates need.
  const view = spots.map((s) => {
    const cover =
      (s.cover_photo_url && s.photos.find((p) => p.url === s.cover_photo_url)?.url) || (s.photos[0] && s.photos[0].url) || '';
    const counted = countedReviews(s);
    return {
      s,
      slug: slugMap.spots[s.id],
      url: SITE + '/spot/' + slugMap.spots[s.id] + '/',
      title: s.nickname || s.name,
      cover,
      avg: spotAvg(s),
      ratingCount: ratingCount(s),
      reviewCount: counted.length,
      counted,
      cats: RCATS.map(([k, label]) => {
        const vals = counted.map((r) => (r.ratings || {})[k]).filter((v) => v > 0);
        return { key: k, label, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0, n: vals.length };
      }),
      addedBy: memberName(s.created_by),
      namedBy: s.nickname && s.nickname_by ? memberName(s.nickname_by) : '',
      week: weekCounts[s.id] || 0,
      town: s.district === OUTSIDE ? TOWN_OVERRIDES[s.id] || townFromAddress(s.address) : '',
      areaSlug: areaSlug(s.district),
      lastmod: [s.created_at, s.closed_at, ...s.reviews.map((r) => r.created_at), ...s.photos.map((p) => p.created_at)]
        .filter(Boolean)
        .sort()
        .pop(),
    };
  });
  const open = view.filter((v) => v.s.status === 'active');
  view.forEach((v) => {
    v.near = open
      .filter((o) => o !== v)
      .map((o) => ({ ...o, km: dist(v.s.lat, v.s.lng, o.s.lat, o.s.lng) }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 3);
  });
  const prices = spots.map((s) => parseInt(String(s.price_per_glass || '').replace(/[^\d]/g, ''), 10)).filter((x) => x > 0);
  const fmtVnd = (n) => n.toLocaleString('en-US') + '₫';
  const priceRange = prices.length ? 'between ' + fmtVnd(Math.min(...prices)) + ' and ' + fmtVnd(Math.max(...prices)) : 'very little';

  const ctx = { SITE, AREAS, URBAN, OUTER, OUTSIDE, TILES, areaSlug, icons: loadIcons() };

  // Write: clear only the folders this script owns, then write them again.
  for (const d of BUILT_DIRS) fs.rmSync(path.join(OUT, d), { recursive: true, force: true });
  const write = (rel, html) => {
    const f = path.join(OUT, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, html);
  };
  view.forEach((v) => write('spot/' + v.slug + '/index.html', T.spotPage(v, ctx)));
  const byArea = Object.fromEntries(AREAS.map((a) => [a, view.filter((v) => v.s.district === a)]));
  AREAS.forEach((a) => write('area/' + areaSlug(a) + '/index.html', T.areaPage(a, byArea[a], AREA_INTROS[a] || '', ctx)));
  write('spots/index.html', T.spotsPage(byArea, view.length, ctx));
  GUIDES.forEach((g) => write('guide/' + g.slug + '/index.html', T.guidePage(g, { ...ctx, priceRange })));

  // Sitemap: the app, the legal pages, and everything built here.
  const today = new Date().toISOString().slice(0, 10);
  const newest = [CONTENT_DATE, ...view.map((v) => v.lastmod).filter(Boolean)].sort().pop();
  const urls = [
    [SITE + '/', newest.slice(0, 10), 'daily', '1.0'],
    [SITE + '/spots/', newest.slice(0, 10), 'daily', '0.8'],
    ...AREAS.filter((a) => byArea[a].length).map((a) => [
      SITE + '/area/' + areaSlug(a) + '/',
      byArea[a].map((v) => v.lastmod).filter(Boolean).sort().pop().slice(0, 10),
      'weekly',
      '0.7',
    ]),
    ...GUIDES.map((g) => [SITE + '/guide/' + g.slug + '/', CONTENT_DATE, 'monthly', '0.6']),
    ...view.map((v) => [v.url, (v.lastmod || today).slice(0, 10), 'weekly', v.s.status === 'active' ? '0.7' : '0.3']),
    [SITE + '/terms/', '2026-12-22', 'yearly', '0.3'],
    [SITE + '/privacy/', '2026-12-22', 'yearly', '0.3'],
  ];
  write(
    'sitemap.xml',
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls
        .map(
          ([loc, mod, freq, pr]) =>
            `  <url>\n    <loc>${T.escXml(loc)}</loc>\n    <lastmod>${mod}</lastmod>\n    <changefreq>${freq}</changefreq>\n    <priority>${pr}</priority>\n  </url>`,
        )
        .join('\n') +
      '\n</urlset>\n',
  );

  // The slug map lives in the repo, whatever --out says.
  const sorted = { note: 'Spot id to page slug for bachoi.app/spot/<slug>/. Slugs never change; see scripts/build-pages.mjs.', spots: {} };
  Object.keys(slugMap.spots)
    .sort()
    .forEach((k) => (sorted.spots[k] = slugMap.spots[k]));
  fs.mkdirSync(path.dirname(SLUGS_FILE), { recursive: true });
  fs.writeFileSync(SLUGS_FILE, JSON.stringify(sorted, null, 1) + '\n');

  // A preview folder also needs the files the pages use.
  if (PREVIEW)
    for (const f of ['assets/pages.css', 'assets/pages.js', 'assets/map-pins.css', 'icon-192.png', 'og-card.png', 'favicon.ico', 'favicon-32x32.png', 'favicon-16x16.png']) {
      fs.mkdirSync(path.dirname(path.join(OUT, f)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f));
    }

  console.log(
    `Built ${view.length} spot pages (${view.filter((v) => v.s.status !== 'active').length} closed), ${AREAS.length} area pages, /spots/, ${GUIDES.length} guides and sitemap.xml (${urls.length} URLs) into ${path.relative(ROOT, OUT) || 'the repo'}. ${added} new slug${added === 1 ? '' : 's'}.`,
  );
}

// The town for a spot outside Hanoi: the last part of its address when it looks
// like a place name (not a street or a number). Empty when unsure.
function townFromAddress(a) {
  const parts = String(a || '')
    .replace(/,?\s*(Vietnam|Việt Nam|Viet Nam)\s*$/i, '')
    .replace(/\s+\d{5,6}\s*$/, '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (parts.length < 2) return '';
  const last = parts[parts.length - 1];
  if (/\d|\b(street|road|st|rd|phố|đường|ngõ|ngách|hẻm|kiệt|lane|alley|quốc lộ|tỉnh lộ|highway)\b/i.test(last)) return '';
  return last.replace(/^(tỉnh|thành phố|tp\.?)\s+/i, '');
}

// The few icons the pages use, cut from the app's sprite.
function loadIcons() {
  const sprite = fs.readFileSync(path.join(ROOT, 'assets/design-kit/icons/sprite.svg'), 'utf8');
  const out = {};
  for (const m of sprite.matchAll(/<symbol id="bh-([a-z0-9-]+)"[\s\S]*?<\/symbol>/g)) out[m[1]] = m[0];
  return out;
}

main().catch((e) => {
  console.error('Build failed:', e.message);
  process.exit(1);
});
