// HTML for the public pages (see build-pages.mjs). Everything stored is escaped
// with esc(). No em dashes in any text.
import { SHOW_CHECKS, SHOW_STICKER_BOX } from './content.mjs';

export const esc = (t) =>
  (t == null ? '' : String(t)).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const escXml = esc;
// Unaccented spelling, for the "bia hoi Tay Ho" people type into Google.
const plain = (t) =>
  String(t || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
// JSON inside <script>: no closing tag can sneak out of it.
const jsonLd = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

function fmtHr(h) {
  h = +h % 24;
  const ap = h < 12 ? 'am' : 'pm';
  return (h % 12 || 12) + ap;
}
const hoursText = (s) => (s.open_h != null && s.close_h != null ? fmtHr(s.open_h) + ' to ' + fmtHr(s.close_h) : '');
const hhmm = (h) => String(Math.floor(+h % 24)).padStart(2, '0') + ':' + String(Math.round((+h % 1) * 60)).padStart(2, '0');
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const km = (d) => (d < 0.05 ? 'next door' : d < 1 ? Math.round((d * 1000) / 50) * 50 + ' m' : d.toFixed(1) + ' km');

// Build-time wording; the page's script updates it for the reader's moment.
function checkinAgo(iso, now) {
  const h = (now - new Date(iso).getTime()) / 3600000;
  if (h < 1) return 'just now';
  if (h < 24) return Math.floor(h) + 'h ago';
  const d = Math.floor(h / 24);
  if (d < 7) return d + (d === 1 ? ' day ago' : ' days ago');
  if (d < 31) return 'over a week ago';
  if (d < 365) return 'over a month ago';
  return 'over a year ago';
}
function relDate(when, now) {
  const t = Date.parse(String(when).slice(0, 10) + 'T00:00:00Z');
  if (isNaN(t)) return '';
  const d = Math.floor((now - t) / 86400000);
  const n = (v, u) => v + ' ' + u + (v === 1 ? '' : 's') + ' ago';
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 7) return n(d, 'day');
  if (d < 30) return n(Math.floor(d / 7), 'week');
  if (d < 365) return n(Math.floor(d / 30), 'month');
  return n(Math.floor(d / 365), 'year');
}
// [check] marks in draft texts: highlighted while texts are drafts, else removed.
const checks = (html) =>
  SHOW_CHECKS
    ? html.replace(/\s*\[check(?::\s*([^\]]*))?\]/g, (m, why) => ` <mark class="check" title="${esc(why || 'Please check')}">check${why ? ': ' + esc(why) : ''}</mark>`)
    : html.replace(/\s*\[check(?::[^\]]*)?\]/g, '');

// Where a spot is, in words: "Tây Hồ, Hanoi", "Outer Hanoi", a town, or Vietnam.
function placeName(v, ctx) {
  const a = v.s.district;
  if (ctx.URBAN.includes(a)) return a + ', Hanoi';
  if (a === ctx.OUTER) return 'Hanoi';
  return v.town || 'Vietnam';
}
const areaLabel = (a) => a; // the app's own area names

// A page: head, header, body, footer.
function layout({ title, description, canonical, image, imageAlt, jsonld, body, icons, ctx, areaLink, mapLink, noindex }) {
  // The icon sheet is hidden by size, like the app's, never display:none: the
  // icons clip their fill (the glass's beer), and a display:none sheet draws
  // them unclipped (a gold block).
  const used = [...icons].map((n) => ctx.icons[n]).filter(Boolean).join('');
  const img = image || ctx.SITE + '/og-card.png';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script>try{var t=localStorage.getItem('theme');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t)}catch(e){}</script>
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex, follow">\n' : ''}<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Bác Hơi">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(img)}">
${imageAlt ? `<meta property="og:image:alt" content="${esc(imageAlt)}">\n` : ''}<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(img)}">
<meta name="theme-color" content="#241b12">
<link rel="icon" href="/favicon.ico">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="apple-touch-icon" href="/icon-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/pages.css">
<script src="/assets/pages.js" defer></script>
${jsonld ? `<script type="application/ld+json">${jsonLd(jsonld)}</script>\n` : ''}</head>
<body>
<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden">${used}</svg>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap top-in">
<a class="brand" href="/"><img src="/icon-192.png" alt="" width="32" height="32">Bác Hơi</a>
<nav aria-label="Bác Hơi">
${areaLink ? `<a class="hide-sm" href="${esc(areaLink.href)}">${esc(areaLink.text)}</a>\n` : ''}<a class="hide-sm" href="/guide/how-to-order/">How to order</a>
<a class="btn btn-gold btn-sm" href="${esc(mapLink || '/')}">Open the map</a>
</nav>
</div></header>
${body}
<footer class="foot"><div class="wrap foot-in">
<p style="margin:0;max-width:520px"><b>Bác Hơi</b> · Vietnam's bia hơi map, born in Hanoi. Spots, ratings and photos are added by the people who drink there. Prices and hours can change. Please drink responsibly.</p>
<nav aria-label="More from Bác Hơi">
${areaLink ? `<a href="${esc(areaLink.href)}">${esc(areaLink.text)}</a>` : ''}<a href="/spots/">All spots</a><a href="/guide/what-is-bia-hoi/">What is bia hơi?</a><a href="/guide/how-to-order/">How to order</a><a href="/terms/">Terms</a><a href="/privacy/">Privacy</a>
</nav>
</div></footer>
</body>
</html>
`;
}

// Icons, recorded per page so only those are put in it.
function iconKit() {
  const used = new Set();
  const ic = (name, cls) => {
    used.add(name);
    return `<svg class="ic${cls ? ' ' + cls : ''}" aria-hidden="true" focusable="false"><use href="#bh-${name}"/></svg>`;
  };
  return { ic, used };
}

// A spot in a list: picture, name, where, rating.
function spotRow(v, ic, meta) {
  const thumb = v.cover
    ? `<img class="thumb" src="${esc(v.cover)}" alt="" width="56" height="56" loading="lazy" decoding="async">`
    : `<span class="thumb">${ic('glass-full')}</span>`;
  return `<a class="card srow" href="/spot/${esc(v.slug)}/">${thumb}<span class="srow-t"><b>${esc(v.title)}</b><span>${esc(meta)}</span></span>${
    v.avg ? `<span class="srow-r" aria-label="Rated ${v.avg.toFixed(1)} out of 5">${v.avg.toFixed(1)}</span>` : ''
  }</a>`;
}

// Meta description: 150 to 160 characters, ending cleanly.
function describe(v, ctx) {
  const s = v.s;
  // Members' words stay as written on the page; in the description (which the
  // build puts together) an em dash becomes a comma, the house style.
  const about = String(s.description || '')
    .replace(/\s*—\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  const bits = [];
  if (s.status === 'perm_closed') bits.push('Closed for good.');
  if (about) bits.push(/[.!?]$/.test(about) ? about : about + '.');
  else bits.push(`${v.title} is a bia hơi in ${placeName(v, ctx)}.`);
  if (s.price_per_glass) bits.push(`${s.price_per_glass} a glass.`);
  if (v.ratingCount) bits.push(`Rated ${v.avg.toFixed(1)} from ${v.ratingCount} review${v.ratingCount === 1 ? '' : 's'}.`);
  if (hoursText(s)) bits.push(`Open ${hoursText(s)}.`);
  if (s.vibes.length) bits.push(s.vibes.slice(0, 3).join(', ') + '.');
  bits.push('Photos, ratings and directions on Bác Hơi.', 'On Bác Hơi, Vietnam’s bia hơi map.', 'Bia hơi in ' + v.s.district + '.');
  let out = '';
  for (const b of bits) {
    const next = out ? out + ' ' + b : b;
    if (next.length > 160) {
      if (!out) break; // a long about text: cut below
      continue; // try a shorter bit
    }
    out = next;
    if (out.length >= 150) break;
  }
  if (out.length > 160 || !out) {
    // a long about text: cut at the last full stop, else at a word
    const cut = (out || bits[0]).slice(0, 159);
    const stop = cut.lastIndexOf('. ');
    out = stop > 90 ? cut.slice(0, stop + 1) : cut.replace(/\s+\S*$/, '') + '…';
  }
  return out;
}

export function spotPage(v, ctx) {
  const { ic, used } = iconKit();
  const s = v.s;
  const now = Date.now();
  const closed = s.status === 'perm_closed';
  const hrs = hoursText(s);
  const area = s.district;
  const areaHref = '/area/' + ctx.areaSlug(area) + '/';
  const place = placeName(v, ctx);
  const appLink = '/?spot=' + encodeURIComponent(s.id);
  const gmaps = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;
  let title = `${v.title}: bia hơi in ${place} | Bác Hơi`;
  if (title.length > 65) title = `${v.title}: bia hơi in ${place.replace(', Hanoi', '')} | Bác Hơi`;
  if (title.length > 70) title = `${v.title} | Bác Hơi`;
  const description = describe(v, ctx);

  // Chips: hours state (worked out on the reader's phone), Verified, top vibes.
  const chips = [
    closed
      ? `<span class="chip chip-shut">Closed for good</span>`
      : s.open_h != null && s.close_h != null
        ? `<span class="chip" data-open="${+s.open_h}" data-close="${+s.close_h}" hidden></span>`
        : '',
    s.verified ? `<span class="chip chip-gold">${ic('verified-full')} Verified</span>` : '',
    s.vibes.length ? `<span class="chip">${esc(s.vibes.slice(0, 3).join(' · '))}</span>` : '',
  ].join('');
  const sub = [s.nickname ? s.name : '', s.address, place].filter(Boolean).join(' · ');
  const hero = v.cover
    ? `<img class="hero-img" src="${esc(v.cover)}" alt="${esc('Photo of ' + v.title)}" width="1280" height="420" fetchpriority="high">`
    : `<div class="hero-ph" aria-hidden="true"><img src="/icon-192.png" alt="" width="96" height="96"></div>`;

  const rating = v.avg
    ? `<span class="score-n">${v.avg.toFixed(1)}${ic('glass-full')}</span><span class="score-t">${v.reviewCount} review${v.reviewCount === 1 ? '' : 's'}<br>Rated by people who drink here</span>`
    : `<span class="score-t"><b style="color:var(--ink)">No ratings yet</b><br>Been here? Rate it in Bác Hơi</span>`;

  const facts = [
    ['price-full', 'Price', s.price_per_glass || 'Unknown', s.price_per_glass ? 'a glass' : 'Not added yet'],
    closed
      ? ['candle-full', 'Status', 'Closed', 'for good']
      : ['hours-full', 'Hours', hrs || 'Not confirmed', hrs ? s.hours_note || 'Every day' : 'Know them? Add them in the app'],
    [
      'lastcheckin-full',
      'Last check-in',
      s.last_checkin_at ? `<time data-ago datetime="${esc(s.last_checkin_at)}">${checkinAgo(s.last_checkin_at, now)}</time>` : 'None yet',
      '',
      true,
    ],
    ['checkin-full', 'This week', v.week ? v.week + ' check-in' + (v.week === 1 ? '' : 's') : 'No check-ins', 'from members at the spot'],
  ];

  const about = s.description
    ? String(s.description)
        .split(/\n+/)
        .filter((p) => p.trim())
        .map((p) => `<p>${esc(p.trim())}</p>`)
        .join('')
    : `<p>${esc(v.title)} is a bia hơi in ${esc(place)}. Nobody has written about it yet: been there? Add a few words in Bác Hơi.</p>`;
  const credits =
    `Added by ${esc(v.addedBy)}` + (v.namedBy ? ` · Named by ${esc(v.namedBy)}` : '');

  const photos = s.photos.slice(0, 5);
  const photosHTML = photos.length
    ? `<section aria-labelledby="ph"><h2 class="s" id="ph">Photos</h2><div class="gal">${photos
        .map(
          (p, i) =>
            `<img src="${esc(p.url)}" alt="${esc(p.caption ? p.caption : 'Photo ' + (i + 1) + ' of ' + v.title)}" width="${i ? 300 : 600}" height="${i ? 150 : 308}" loading="lazy" decoding="async">`,
        )
        .join('')}</div><p class="small muted" style="margin:8px 0 0">${s.photos.length} photo${s.photos.length === 1 ? '' : 's'} from members · <a href="${appLink}">See them all in Bác Hơi</a></p></section>`
    : '';

  const reviews = v.counted.filter((r) => String(r.txt || '').trim()).slice(0, 3);
  const who = (r) => (r.user_id ? r.who || 'A member' : r.former_key ? 'A former member' : 'Anonymous');
  // A category nobody has rated: no bar, just "Not rated yet". No food
  // ratings also gets a line asking people who've eaten there.
  const foodUnrated = v.cats.some((c) => c.key === 'food' && !c.n);
  const ratingsHTML = `<section class="card pad" aria-labelledby="rt"><h2 class="s" id="rt">Ratings</h2>
<div class="bars">${v.cats
    .map((c) =>
      c.n
        ? `<div class="bar"><span>${esc(c.label)}</span><span class="track" aria-hidden="true"><span class="fill" style="width:${Math.round((c.avg / 5) * 100)}%"></span></span><b>${c.avg.toFixed(1)}</b></div>`
        : `<div class="bar"><span>${esc(c.label)}</span><span class="na">Not rated yet</span></div>`,
    )
    .join('')}</div>
${foodUnrated ? `<p class="rate-food">Eaten here? <a href="${appLink}">Rate the food in Bác Hơi</a>.</p>` : ''}
${
  reviews.length
    ? reviews
        .map((r) => {
          const when = r.review_date || r.created_at;
          const a = r._avg;
          return `<article class="rev"><div class="rev-h">${esc(who(r))} <span>${when ? `· <time data-rel datetime="${esc(String(when).slice(0, 10))}">${relDate(when, now)}</time>` : ''}${a ? ' · ' + a.toFixed(1) : ''}</span></div><p>${esc(String(r.txt).trim())}</p></article>`;
        })
        .join('')
    : v.reviewCount
      ? '<p class="muted" style="margin:0">No written reviews yet. Been here? Write one in Bác Hơi.</p>'
      : '<p class="muted" style="margin:0">No reviews yet. Been here? Write the first one in Bác Hơi.</p>'
}
${reviews.length ? `<a class="btn btn-line" style="margin-top:14px" href="${appLink}">${v.reviewCount === 1 ? 'Read the review' : 'Read all ' + v.reviewCount + ' reviews'} in Bác Hơi</a>` : `<a class="btn btn-line" style="margin-top:14px" href="${appLink}">Rate it in Bác Hơi</a>`}
</section>`;

  const hoursHTML = closed
    ? '<p style="margin:0">Closed for good.</p>'
    : hrs
    ? `<ul class="hours">${DAYS.map((d, i) => `<li data-day="${i}"><span>${d}</span><span>${hrs}</span></li>`).join('')}</ul>${
        s.hours_note ? `<p class="small" style="margin:8px 0 0">${esc(s.hours_note)}</p>` : ''
      }<p class="small muted" style="margin:10px 0 0">Bia hơi can run out late. Check for Hết bia in the app before you go.</p>`
    : `<p style="margin:0">Hours not confirmed yet. Know them? <a href="${appLink}">Suggest them in Bác Hơi</a>.</p>`;

  const nearHTML = v.near.length
    ? `<section id="near" style="margin-top:34px" aria-labelledby="nr"><h2 class="s" id="nr">More bia hơi near ${esc(v.title)}</h2><div class="near">${v.near
        .map((n) => spotRow(n, ic, [n.s.nickname ? n.s.name : n.s.district, km(n.km)].filter(Boolean).join(' · ')))
        .join('')}</div>`
    : '<section id="near" style="margin-top:34px">';
  const unaccented = plain(area) !== area ? ` (bia hoi ${plain(area)})` : '';

  // Where: a small map (drawn by pages.js once the card nears the screen, with
  // the app's tiles) with a bar under it, then the address as text and Get
  // directions. A link covers the map and the bar is a link too: both open the
  // spot in Bác Hơi. The bar never covers a pin, and it's the fallback when
  // there's no map (no JavaScript, or the map or its tiles fail to load).
  ic('glass-full'); // the map pins use this icon
  const t = ctx.TILES;
  const mapData = {
    lat: +s.lat,
    lng: +s.lng,
    // The pins follow the app's rules (pinIcon in app.js): closed, else
    // unverified. Hết bia is left out: it passes by morning, and these pages
    // are built once a night.
    closed,
    unverified: !s.verified,
    near: v.near.map((n) => [+n.s.lat, +n.s.lng, n.s.verified ? 0 : 1]),
    tiles: t.url,
    light: t.light,
    darkBase: t.darkBase,
    darkLabels: t.darkLabels,
    maxZoom: t.maxZoom,
    maxNativeZoom: t.maxNativeZoom,
    attr: t.attr,
  };
  const whereHTML = `<section class="card pad where" aria-labelledby="wh"><h2 class="s" id="wh">Where</h2>
<div class="smap-box" role="group" aria-label="${esc('Map showing where ' + v.title + ' is')}">
<div class="smap" data-map="${esc(JSON.stringify(mapData))}"><a class="smap-go" href="${appLink}" tabindex="-1" aria-hidden="true">${ic('areas-full')}</a></div>
<a class="smap-bar" href="${appLink}">${ic('areas-full')}<span class="smap-fb">See it on the map</span><span class="smap-lbl">Open in the map</span><span class="go" aria-hidden="true">${ic('next')}</span></a>
</div>
<div class="where-txt"><div><p class="addr">${esc(s.address || v.title)}</p>
<p class="small muted" style="margin:0">${esc(place)}</p></div>
${closed ? '' : `<a class="btn btn-gold" href="${gmaps}" target="_blank" rel="noopener">${ic('directions')} Get directions</a>`}</div>
</section>`;

  const body = `<main id="main">
<section class="hero">${hero}<div class="wrap hero-txt">
<div class="chips">${chips}</div>
<h1>${esc(v.title)}</h1>
<p class="hero-sub">${esc(sub)}</p>
</div></section>
<div class="wrap">
${
  closed
    ? `<div class="closed" role="note"><b>${ic('candle-full')} Closed for good</b><p style="margin:6px 0 0">This bia hơi has closed${
        s.closed_at ? ' (' + new Date(s.closed_at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }) + ')' : ''
      }. We keep its page so it isn't forgotten. <a href="#near">See open spots nearby</a>.</p></div>`
    : ''
}
<div class="card rbar"><div class="score">${rating}</div>
<div class="acts">
${closed ? '' : `<a class="btn btn-gold" href="${gmaps}" target="_blank" rel="noopener">${ic('directions')} Directions</a>`}
<a class="btn btn-dark" href="${appLink}">Open in Bác Hơi</a>
<button type="button" class="btn btn-line" data-share="${esc(v.url)}" data-title="${esc(v.title + ' on Bác Hơi')}">${ic('share')} <span class="lbl">Share</span></button>
</div></div>
<div class="facts">${facts
    .map(([icon, k, val, x, raw]) => `<div class="card fact"><div class="k">${ic(icon)} ${k}</div><div class="v">${raw ? val : esc(val)}</div>${x ? `<div class="x">${esc(x)}</div>` : ''}</div>`)
    .join('')}</div>
${whereHTML}
<div class="cols">
<div class="main-col" style="display:flex;flex-direction:column;gap:18px;min-width:0">
<section class="card pad about" aria-labelledby="ab"><h2 class="s" id="ab">About</h2>${about}${
    s.vibes.length ? `<div class="vibes">${s.vibes.map((x) => `<span class="vibe">${esc(x)}</span>`).join('')}</div>` : ''
  }<p class="credit">${credits}</p></section>
${photosHTML}
${ratingsHTML}
</div>
<aside style="display:flex;flex-direction:column;gap:18px;min-width:0" aria-label="Where and when">
<section class="card pad" aria-labelledby="oh"><h2 class="s" id="oh" style="font-size:18px">Opening hours</h2>${hoursHTML}</section>
${
  SHOW_STICKER_BOX
    ? `<section class="card pad sticker"><span class="sticker-ico">${ic('glass-full')}</span><div><b>Spotted the sticker?</b><p class="small muted" style="margin:4px 0 0">Scan the Bác Hơi sticker on the table to rate this hơi in seconds.</p></div></section>`
    : ''
}
</aside>
</div>
${nearHTML}
<div class="links"><a class="btn btn-line btn-sm" href="${areaHref}">All bia hơi in ${esc(areaLabel(area))}${esc(unaccented)}</a><a class="btn btn-line btn-sm" href="/guide/what-is-bia-hoi/">What is bia hơi?</a><a class="btn btn-line btn-sm" href="/guide/how-to-order/">How to order bia hơi</a></div>
</section>
</div>
</main>`;

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'BarOrPub',
    name: v.title,
    ...(s.nickname ? { alternateName: s.name } : {}),
    url: v.url,
    image: v.cover || ctx.SITE + '/og-card.png',
    address: {
      '@type': 'PostalAddress',
      ...(s.address ? { streetAddress: s.address } : {}),
      addressLocality: ctx.URBAN.includes(area) || area === ctx.OUTER ? 'Hanoi' : v.town || undefined,
      ...(ctx.URBAN.includes(area) ? { addressRegion: area } : {}),
      addressCountry: 'VN',
    },
    geo: { '@type': 'GeoCoordinates', latitude: +s.lat, longitude: +s.lng },
    ...(s.price_per_glass ? { priceRange: s.price_per_glass + ' a glass' } : {}),
    servesCuisine: 'Vietnamese',
    ...(hrs && !closed
      ? {
          openingHoursSpecification: [
            {
              '@type': 'OpeningHoursSpecification',
              dayOfWeek: DAYS,
              opens: hhmm(s.open_h),
              closes: hhmm(s.close_h),
            },
          ],
        }
      : {}),
    ...(v.ratingCount && v.avg
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: +v.avg.toFixed(1), reviewCount: v.ratingCount, bestRating: 5, worstRating: 1 } }
      : {}),
  };
  return layout({
    title,
    description,
    canonical: v.url,
    image: v.cover,
    imageAlt: v.cover ? 'Photo of ' + v.title : '',
    jsonld: ld,
    body,
    icons: used,
    ctx,
    areaLink: { href: areaHref, text: 'Bia hơi in ' + areaLabel(area) },
    mapLink: appLink,
  });
}

export function areaPage(area, list, intro, ctx) {
  const { ic, used } = iconKit();
  const slug = ctx.areaSlug(area);
  const url = ctx.SITE + '/area/' + slug + '/';
  const open = list.filter((v) => v.s.status === 'active').sort((a, b) => b.avg - a.avg || a.title.localeCompare(b.title));
  const gone = list.filter((v) => v.s.status !== 'active');
  const where = ctx.URBAN.includes(area) ? area + ', Hanoi' : area;
  const un = plain(area) !== area ? ' (bia hoi ' + plain(area) + ')' : '';
  const meta = (v) =>
    [v.avg ? v.ratingCount + ' rating' + (v.ratingCount === 1 ? '' : 's') : 'No ratings yet', v.s.price_per_glass, v.s.nickname ? v.s.name : '']
      .filter(Boolean)
      .join(' · ');
  const title = `Bia hơi in ${where}: ${open.length} spot${open.length === 1 ? '' : 's'} | Bác Hơi`;
  let description = (
    open.length
      ? `${intro} ${open.length} spot${open.length === 1 ? '' : 's'}${un}, with ratings, prices, hours and photos.`
      : `${intro} None here yet: know one? Add it on Bác Hơi.`
  ).replace(/\s+/g, ' ');
  if (description.length > 160) description = description.slice(0, 159).replace(/\s+\S*$/, '') + '…';
  const body = `<main id="main" class="wrap">
<div class="page-head"><h1>Bia hơi in ${esc(area)}</h1>
<p>${esc(intro)}</p>
<p class="muted small">${open.length} open spot${open.length === 1 ? '' : 's'} in ${esc(where)}${esc(un)}.</p>
<div class="links"><a class="btn btn-gold btn-sm" href="/?area=${esc(slug)}">${ic('areas-full')} See ${esc(area)} on the map</a><a class="btn btn-line btn-sm" href="/spots/">All areas</a></div></div>
${
  open.length
    ? `<div class="near" style="margin-top:18px">${open.map((v) => spotRow(v, ic, meta(v))).join('')}</div>`
    : `<p class="card pad" style="margin-top:18px">No bia hơi here yet. Know one? <a href="/">Add it in Bác Hơi</a>.</p>`
}
${
  gone.length
    ? `<section class="area-group"><h2 class="s">Closed for good</h2><div class="near">${gone.map((v) => spotRow(v, ic, 'Closed for good')).join('')}</div></section>`
    : ''
}
<div class="links" style="margin-top:26px"><a class="btn btn-line btn-sm" href="/guide/what-is-bia-hoi/">What is bia hơi?</a><a class="btn btn-line btn-sm" href="/guide/how-to-order/">How to order bia hơi</a></div>
</main>`;
  return layout({
    title,
    description,
    canonical: url,
    body: checks(body),
    icons: used,
    ctx,
    noindex: !list.length,
    jsonld: {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Bia hơi in ' + where,
      itemListElement: open.map((v, i) => ({ '@type': 'ListItem', position: i + 1, url: v.url, name: v.title })),
    },
  });
}

export function spotsPage(byArea, total, ctx) {
  const { ic, used } = iconKit();
  const groups = ctx.AREAS.filter((a) => byArea[a].length)
    .map((a) => {
      const list = [...byArea[a]].sort((x, y) => (y.s.status === 'active') - (x.s.status === 'active') || y.avg - x.avg || x.title.localeCompare(y.title));
      return `<section class="area-group"><h2 class="s"><a href="/area/${ctx.areaSlug(a)}/">${esc(a)}</a> <span>${list.length} spot${list.length === 1 ? '' : 's'}</span></h2><div class="near">${list
        .map((v) => spotRow(v, ic, v.s.status === 'active' ? [v.s.price_per_glass, v.s.nickname ? v.s.name : ''].filter(Boolean).join(' · ') || v.s.district : 'Closed for good'))
        .join('')}</div></section>`;
    })
    .join('\n');
  const body = `<main id="main" class="wrap">
<div class="page-head"><h1>All bia hơi spots</h1><p>Every spot on Bác Hơi, by area: ${total} so far, each added by someone who drinks there.</p>
<div class="links"><a class="btn btn-gold btn-sm" href="/">Open the map</a><a class="btn btn-line btn-sm" href="/guide/what-is-bia-hoi/">What is bia hơi?</a></div></div>
${groups}
</main>`;
  return layout({
    title: `All bia hơi spots in Hanoi and Vietnam (${total}) | Bác Hơi`,
    description: `All ${total} bia hơi spots on Bác Hơi, Vietnam's bia hơi map, by area: Hanoi's urban areas, Outer Hanoi and the rest of Vietnam, with ratings and prices.`,
    canonical: ctx.SITE + '/spots/',
    body,
    icons: used,
    ctx,
  });
}

export function guidePage(g, ctx) {
  const { used } = iconKit();
  const fill = (h) => h.replace('{PRICE_RANGE}', esc(ctx.priceRange));
  const html = g.blocks
    .map(([tag, x]) =>
      tag === 'ul' || tag === 'ol' ? `<${tag}>` + x.map((li) => '<li>' + fill(li) + '</li>').join('') + `</${tag}>` : tag === 'h2' ? '<h2>' + esc(x) + '</h2>' : '<p>' + fill(x) + '</p>',
    )
    .join('\n');
  const body = checks(`<main id="main" class="wrap prose">
<div class="page-head"><h1>${esc(g.title)}</h1></div>
${html}
<div class="links" style="margin-top:26px"><a class="btn btn-gold btn-sm" href="/">Open the map</a><a class="btn btn-line btn-sm" href="/spots/">All spots</a></div>
</main>`);
  return layout({
    title: g.seoTitle,
    description: g.description,
    canonical: ctx.SITE + '/guide/' + g.slug + '/',
    body,
    icons: used,
    ctx,
    jsonld: {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: g.title,
      description: g.description,
      url: ctx.SITE + '/guide/' + g.slug + '/',
      image: ctx.SITE + '/og-card.png',
      publisher: { '@type': 'Organization', name: 'Bác Hơi', url: ctx.SITE + '/' },
    },
  });
}

