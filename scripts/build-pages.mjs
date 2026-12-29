#!/usr/bin/env node
// Builds the public pages: /spot/<slug>/ for every spot, /place/<province>/ and
// /place/<province>/<place>/ for every province and place with spots, /spots/
// (all spots by province and place), the two guides, and sitemap.xml. The old
// /area/<slug>/ pages become small redirects to their /place/ address. It also
// saves data/spots-copy.json, the copy of the spots the app shows when the
// database can't be reached.
//
//   node scripts/build-pages.mjs                 writes into the repo (what the nightly job runs)
//   node scripts/build-pages.mjs --out <folder>  writes a preview copy there instead
//
// Uses only data a signed-out visitor can already see in the app, read with the
// app's publishable key (taken from app.js, not copied here, and sent in the
// apikey header only). Never on the pages: emails, member ids, per-person
// check-ins, suggestions, reports, blocks or anything from Admin. No npm packages: Node 18 or later.
//
// URLs never change: data/slugs.json maps each spot id to its slug. A new spot
// gets a slug once; a renamed spot keeps its old one. A deleted spot's page goes
// (its slug stays in the map, so the URL is never given to another spot).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as T from './pages/templates.mjs';
import { PLACE_INTROS, GUIDES, CONTENT_DATE } from './pages/content.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argOut = process.argv.indexOf('--out');
const OUT = argOut > -1 ? path.resolve(process.argv[argOut + 1]) : ROOT;
const PREVIEW = OUT !== ROOT;
const SITE = 'https://bachoi.app';
const SLUGS_FILE = path.join(ROOT, 'data', 'slugs.json');
const BUILT_DIRS = ['spot', 'area', 'place', 'spots', 'guide'];

// ── The app's config: public key and area names, read from app.js ──
const appSrc = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const pick = (re, what) => {
  const m = appSrc.match(re);
  if (!m) throw new Error('Could not read ' + what + ' from app.js');
  return m[1];
};
const SUPABASE_URL = pick(/const SUPABASE_URL = '([^']+)'/, 'SUPABASE_URL');
const SUPABASE_KEY = pick(/const SUPABASE_KEY = '([^']+)'/, 'SUPABASE_KEY');
// Only ever the publishable key: anything stronger would skip the rules that
// keep private data off these public pages.
if (!SUPABASE_KEY.startsWith('sb_publishable_')) throw new Error('app.js must hold the publishable key (sb_publishable_...)');
const URBAN = [...pick(/const URBAN_DISTRICTS = \[([^\]]+)\]/, 'URBAN_DISTRICTS').matchAll(/'([^']+)'/g)].map((m) => m[1]);
const OUTER = pick(/const OUTER_HANOI = '([^']+)'/, 'OUTER_HANOI');
const OUTSIDE = pick(/const OUTSIDE_HANOI = '([^']+)'/, 'OUTSIDE_HANOI');
const AREAS = [...URBAN, OUTER, OUTSIDE];
// Vietnam's provinces, the northern ones first (PROVINCES in app.js).
const PROVINCES = [...pick(/const PROVINCES = \[([\s\S]*?)\];/, 'PROVINCES').matchAll(/'([^']+)'/g)].map((m) => m[1]);
const NORTH = PROVINCES.slice(0, +pick(/const NORTH_PROVINCES = PROVINCES\.slice\(0, (\d+)\)/, 'NORTH_PROVINCES'));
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
      headers: { apikey: SUPABASE_KEY, Range: from + '-' + (from + 999) },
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
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: '{}',
    });
    return r.ok ? await r.json() : [];
  } catch (e) {
    return [];
  }
}

// Photo sizes (PHOTO SIZES in app.js): s123/abc.jpg has s123/thumbs/abc.jpg
// (about 400px) and s123/medium/abc.jpg (about 800px). Pages show the
// thumbnail, and the cover at the top of a spot page the medium one, when
// they're there, checked with HEAD requests (no image is downloaded). A size
// that's missing falls back to the next: medium to thumbnail to large. Share
// previews (og:image) keep the large one.
const sizedOf = (url, dir) => {
  const i = url.lastIndexOf('/');
  return url.slice(0, i + 1) + dir + url.slice(i + 1);
};
async function withThumbs(photos) {
  const found = { thumbs: 0, medium: 0 };
  const there = async (u) => {
    try {
      return (await fetch(u, { method: 'HEAD' })).ok;
    } catch (e) {
      return false;
    }
  };
  const queue = [...photos];
  const worker = async () => {
    for (let p; (p = queue.shift()); ) {
      p.thumb = (await there(sizedOf(p.url, 'thumbs/'))) ? (found.thumbs++, sizedOf(p.url, 'thumbs/')) : p.url;
      p.medium = (await there(sizedOf(p.url, 'medium/'))) ? (found.medium++, sizedOf(p.url, 'medium/')) : p.thumb;
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  console.log(`Photo sizes found: ${found.thumbs} thumbnails and ${found.medium} medium, of ${photos.length} photos.`);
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
// The score shown counts everyone's latest rating, the person who added the
// spot included (spotAvg and ratingCount in app.js).
const meanOf = (rs) => {
  const a = rs.map(revAvg).filter((x) => x > 0);
  return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
};
const spotAvg = (s) => meanOf(countedReviews(s));
const ratingCount = (s) => countedReviews(s).filter((r) => revAvg(r) > 0).length;
// Rankings leave out the person who added the spot (scoredReviews in app.js):
// the order of place pages, and whether Google gets the star data.
const scoredReviews = (s) => countedReviews(s).filter((r) => !(r.user_id && r.user_id === s.created_by));
const rankAvg = (s) => meanOf(scoredReviews(s));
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
  const [spotsRaw, reviewsRaw, photosRaw, week, placesRaw] = await Promise.all([
    rest('spots?select=id,name,nickname,nickname_by,lat,lng,district,province,place_id,address,price_per_glass,open_h,close_h,hours_note,payment,description,vibes,status,created_by,created_at,verified,cover_photo_url,last_checkin_at,closed_at&order=created_at.asc'),
    rest('reviews?select=id,spot_id,user_id,who,ratings,txt,review_date,created_at,former_key'),
    rest('photos?select=id,spot_id,url,caption,created_at,kind&flagged=eq.false&order=created_at.asc'),
    rpc('week_checkin_counts'),
    rest('places?select=id,province,name,slug,status&status=eq.approved&order=id.asc'),
  ]);
  // A safety net: never wipe the pages because a read came back empty.
  if (!spotsRaw.length) throw new Error('No spots came back; not building, so nothing is deleted.');

  const spots = spotsRaw.filter((s) => safeId(s.id) && typeof s.lat === 'number' && typeof s.lng === 'number');
  const byId = new Map(spots.map((s) => [s.id, s]));
  spots.forEach((s) => {
    s.name = String(s.name || '').replace(/\s+/g, ' ').trim();
    s.nickname = String(s.nickname || '').replace(/\s+/g, ' ').trim();
    s.reviews = [];
    s.photos = []; // place photos: the cover and the gallery
    s.menu = []; // photos of the menu (kind 'menu'): the Menu section only
    s.vibes = Array.isArray(s.vibes) ? s.vibes : [];
    if (!AREAS.includes(s.district)) s.district = s.district || OUTSIDE;
    // A row saved without a province falls back on its Hanoi area (spotProvince in app.js).
    if (!PROVINCES.includes(s.province)) s.province = URBAN.includes(s.district) || s.district === OUTER ? 'Hanoi' : '';
  });
  // Places: approved ones only (a name waiting for a check never shows).
  const places = new Map(
    placesRaw.filter((p) => PROVINCES.includes(p.province) && /^[a-z0-9-]+$/.test(p.slug || '')).map((p) => [p.id, p]),
  );
  const provSlug = (pr) => slugify(pr);
  // "Cát Bà, Hải Phòng"; a name that already says its province stands alone
  // ("Hải Phòng city", "Outer Hanoi"), as in the app (placeLabel).
  const words = (t) => ' ' + slugify(t).replace(/-/g, ' ') + ' ';
  const placeLabel = (p) => (words(p.name).includes(words(p.province)) ? p.name : p.name + ', ' + p.province);
  const placePath = (p) => '/place/' + provSlug(p.province) + '/' + p.slug + '/';
  const provPath = (pr) => '/place/' + provSlug(pr) + '/';
  const region = (pr) => (NORTH.includes(pr) ? 'Northern Vietnam' : 'Vietnam');
  // Where a spot is: its place and province, in words and as links.
  const placeInfo = (s) => {
    const place = places.get(s.place_id) || null;
    const province = s.province;
    const crumbs = [['Bia hơi map', '/']];
    if (province) crumbs.push([region(province), '/spots/#' + provSlug(province)], [province, provPath(province)]);
    if (place) crumbs.push([place.name, placePath(place)]);
    crumbs.push([s.nickname || s.name, '']);
    return {
      place,
      province,
      where: place ? placeLabel(place) : province || 'Vietnam', // "Tây Hồ, Hanoi"
      placeShort: place ? place.name : province || 'Vietnam', // "Tây Hồ", for buttons
      whereShort: place ? (province === 'Hanoi' ? place.name : placeLabel(place)) : province, // list rows
      placeHref: place ? placePath(place) : province ? provPath(province) : '/spots/',
      crumbs,
    };
  };
  reviewsRaw.forEach((r) => {
    r._avg = revAvg(r);
    byId.get(r.spot_id)?.reviews.push(r);
  });
  // Photos only from the app's own storage. Menu photos never become a cover.
  photosRaw.forEach((p) => {
    if (typeof p.url === 'string' && p.url.startsWith(PHOTO_BASE)) byId.get(p.spot_id)?.[p.kind === 'menu' ? 'menu' : 'photos'].push(p);
  });
  await withThumbs(spots.flatMap((s) => [...s.photos, ...s.menu]));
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
    const coverPhoto = (s.cover_photo_url && s.photos.find((p) => p.url === s.cover_photo_url)) || s.photos[0] || null;
    const counted = countedReviews(s);
    return {
      s,
      slug: slugMap.spots[s.id],
      url: SITE + '/spot/' + slugMap.spots[s.id] + '/',
      title: s.nickname || s.name,
      cover: coverPhoto ? coverPhoto.thumb : '', // in lists
      coverMedium: coverPhoto ? coverPhoto.medium : '', // at the top of its page
      coverFull: coverPhoto ? coverPhoto.url : '', // share previews only
      avg: spotAvg(s),
      ratingCount: ratingCount(s),
      rankAvg: rankAvg(s), // for ordering lists only
      // Star data for Google only once someone besides the person who added it has rated.
      starsOk: rankAvg(s) > 0,
      reviewCount: counted.length,
      counted,
      cats: RCATS.map(([k, label]) => {
        const vals = counted.map((r) => (r.ratings || {})[k]).filter((v) => v > 0);
        return { key: k, label, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0, n: vals.length };
      }),
      addedBy: memberName(s.created_by),
      namedBy: s.nickname && s.nickname_by ? memberName(s.nickname_by) : '',
      week: weekCounts[s.id] || 0,
      ...placeInfo(s),
      lastmod: [s.created_at, s.closed_at, ...s.reviews.map((r) => r.created_at), ...s.photos.map((p) => p.created_at), ...s.menu.map((p) => p.created_at)]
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

  const ctx = { SITE, TILES, icons: loadIcons() };

  // Write: clear only the folders this script owns, then write them again.
  for (const d of BUILT_DIRS) fs.rmSync(path.join(OUT, d), { recursive: true, force: true });
  const write = (rel, html) => {
    const f = path.join(OUT, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, html);
  };
  view.forEach((v) => write('spot/' + v.slug + '/index.html', T.spotPage(v, ctx)));

  // Provinces and places with spots (open or closed), the northern ones first.
  const intro = (key, where) =>
    PLACE_INTROS[key] || `Bia hơi spots in ${where}, added and rated by the people who drink there.`;
  const provs = PROVINCES.filter((pr) => view.some((v) => v.province === pr)).map((pr) => {
    const list = view.filter((v) => v.province === pr);
    const groups = [...places.values()]
      .filter((p) => p.province === pr)
      .map((p) => ({ name: p.name, href: placePath(p), place: p, list: list.filter((v) => v.place === p) }))
      .filter((g) => g.list.length);
    return { name: pr, slug: provSlug(pr), href: provPath(pr), list, count: list.length, groups, other: list.filter((v) => !v.place) };
  });
  const placePages = [];
  provs.forEach((pr) => {
    const top = [['Bia hơi map', '/'], [region(pr.name), '/spots/#' + pr.slug]];
    placePages.push({
      kind: 'prov',
      name: pr.name,
      where: pr.name,
      path: pr.href,
      appWhere: pr.slug,
      crumbs: [...top, [pr.name, '']],
      intro: intro(pr.name, pr.name),
      list: pr.list,
      groups: pr.groups,
      other: pr.other,
    });
    pr.groups.forEach((g) => {
      const where = placeLabel(g.place);
      placePages.push({
        kind: 'place',
        name: g.name,
        where,
        path: g.href,
        appWhere: pr.slug + '/' + g.place.slug,
        crumbs: [...top, [pr.name, pr.href], [g.name, '']],
        intro: intro(pr.name + '/' + g.name, where),
        list: g.list,
        up: { href: pr.href, text: 'All of ' + pr.name },
      });
    });
  });
  placePages.forEach((p) => write(p.path.slice(1) + 'index.html', T.placePage(p, ctx)));
  const pageAt = new Set(placePages.map((p) => p.path));

  // The old area pages send people on: a Hanoi area to its place (or to Hanoi
  // while it has no spots), Outside Hanoi to all spots.
  AREAS.forEach((a) => {
    const p = [...places.values()].find((x) => x.province === 'Hanoi' && x.name === a);
    const to =
      p && pageAt.has(placePath(p))
        ? placePath(p)
        : a !== OUTSIDE && pageAt.has(provPath('Hanoi'))
          ? provPath('Hanoi')
          : '/spots/';
    const name = a === OUTSIDE ? 'Bia hơi outside Hanoi' : 'Bia hơi in ' + a;
    write('area/' + areaSlug(a) + '/index.html', T.redirectPage(to, name, ctx));
  });
  write('spots/index.html', T.spotsPage(provs, view.length, ctx));
  GUIDES.forEach((g) => write('guide/' + g.slug + '/index.html', T.guidePage(g, { ...ctx, priceRange })));

  // Sitemap: the app, the legal pages, and everything built here.
  const today = new Date().toISOString().slice(0, 10);
  const newest = [CONTENT_DATE, ...view.map((v) => v.lastmod).filter(Boolean)].sort().pop();
  const urls = [
    [SITE + '/', newest.slice(0, 10), 'daily', '1.0'],
    [SITE + '/spots/', newest.slice(0, 10), 'daily', '0.8'],
    // Place pages with open spots (the others are noindex).
    ...placePages
      .filter((p) => p.list.some((v) => v.s.status === 'active'))
      .map((p) => [
        SITE + p.path,
        (p.list.map((v) => v.lastmod).filter(Boolean).sort().pop() || today).slice(0, 10),
        'weekly',
        p.kind === 'prov' ? '0.7' : '0.6',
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

  // The saved copy the app falls back on when the database can't be reached
  // (data/spots-copy.json): every spot these pages show, with only what a
  // signed-out visitor sees on its page. No member names or ids, no reviews or
  // photos, and no dates, so it only changes when a spot or its scores do.
  const round2 = (x) => Math.round((x || 0) * 100) / 100;
  const copy = {
    note: 'Spots shown when the database cannot be reached. Rebuilt with the pages; see scripts/build-pages.mjs.',
    spots: view.map((v) => {
      const s = v.s;
      const cat = (k) => round2((v.cats.find((c) => c.key === k) || {}).avg);
      return {
        id: s.id,
        name: s.name,
        nickname: s.nickname || '',
        lat: s.lat,
        lng: s.lng,
        district: s.district || '',
        province: s.province || '',
        place_id: s.place_id == null ? null : s.place_id,
        address: s.address || '',
        price_per_glass: s.price_per_glass || '',
        open_h: s.open_h == null ? null : s.open_h,
        close_h: s.close_h == null ? null : s.close_h,
        hours_note: s.hours_note || '',
        payment: s.payment || '',
        vibes: s.vibes,
        description: s.description || '',
        status: s.status || 'active',
        avg: round2(v.avg),
        beer: cat('beer'),
        food: cat('food'),
        ratings: v.ratingCount,
      };
    }),
  };
  write('data/spots-copy.json', JSON.stringify(copy) + '\n');

  // A preview folder also needs the files the pages use.
  if (PREVIEW)
    for (const f of ['assets/pages.css', 'assets/pages.js', 'assets/map-pins.css', 'icon-192.png', 'og-card.png', 'favicon.ico', 'favicon-32x32.png', 'favicon-16x16.png']) {
      fs.mkdirSync(path.dirname(path.join(OUT, f)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f));
    }

  console.log(
    `Built ${view.length} spot pages (${view.filter((v) => v.s.status !== 'active').length} closed), ${placePages.length} place pages (${provs.length} provinces), ${AREAS.length} area redirects, /spots/, ${GUIDES.length} guides and sitemap.xml (${urls.length} URLs) into ${path.relative(ROOT, OUT) || 'the repo'}. ${added} new slug${added === 1 ? '' : 's'}.`,
  );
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
