/* ============================================================
   CONFIG — Supabase keys, constants, lookup tables
   ============================================================ */
const SUPABASE_URL = 'https://genqahabkjsmnoqbnkob.supabase.co';
// The project's publishable key: public by design (RLS protects the data).
// It goes in the apikey header only, never as "Authorization: Bearer".
const SUPABASE_KEY = 'sb_publishable_bcIJSvJqoIzLGaM97VMYRQ_7Dv2TlLW';
// Read before createClient: Supabase strips the #access_token…&type=signup
// hash once it has stored the session from the email-confirmation link.
const ARRIVED_FROM_EMAIL_CONFIRM = /(?:^#|&)type=signup(?:&|$)/.test(
  location.hash,
);
// supabase-js also sends the key as a Bearer token while nobody is signed in.
// Drop that copy, so the key only travels in apikey. A signed-in person's own
// session token still goes in Authorization, as before.
// When the database can't be reached (no connection, the project over its
// quota, a server error), every read and write gets one plain answer instead
// of the technical one ("Failed to fetch", "exceed_egress_quota"), so whatever
// shows error.message shows words people understand. Sign-in has its own
// wording (authErrorMessage) and is left as it is.
const OFFLINE_MSG = "Can't reach Bác Hơi right now. Please try again in a moment.";
const DB_DOWN_CODE = 'bh_offline';
// 502: the Supabase library retries 503 and 520 by itself, three times over
// several seconds, which would keep the saved copy waiting. A read that fails
// is tried once more here instead, after a second; the project being over its
// quota (402) isn't going to change in a second.
function dbDownResponse() {
  return new Response(
    JSON.stringify({ code: DB_DOWN_CODE, message: OFFLINE_MSG, error: OFFLINE_MSG, statusCode: '502' }),
    { status: 502, headers: { 'Content-Type': 'application/json' } },
  );
}
async function keyOnlyFetch(input, init = {}) {
  const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
  if (headers.get('Authorization') === 'Bearer ' + SUPABASE_KEY) headers.delete('Authorization');
  const url = String(input instanceof Request ? input.url : input);
  if (!/\/(rest|storage|functions)\/v1\//.test(url)) return fetch(input, { ...init, headers });
  const method = String(init.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
  const read = method === 'GET' || method === 'HEAD';
  for (let attempt = 0; ; attempt++) {
    let res = null;
    try {
      res = await fetch(input, { ...init, headers });
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
    }
    if (res && res.status !== 402 && res.status < 500) return res;
    if (!read || attempt || (res && res.status === 402)) return dbDownResponse();
    await new Promise((r) => setTimeout(r, 1000));
  }
}
// A database answer that means it couldn't be reached (see keyOnlyFetch).
function dbDown(error) {
  return !!error && (error.code === DB_DOWN_CODE || /failed to fetch|networkerror|load failed/i.test(error.message || ''));
}
// Every row of a table that can grow. Supabase gives at most 1,000 rows per
// answer and doesn't say when it cuts, so this reads 1,000 at a time, in a
// fixed order (so no row is missed or read twice), until a page comes back
// short. A small table is one request, as before. query: () => a fresh query
// (the select and any filters). order: the columns of a unique, fixed order,
// 'col' or 'col.desc'. Answers { data, error } like a single read.
const PAGE_ROWS = 1000;
const TABLE_ORDER = {
  spots: ['created_at', 'id'],
  reviews: ['created_at', 'id'],
  photos: ['created_at', 'id'],
  profiles: ['id'],
  places: ['id'],
  monthly_awards: ['id'],
  announcements: ['id'],
  review_replies: ['id'],
  lists: ['id'],
  content_reports: ['id'],
  hours_suggestions: ['id'],
  nickname_suggestions: ['id'],
  price_fills: ['id'],
  crawl_completions: ['id'],
  photo_likes: ['photo_id', 'user_id'],
  follows: ['follower_id', 'following_id'],
  list_items: ['list_id', 'spot_id'],
  closure_credits: ['spot_id', 'user_id'],
  nickname_votes: ['suggestion_id', 'user_id'],
};
async function readAllRows(table, query, order) {
  const cols = order || TABLE_ORDER[table] || ['id'];
  const rows = [];
  for (let from = 0; ; from += PAGE_ROWS) {
    let q = query ? query() : db.from(table).select('*');
    cols.forEach((c) => {
      const [col, dir] = c.split('.');
      q = q.order(col, { ascending: dir !== 'desc' });
    });
    let r;
    try {
      r = await q.range(from, from + PAGE_ROWS - 1);
    } catch (e) {
      return { data: null, error: { message: OFFLINE_MSG, code: DB_DOWN_CODE } };
    }
    if (r.error) return { data: null, error: r.error };
    const page = r.data || [];
    rows.push(...page);
    if (page.length < PAGE_ROWS) return { data: rows, error: null };
  }
}
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  global: { fetch: keyOnlyFetch },
});

const NEWCOMER_CHAR_LIMIT = 250;
const QUEST_A_REVIEWS = 2;
const NEWCOMER_PHOTO_LIMIT = 3;

const HANOI = [21.0285, 105.85];
const URBAN_DISTRICTS = [
  'Hoàn Kiếm',
  'Ba Đình',
  'Đống Đa',
  'Hai Bà Trưng',
  'Tây Hồ',
  'Cầu Giấy',
  'Thanh Xuân',
  'Long Biên',
  'Hoàng Mai',
  'Nam Từ Liêm',
  'Bắc Từ Liêm',
  'Hà Đông',
];
// Area labels. The 12 urban areas are Hanoi's old urban districts (before the 2025
// reforms). Outer Hanoi: inside Hanoi but outside those 12. Outside Hanoi: any other
// province. Only the 12 count toward the area badges and the areas-explored tracker.
const OUTER_HANOI = 'Outer Hanoi';
const OUTSIDE_HANOI = 'Outside Hanoi';
const DISTRICTS = [...URBAN_DISTRICTS, OUTER_HANOI, OUTSIDE_HANOI];
// Vietnam's 34 provinces since 1 July 2025, the 15 northern ones first (the
// order the Where picker lists them in). The database keeps the same list.
const PROVINCES = [
  'Hanoi', 'Hải Phòng', 'Quảng Ninh', 'Lào Cai', 'Tuyên Quang', 'Cao Bằng',
  'Lạng Sơn', 'Thái Nguyên', 'Phú Thọ', 'Bắc Ninh', 'Hưng Yên', 'Ninh Bình',
  'Sơn La', 'Điện Biên', 'Lai Châu',
  'Thanh Hóa', 'Nghệ An', 'Hà Tĩnh', 'Quảng Trị', 'Huế', 'Đà Nẵng',
  'Quảng Ngãi', 'Gia Lai', 'Đắk Lắk', 'Khánh Hòa', 'Lâm Đồng', 'Đồng Nai',
  'Tây Ninh', 'Hồ Chí Minh City', 'Đồng Tháp', 'Vĩnh Long', 'Cần Thơ',
  'An Giang', 'Cà Mau',
];
const NORTH_PROVINCES = PROVINCES.slice(0, 15);
// Map data can still give a pre-2025 province: where each merged one went.
const OLD_PROVINCES = {
  'Hà Giang': 'Tuyên Quang', 'Yên Bái': 'Lào Cai', 'Bắc Kạn': 'Thái Nguyên',
  'Vĩnh Phúc': 'Phú Thọ', 'Hòa Bình': 'Phú Thọ', 'Bắc Giang': 'Bắc Ninh',
  'Thái Bình': 'Hưng Yên', 'Hải Dương': 'Hải Phòng', 'Hà Nam': 'Ninh Bình',
  'Nam Định': 'Ninh Bình', 'Quảng Bình': 'Quảng Trị', 'Thừa Thiên Huế': 'Huế',
  'Quảng Nam': 'Đà Nẵng', 'Kon Tum': 'Quảng Ngãi', 'Bình Định': 'Gia Lai',
  'Ninh Thuận': 'Khánh Hòa', 'Đắk Nông': 'Lâm Đồng', 'Bình Thuận': 'Lâm Đồng',
  'Phú Yên': 'Đắk Lắk', 'Bình Dương': 'Hồ Chí Minh City',
  'Bà Rịa - Vũng Tàu': 'Hồ Chí Minh City', 'Bình Phước': 'Đồng Nai',
  'Long An': 'Tây Ninh', 'Sóc Trăng': 'Cần Thơ', 'Hậu Giang': 'Cần Thơ',
  'Bến Tre': 'Vĩnh Long', 'Trà Vinh': 'Vĩnh Long', 'Tiền Giang': 'Đồng Tháp',
  'Bạc Liêu': 'Cà Mau', 'Kiên Giang': 'An Giang',
};
// Hanoi's other 18 old districts and towns: a spot in one of these is Outer Hanoi.
const OUTER_HANOI_DISTRICTS = [
  'Sơn Tây', 'Ba Vì', 'Phúc Thọ', 'Đan Phượng', 'Hoài Đức', 'Quốc Oai',
  'Thạch Thất', 'Chương Mỹ', 'Thanh Oai', 'Thường Tín', 'Phú Xuyên', 'Ứng Hòa',
  'Mỹ Đức', 'Thanh Trì', 'Gia Lâm', 'Đông Anh', 'Sóc Sơn', 'Mê Linh',
];
// Compares place names with or without accents: "Hoàn Kiếm" and "Hoan Kiem" match.
function areaKey(t) {
  return String(t || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
// English place names people type, and what they also search. To add one, add a
// line: 'what people type': ['Words to search', 'More words'].
const SEARCH_ALIASES = {
  'west lake': ['Tây Hồ'],
  'old quarter': ['Hoàn Kiếm'],
  'beer street': ['Tạ Hiện', 'Hoàn Kiếm'],
  'beer corner': ['Tạ Hiện', 'Hoàn Kiếm'],
  'truc bach': ['Trúc Bạch'],
  'french quarter': ['Hoàn Kiếm', 'Hai Bà Trưng'],
};
const VIBES = [
  'Touristy',
  'Local favourite',
  'English-friendly',
  'Lively',
  'Chill',
  'Cheap',
  'Great food',
  'Riverside',
  'Lakeside',
  'Rooftop',
  'Good View',
  'Balcony',
  'Indoor',
  'Outdoor',
  'Air-conditioned',
  'Shaded',
  'Spacious',
  'Live music',
  'Sports on TV',
  'Late night',
  'Good for groups',
  'Street-side',
  'Friendly',
];
const RCATS = [
  ['beer', 'Beer'],
  ['food', 'Food'],
  ['atmosphere', 'Atmosphere'],
  ['clean', 'Cleanliness'],
  ['value', 'Service'],
];
// One list drives every badge: earning (badgesFor), progress bars (badgeProgressList
// and the Quests screen) and Help. `goal` is the count badgeCounts() must reach;
// `sec` is its Quests section (none: not listed there). IDs are saved on profiles,
// so a renamed badge keeps its old ID. Keep the IDs the same as all_badge_ids() in
// the database, or nobody can earn a new badge.
const BADGES = [
  /* Spots */
  { id: 'first_spot', name: 'First Pour', desc: 'Added your first bia hơi spot', goal: 1, sec: 'spots' },
  { id: 'scout', name: 'Scout', desc: 'Added 10 spots to the map', goal: 10, sec: 'spots' },
  { id: 'cartographer', name: 'Cartographer', desc: 'Added 25 spots to the map', goal: 25, sec: 'spots' },
  { id: 'completionist', name: 'Completionist', desc: 'Added 5 spots with every detail filled in: address, price, hours, payment, a vibe, a description and a photo.', goal: 5, sec: 'spots' },
  { id: 'trendsetter', name: 'Trendsetter', desc: 'A spot you added drew 10 different reviewers', goal: 10, sec: 'spots' },
  /* Reviews */
  { id: 'first_review', name: 'First Words', desc: 'Wrote your first review', goal: 1, sec: 'reviews' },
  { id: 'regular', name: 'Opinionated', desc: 'Wrote 10 reviews', goal: 10, sec: 'reviews' },
  { id: 'critic', name: 'Bia Hơi Critic', desc: 'Wrote 30 reviews', goal: 30, sec: 'reviews' },
  { id: 'century_club', name: 'Century Club', desc: 'Wrote 100 reviews', goal: 100, sec: 'reviews' },
  { id: 'pioneer', name: 'Pioneer', desc: 'Wrote the first review on 5 spots.', goal: 5, sec: 'reviews' },
  { id: 'wordsmith', name: 'Wordsmith', desc: 'Wrote 1,500+ words across your reviews', goal: 1500, sec: 'reviews' },
  { id: 'all_rounder', name: 'All-Rounder', desc: 'Rated all 5 categories in 20 reviews', goal: 20, sec: 'reviews' },
  { id: 'beer_sommelier', name: 'Beer Sommelier', desc: 'Rated the beer at 10 different spots', goal: 10, sec: 'reviews' },
  { id: 'foodie', name: 'Foodie', desc: 'Rated the food at 10 different spots', goal: 10, sec: 'reviews' },
  /* Check-ins */
  { id: 'the_usual', name: 'The Usual', desc: 'Checked in at the same spot 5 times', goal: 5, sec: 'checkins' },
  { id: 'hoi_hopper', name: 'Hơi Hopper', desc: 'Checked in at 10 different spots', goal: 10, sec: 'checkins' },
  { id: 'bia_crawl', name: 'Bia Crawl', desc: 'Checked in at 3 different spots in one night (6am to 6am, Hanoi time).', goal: 3, sec: 'checkins' },
  /* Photos */
  { id: 'photographer', name: 'Photographer', desc: 'Uploaded your first photo', goal: 1, sec: 'photos' },
  { id: 'gallery_owner', name: 'Gallery Owner', desc: 'Uploaded 25 photos total', goal: 25, sec: 'photos' },
  { id: 'snapshot_star', name: 'Snapshot Star', desc: 'A photo you uploaded got 15 likes', goal: 15, sec: 'photos' },
  /* Community */
  { id: 'helpful', name: 'Uncle Approved', desc: 'Got 20 helpful votes on your reviews', goal: 20, sec: 'community' },
  { id: 'community_pillar', name: 'Full Uncle', desc: 'Got 50 helpful votes on your reviews', goal: 50, sec: 'community' },
  { id: 'keeper_candle', name: 'Keeper of the Candle', desc: 'Reported a spot as closed, and an admin confirmed it', goal: 1, sec: 'community' },
  /* Lists & saves */
  { id: 'curator', name: 'Curator', desc: 'Made a list with 5 or more spots', goal: 5, sec: 'lists' },
  { id: 'hoarder', name: 'Hoarder', desc: 'Saved 10 spots', goal: 10, sec: 'lists' },
  /* Verified */
  { id: 'verified_spot', name: 'Legit', desc: 'Had one of your spots verified by someone else', goal: 1, sec: 'verified' },
  { id: 'trusted', name: 'Trusted Local', desc: 'Had 10 of your spots verified by others', goal: 10, sec: 'verified' },
  /* Explorer: only Hanoi's 12 urban areas count toward the two area badges */
  { id: 'district_explorer', name: 'City-Wide', desc: 'Checked in or reviewed in 6 of Hanoi’s 12 urban areas', goal: 6, sec: 'explorer' },
  { id: 'all_districts', name: 'Deep in the Districts', desc: 'Checked in or reviewed in all 12 of Hanoi’s urban areas', goal: 12, sec: 'explorer' },
  { id: 'old_quarter', name: 'Old Quarter Crawler', desc: 'Reviewed 15 spots in Hoàn Kiếm', goal: 15, sec: 'explorer' },
  { id: 'tay_ho', name: 'Tây Hồ Regular', desc: 'Reviewed 10 spots in Tây Hồ', goal: 10, sec: 'explorer' },
  /* Time & Vibe */
  { id: 'early_bird', name: 'Early Bird', desc: 'Reviewed 3 places between 9am and noon', goal: 3, sec: 'time' },
  { id: 'golden_hour', name: 'Golden Hours', desc: 'Reviewed 3 places between 5 and 7pm (golden hour)', goal: 3, sec: 'time' },
  { id: 'night_owl', name: 'Night Owl', desc: 'Reviewed 3 places between 10pm and 3am', goal: 3, sec: 'time' },
  { id: 'plastic_stool', name: 'Plastic Stool Regular', desc: 'Reviewed 12 spots tagged Street-side.', goal: 12, sec: 'time' },
  /* Referrals (worked out by referralBadgesFor) */
  { id: 'first_invite', name: 'Bring a Friend', desc: 'Invited 1 friend who joined Bác Hơi' },
  { id: 'crew', name: 'The Crew', desc: 'Invited 3 friends who joined Bác Hơi' },
  { id: 'hype_uncle', name: 'Hype Uncle', desc: 'Invited 5 friends who joined Bác Hơi' },
  /* Onboarding (worked out by familyBadgeFor) */
  {
    id: 'family',
    name: 'Part of the Family',
    desc: 'Finished all 7 welcome steps.',
  },
  /* Legend */
  { id: 'legend', name: 'Bác Hơi Legend', desc: 'Earned 25 other badges.', goal: 25, sec: 'legend' },
];
// Quests screen sections, in order.
// [section, title HTML]: an icon from the set, then the name.
const BADGE_SECTIONS = [
  ['spots', 'pin', 'Spots'],
  ['reviews', 'review', 'Reviews'],
  ['checkins', 'checkin', 'Check-ins'],
  ['photos', 'photos', 'Photos'],
  ['community', 'community', 'Community'],
  ['lists', 'lists', 'Lists & saves'],
  ['verified', 'verified', 'Verified'],
  ['explorer', 'areas', 'Explorer'],
  ['time', 'hours', 'Time & Vibe'],
  ['legend', 'legend', 'Legend'],
].map(([sec, icon, name]) => [sec, ic(icon) + ' ' + name]);
const LEGEND_GOAL = 25;
// The Hall of Fame needs every badge except these, which depend on a spot actually
// closing. The database's claim_title uses the same rule.
const HALL_OF_FAME_EXEMPT = ['keeper_candle'];
const HALL_OF_FAME_COUNT = BADGES.length - HALL_OF_FAME_EXEMPT.length;
function hallOfFameEarned(list) {
  const have = new Set(list || []);
  return BADGES.every((b) => HALL_OF_FAME_EXEMPT.includes(b.id) || have.has(b.id));
}

/* ============================================================
   STATE — runtime variables
   ============================================================ */
let spots = [];
// Settles once start-up has the spots (true) or can't get them (false). A map
// link pasted in Search before then waits for it, so a spot already on the map
// is found, not offered as new.
let spotsIn = null,
  spotsLoaded = false;
const spotsReady = new Promise((r) => (spotsIn = r));
let cur = null; // current user: { id, name, role, since, email }
const profilesCache = {}; // uuid → profile, for fast lookups
const repliesCache = {}; // reviewId → [replies]
let monthlyAwards = []; // rows from monthly_awards (repeatable ×N awards)
let notifs = []; // this user's notifications
const APP_VERSION = '0.58.0';
// Capture a ?ref=CODE invite link into localStorage so it survives until signup,
// without clobbering an already-stored code on a later ref-less visit.
(function () {
  try {
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref && !localStorage.getItem('bhRefCode'))
      localStorage.setItem('bhRefCode', ref.trim());
  } catch (e) {}
})();
const MONTHLY_AWARDS = [
  { type: 'photo', icon: 'cover', name: 'Photo of the Month', prestigeName: 'Gallery Legend' },
  { type: 'reviewer', icon: 'review', name: 'Reviewer of the Month', prestigeName: 'Review Legend' },
  { type: 'explorer', icon: 'pin', name: 'Explorer of the Month', prestigeName: 'Explorer Legend' },
];
const AWARD_PRESTIGE = 10; // wins needed for a prestige badge
// A monthly award in a small metal cap, like the leaderboard's 1-2-3 caps.
// Not won yet: a faded silver cap. Won: bronze, then silver from 5 wins, then
// gold with the columns (prestige) at AWARD_PRESTIGE.
const AWARD_METALS = {
  gold: ['#ffd86b', '#b98a00'],
  silver: ['#e4e4e0', '#8d8d88'],
  bronze: ['#e0a46c', '#8a5225'],
};
const CAP_CRIMP =
  'M11.33 2.45Q12.00 1.80 12.67 2.45Q13.34 3.10 14.17 2.68Q15.01 2.25 15.46 3.07Q15.90 3.89 16.83 3.73Q17.75 3.57 17.93 4.49Q18.12 5.40 19.05 5.52Q19.97 5.64 19.88 6.57Q19.79 7.50 20.64 7.89Q21.49 8.27 21.13 9.14Q20.77 10.00 21.47 10.62Q22.17 11.24 21.57 11.96Q20.97 12.67 21.46 13.47Q21.94 14.27 21.16 14.78Q20.38 15.29 20.61 16.19Q20.83 17.10 19.93 17.36Q19.04 17.61 18.99 18.54Q18.94 19.48 18.00 19.46Q17.07 19.44 16.75 20.31Q16.43 21.19 15.54 20.90Q14.65 20.60 14.09 21.34Q13.52 22.09 12.76 21.54Q12.00 21.00 11.24 21.54Q10.48 22.09 9.91 21.34Q9.35 20.60 8.46 20.90Q7.57 21.19 7.25 20.31Q6.93 19.44 6.00 19.46Q5.06 19.48 5.01 18.54Q4.96 17.61 4.07 17.36Q3.17 17.10 3.39 16.19Q3.62 15.29 2.84 14.78Q2.06 14.27 2.54 13.47Q3.03 12.67 2.43 11.96Q1.83 11.24 2.53 10.62Q3.23 10.00 2.87 9.14Q2.51 8.27 3.36 7.89Q4.21 7.50 4.12 6.57Q4.03 5.64 4.95 5.52Q5.88 5.40 6.07 4.49Q6.25 3.57 7.17 3.73Q8.10 3.89 8.54 3.07Q8.99 2.25 9.83 2.68Q10.66 3.10 11.33 2.45Z';
function awardCapHTML(a, wins) {
  const pr = wins >= AWARD_PRESTIGE;
  const metal = pr ? 'gold' : wins >= 5 ? 'silver' : wins > 0 ? 'bronze' : 'silver';
  const [fill, edge] = AWARD_METALS[metal];
  return (
    '<svg class="award-cap' +
    (wins > 0 ? '' : ' unwon') +
    '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' +
    CAP_CRIMP +
    '" fill="' +
    fill +
    '" stroke="' +
    edge +
    '" stroke-width="1.2" stroke-linejoin="round"/><circle cx="12" cy="12" r="6.6" fill="none" stroke="' +
    edge +
    '" stroke-width="1"/><svg x="7.2" y="7.2" width="9.6" height="9.6"><use href="#bh-' +
    icName(pr ? 'prestige' : a.icon) +
    '"/></svg></svg>'
  );
}

/* ============================================================
   DB CONVERTERS — Supabase row → app object
   ============================================================ */
function dbToSpot(s) {
  return {
    id: s.id,
    name: s.name,
    nickname: s.nickname || '',
    nicknameBy: s.nickname_by || null,
    nicknameSetAt: s.nickname_set_at || null,
    lat: s.lat,
    lng: s.lng,
    district: s.district || '',
    province: s.province || '',
    placeId: s.place_id == null ? null : s.place_id,
    address: s.address || '',
    pricePerGlass: s.price_per_glass || '',
    openH: s.open_h,
    closeH: s.close_h,
    hoursNote: s.hours_note || '',
    payment: s.payment || '',
    vibes: s.vibes || [],
    desc: s.description || '',
    status: s.status || 'active',
    createdBy: s.created_by || 'anon',
    createdAt: s.created_at,
    verified: s.verified || false,
    verifiedBy: s.verified_by || null,
    verifiedAt: s.verified_at || null,
    reports: s.reports || [],
    cover_photo_url: s.cover_photo_url || null,
    lastCheckinAt: s.last_checkin_at || null,
    hetBiaAt: s.het_bia_at || null,
    atRisk: s.at_risk || false,
    closedAt: s.closed_at || null,
    closedNote: s.closed_note || '',
    reviews: (s.reviews || []).map(dbToReview),
  };
}
// An icon from the design kit's sprite (pasted once into index.html). Lines use
// currentColor; size with CSS. Decorative: the button or text beside it carries
// the meaning, so icon-only buttons need their own aria-label.
// Fill rule (18 Dec): icons are always full, except these, which are half when
// off and full when on (callers pass 'NAME' or 'NAME-full'). Verified: half seal
// on unverified spots, full seal on verified ones.
// (Kept inside the function: ic() runs at the top of this file, before constants
// further down exist.)
// Phone or desktop layout. index.html works it out before the page draws (the
// Layout setting, then touch or mouse, then width) and puts lay-phone or
// lay-desk on <html>; lay-compact adds the phone tab bar. These just read it.
function isPhoneLayout() {
  return document.documentElement.classList.contains('lay-phone');
}
function isCompactLayout() {
  return document.documentElement.classList.contains('lay-compact');
}
function icName(name) {
  if (/-full$/.test(name) || ['nearme', 'helpful', 'like', 'filters', 'verified'].includes(name))
    return name;
  const memo = (icName.full = icName.full || {});
  if (!(name in memo)) memo[name] = !!document.getElementById('bh-' + name + '-full');
  return memo[name] ? name + '-full' : name;
}
function ic(name, cls) {
  name = icName(name);
  return (
    '<svg class="ic' +
    (cls ? ' ' + cls : '') +
    '" aria-hidden="true" focusable="false"><use href="#bh-' +
    name +
    '"/></svg>'
  );
}
// A badge's bottle cap from the design kit. state: 'earned', 'locked' or
// 'progress' (p from 0 to 1: the locked cap with beer filled to that level).
// Size with a class: .cap (grids), .cap-lg (popup), .cap-sm / .cap-xs (flair).
const CAP_DIR = 'assets/design-kit/badges/';
function capHTML(id, state, p, cls) {
  const filling = state === 'progress' && p > 0 && p < 1;
  return (
    '<img class="cap' +
    (cls ? ' ' + cls : '') +
    '" src="' +
    CAP_DIR +
    id +
    (state === 'earned' ? '' : '-locked') +
    '.svg" alt="" aria-hidden="true" decoding="async" loading="lazy"' +
    (filling ? ' data-cap="' + id + '" data-p="' + p.toFixed(3) + '"' : '') +
    '>'
  );
}
// The cap for a row of badgeProgressList: earned, filling up, or locked and empty.
function badgeCapFor(x, cls) {
  return capHTML(
    x.badge.id,
    x.isEarned ? 'earned' : x.progress > 0 ? 'progress' : 'locked',
    x.progress,
    cls,
  );
}
// A filling-up cap is drawn from the kit's two files, as the kit README says:
// the locked cap without its padlock, beer up to the level (y = 100.5 - 81 x
// progress) and the picture at 95%. Each image starts as the locked cap and
// swaps in once both files have loaded.
const _capText = {}; // id → Promise<{ locked, earned } | null>
function capFiles(id) {
  if (!_capText[id]) {
    const get = (f) =>
      fetch(CAP_DIR + f + '.svg').then((r) => (r.ok ? r.text() : null));
    _capText[id] = Promise.all([get(id + '-locked'), get(id)])
      .then(([locked, earned]) => (locked && earned ? { locked, earned } : null))
      .catch(() => null);
  }
  return _capText[id];
}
function capProgressSVG(t, p) {
  const glyph = (t.earned.match(
    /<circle cx="60" cy="60" r="40\.5" fill="#[0-9a-fA-F]{6}"\/>([\s\S]*?)<circle cx="60" cy="60" r="40\.5" fill="url\(#\w+e\)"\/>/,
  ) || [])[1];
  if (!glyph || t.locked.indexOf('translate(0 100.5)') < 0) return null;
  return t.locked
    .replace('translate(0 100.5)', 'translate(0 ' + (100.5 - 81 * p).toFixed(1) + ')')
    .replace(
      /<g opacity="0\.35">[\s\S]*?<\/g>(<circle cx="60" cy="60" r="40\.5" fill="url)/,
      (m, gloss) =>
        '<g opacity="0.95">' +
        glyph.split('#f5b301').join('rgba(36,29,20,0.55)') +
        '</g>' +
        gloss,
    )
    .replace(/<g transform="translate\(84 78\)">[\s\S]*<\/g>(\s*<\/svg>\s*)$/, '$1');
}
function fillCaps() {
  document.querySelectorAll('img[data-cap]').forEach((img) => {
    const id = img.dataset.cap,
      p = +img.dataset.p;
    img.removeAttribute('data-cap');
    capFiles(id).then((t) => {
      const svg = t && capProgressSVG(t, p);
      if (svg) img.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
    });
  });
}
/* ── REWARD MOMENTS (design kit css/reward-moments.css) ──
   The beer fills when something good happens. Each moment swaps an icon already
   on screen for an inline copy (CSS can't reach inside <use>) and plays once.
   Off when motionReduced(): Animations Off, or Follow system on a phone that
   reduces motion. [icon, classes] */
const REWARDS = {
  helpful: ['helpful-full', 'is-fill is-pop is-confetti'],
  like: ['like-full', 'is-fill is-pop is-confetti'],
  checkin: ['checkin-full', 'is-fill is-stamp'],
  save: ['save-full', 'is-fill is-pop'],
  firstSpot: ['pin-full', 'is-fill is-pop is-confetti'],
  hetbia: ['hetbia-report', 'is-drain'],
  verified: ['verified-full', 'is-fill is-pop is-confetti is-light'],
};
// Eight bits: gold, teal, red, cream, blue.
const CONFETTI = [
  [-34, -40, 120, '#f5b301'],
  [32, -42, -100, '#17a398'],
  [-44, -4, 210, '#d9443a'],
  [42, -8, -150, '#fff4d6'],
  [-24, 32, 80, '#3b82c4'],
  [26, 30, -60, '#f5b301'],
  [-6, -52, 160, '#17a398'],
  [8, 44, -120, '#d9443a'],
];
function confettiHTML() {
  return (
    '<span class="bh-confetti" aria-hidden="true">' +
    CONFETTI.map(
      ([x, y, r, c]) =>
        '<i style="--dx:' + x + 'px;--dy:' + y + 'px;--r:' + r + 'deg;background:' + c + '"></i>',
    ).join('') +
    '</span>'
  );
}
// An icon from the sprite as inline SVG, so its beer (.lvl) can move.
function icInline(name, cls) {
  const sym = document.getElementById('bh-' + name);
  if (!sym) return ic(name, cls);
  return (
    '<svg class="ic' +
    (cls ? ' ' + cls : '') +
    '" viewBox="' +
    sym.getAttribute('viewBox') +
    '" aria-hidden="true" focusable="false">' +
    sym.innerHTML +
    '</svg>'
  );
}
function playOn(el, classes) {
  el.classList.remove('is-fill', 'is-pop', 'is-flip', 'is-stamp', 'is-confetti', 'is-drain', 'is-light', 'is-district');
  void el.offsetWidth; // restart the animation
  el.classList.add(...classes.split(' '));
}
// Plays moment m on an icon (<svg class="ic">) on screen. Returns the wrapper.
function playReward(svgEl, m) {
  const r = REWARDS[m];
  if (!svgEl || !r || motionReduced()) return null;
  const cls = (svgEl.getAttribute('class') || 'ic').replace(/^ic\s*/, '');
  const vb = (document.getElementById('bh-' + r[0]) || svgEl).getAttribute('viewBox') || '';
  const wrap = document.createElement('span');
  wrap.className = 'bh-reward';
  // Travel: 200 for the 256-unit Phosphor icons, 16 for the 24-unit custom ones.
  wrap.style.setProperty('--bh-travel', +vb.split(' ')[3] > 100 ? '200px' : '16px');
  wrap.innerHTML =
    icInline(r[0], cls) +
    (m === 'hetbia' ? '<span class="bh-drained">' + icInline('hetbia', cls) + '</span>' : '') +
    (/confetti/.test(r[1]) ? confettiHTML() : '');
  svgEl.replaceWith(wrap);
  playOn(wrap, r[1]);
  return wrap;
}
// Waits briefly for a re-rendered icon to appear, then plays on it.
function rewardWhen(find, m) {
  if (motionReduced()) return;
  let tries = 0;
  (function look() {
    const el = find();
    if (el) playReward(el, m);
    else if (++tries < 20) setTimeout(look, 50);
  })();
}

// Screens are built as HTML strings in many places, so watch for new caps.
new MutationObserver(() => {
  if (document.querySelector('img[data-cap]')) fillCaps();
}).observe(document.documentElement, { childList: true, subtree: true });
// A rating: the score, then the glass ("4.5" then the glass icon).
function scoreGlass(avg) {
  return avg.toFixed(1) + ic('glass', 'ic-rate');
}
// A spot has a sign name (name) and may have a nickname: what regulars call it.
// Works on app spots and on raw database rows (both have name and nickname).
function spotTitle(s) {
  return (s && (s.nickname || s.name)) || '';
}
// "Sign name (Nickname)", for admin screens: the real name first.
function spotAdminName(s) {
  if (!s) return '';
  return s.nickname ? s.name + ' (' + s.nickname + ')' : s.name || '';
}
// "Nickname (Sign name)", for share text.
function spotFullName(s) {
  if (!s) return '';
  return s.nickname ? s.nickname + ' (' + s.name + ')' : s.name || '';
}
// Escaped title for lists: the nickname, with the sign name small underneath.
function spotTitleHTML(s) {
  return (
    esc(spotTitle(s)) +
    (s && s.nickname ? '<span class="sign-name">' + esc(s.name) + '</span>' : '')
  );
}
function checkinAgo(iso) {
  if (!iso) return '';
  const ms = Date.now() - new Date(iso).getTime();
  const h = ms / 3600000;
  if (h < 1) return 'just now';
  if (h < 24) return Math.floor(h) + 'h ago';
  const d = h / 24;
  if (d < 7)
    return Math.floor(d) + (Math.floor(d) === 1 ? ' day ago' : ' days ago');
  if (d < 31) return 'over a week ago';
  if (d < 365) return 'over a month ago';
  return 'over a year ago';
}
// Quests are introduced here, after a first check-in, not on the welcome card.
async function introduceQuests() {
  try {
    if (localStorage.getItem('bhQuestsIntro')) return;
    const ids = await myCheckedInSpotIds(cur.id);
    if (ids.length !== 1) return;
    localStorage.setItem('bhQuestsIntro', '1');
  } catch (e) {
    return;
  }
  modal(
    '<div style="text-align:center"><div style="font-size:42px;margin-bottom:6px">' + ic('cap-full') + '</div>' +
      '<h2 style="margin:0 0 8px">Nice, your first check-in!</h2>' +
      '<p style="font-size:14px;color:var(--muted);margin:0 0 14px">Checking in, reviewing and adding spots all earn badges. See what you can go for next.</p>' +
      '<button class="btn-gold" style="width:100%" onclick="closeModal();showQuests()">See Badges &amp; Quests</button>' +
      '<button class="btn-line" style="width:100%;margin-top:8px" onclick="closeModal()">Not now</button></div>',
  );
}
/* ── HẾT BIA: beer's run out flag ── */
function hetBiaBoxHTML(s) {
  if (s.status !== 'active') return '';
  const on = hetBiaActive(s);
  return (
    '<div class="het-bia-box' +
    (on ? ' on' : '') +
    '"><span>' +
    (on
      ? '<b>' + ic('hetbia') + ' ' + hetBiaLabel(s) + '</b><br>A member reported the beer has run out.'
      : "Has the beer run out here?") +
    '</span><button class="btn-line btn-sm" style="font-size:12px" onclick="setHetBia(\'' +
    s.id +
    "'," +
    !on +
    ')">' +
    (on ? ic('glass') + " Beer's back" : ic('hetbia-report') + ' Mark Hết bia') +
    '</button></div>'
  );
}
function setHetBia(spotId, on) {
  if (offlineBlock()) return;
  if (!cur) {
    authModal(false);
    return;
  }
  const s = byId(spotId);
  if (!s || window._hetBiaBusy) return;
  if (!navigator.geolocation) {
    showToast('Location not available on this device.');
    return;
  }
  window._hetBiaBusy = true;
  showToast(ic('locate') + ' Checking your location…', 2000);
  navigator.geolocation.getCurrentPosition(
    async (p) => {
      try {
        const d = dist(p.coords.latitude, p.coords.longitude, s.lat, s.lng);
        if (d > 0.25) {
          showToast(hetBiaTooFar(on, d), 3500);
          return;
        }
        const { data, error } = await db.rpc('set_het_bia', {
          p_spot_id: spotId,
          p_on: on,
          p_lat: p.coords.latitude,
          p_lng: p.coords.longitude,
        });
        if (error) {
          showToast("Couldn't update that. Please try again.", 3500);
          return;
        }
        if (data === 'too many') {
          showToast("You've made a lot of changes. Please try again later.", 4000);
          return;
        }
        if (data === 'too far') {
          showToast(hetBiaTooFar(on, d), 3500);
          return;
        }
        if (data !== 'ok' && data !== 'already') {
          showToast("Couldn't update that. Please try again.", 3500);
          return;
        }
        // Read it back: on 'already', someone else may have flagged it first.
        const { data: row } = await db
          .from('spots')
          .select('het_bia_at')
          .eq('id', spotId)
          .maybeSingle();
        if (row) s.hetBiaAt = row.het_bia_at || null;
        drawMarkers();
        const shown = showDetail(spotId);
        // Marking only: the glass drains, then the slash fades in.
        if (on && hetBiaActive(s))
          Promise.resolve(shown).then(() =>
            rewardWhen(() => document.querySelector('.het-bia-box.on b svg.ic'), 'hetbia'),
          );
        showToast(on ? ic('hetbia') + ' Marked Hết bia. Thanks for the tip!' : ic('glass-full') + " Beer's back. Thanks!");
      } finally {
        window._hetBiaBusy = false;
      }
    },
    () => {
      window._hetBiaBusy = false;
      showToast('Could not get your location. Please allow location access.', 3500);
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
  );
}
function hetBiaTooFar(on, km) {
  return (
    'You need to be at the spot to ' +
    (on ? 'mark Hết bia' : "say the beer's back") +
    ": you're " +
    (km < 1 ? Math.round(km * 1000) + 'm' : km.toFixed(1) + 'km') +
    ' away.'
  );
}
// Your own recent check-ins (spot id -> time), for the Check in button's full state.
// Check-ins are private, so this only ever holds the signed-in person's.
const CHECKIN_WINDOW_MS = 8 * 3600 * 1000;
let _myCheckins = null;
async function loadMyCheckins() {
  if (!cur) {
    _myCheckins = null;
    return;
  }
  const uid = cur.id;
  try {
    // The last 8 hours, or since 6am in Hanoi if that's longer (a Bia crawl
    // counts a stop checked into earlier tonight as done).
    const now = Date.now();
    const since = new Date(Math.min(now - CHECKIN_WINDOW_MS, last6amHanoi(now))).toISOString();
    const { data } = await db
      .from('check_ins')
      .select('spot_id,created_at')
      .eq('user_id', uid)
      .gte('created_at', since);
    if (!cur || cur.id !== uid) return;
    _myCheckins = {};
    (data || []).forEach((r) => {
      if (!_myCheckins[r.spot_id] || r.created_at > _myCheckins[r.spot_id]) _myCheckins[r.spot_id] = r.created_at;
    });
    const open = document.querySelector('#sidebarBody .sv[data-spot]');
    if (open && _myCheckins[open.dataset.spot]) {
      const b = open.querySelector('.sv-btn-checkin');
      if (b) b.innerHTML = checkInLabel(open.dataset.spot);
    }
  } catch (e) {}
}
function checkedInRecently(spotId) {
  const t = _myCheckins && _myCheckins[spotId];
  return !!t && Date.now() - Date.parse(t) < CHECKIN_WINDOW_MS;
}
function checkInLabel(spotId) {
  return checkedInRecently(spotId)
    ? ic('checkin-full') + ' Checked in'
    : ic('checkin') + ' Check in';
}
// via 'crawl': from the Bia crawl card. The same check-in; the stop then counts
// as done, and once its moments have closed the crawl shows the next stop.
async function checkIn(spotId, via) {
  if (offlineBlock()) return;
  const crawl = via === 'crawl';
  if (!cur) {
    joinPrompt('checkin', spotId, crawl ? 'crawl' : null);
    return;
  }
  const s = byId(spotId);
  if (!s) return;
  if (!navigator.geolocation) {
    showToast('Location not available on this device.');
    return;
  }
  showToast(ic('locate') + ' Checking your location…', 2000);
  navigator.geolocation.getCurrentPosition(
    async (p) => {
      const d = dist(p.coords.latitude, p.coords.longitude, s.lat, s.lng);
      if (d > 0.25) {
        showToast(
          "You need to be at the spot to check in. You're " +
            (d < 1 ? Math.round(d * 1000) + 'm' : d.toFixed(1) + 'km') +
            ' away.',
          3500,
        );
        return;
      }
      try {
        const since = new Date(Date.now() - 8 * 3600 * 1000).toISOString();
        const { data: recent } = await db
          .from('check_ins')
          .select('id,created_at')
          .eq('spot_id', spotId)
          .eq('user_id', cur.id)
          .gte('created_at', since)
          .limit(1);
        if (recent && recent.length) {
          // Its time, for the Bia crawl's end ("18:05").
          if (recent[0].created_at) (_myCheckins = _myCheckins || {})[spotId] = recent[0].created_at;
          showToast('You already checked in here recently. ' + ic('checkin-full'));
          if (crawl) {
            crawlCheckedIn(spotId);
            crawlShowOn(true);
          }
          return;
        }
      } catch (e) {}
      // The places you'd been to before, for the New place stamp.
      await ensureMyVisits();
      const beenBefore = myBeenSet();
      const { data: result, error } = await db.rpc('check_in', {
        p_spot_id: spotId,
        p_lat: p.coords.latitude,
        p_lng: p.coords.longitude,
      });
      if (error) {
        showToast(
          'Could not check in: ' + (error.message || error.code || 'unknown error'),
          5000,
        );
        return;
      }
      if (result === 'too soon') {
        showToast('You already checked in here recently. ' + ic('checkin-full'));
        if (crawl) {
          crawlCheckedIn(spotId);
          crawlShowOn(true);
        }
        return;
      }
      if (result === 'too far') {
        showToast(
          "You need to be at the spot to check in. You're " +
            (d < 1 ? Math.round(d * 1000) + 'm' : d.toFixed(1) + 'km') +
            ' away.',
          3500,
        );
        return;
      }
      if (result !== 'ok') {
        showToast('Could not check in. Please try again.', 3500);
        return;
      }
      s.lastCheckinAt = new Date().toISOString();
      (_myCheckins = _myCheckins || {})[spotId] = s.lastCheckinAt;
      if (crawl) crawlCheckedIn(spotId);
      if (myVisitsKnown(cur.id))
        _myVisitCheckins.list.push({ spotId, t: Date.now() });
      // The check-in moment, in order: the tick on the Check in button, then the
      // "You're checked in" sheet. Once it closes (and any rating or hours form
      // opened from it): a New place stamp, badges, the first check-in's
      // Badges & Quests card, then the install offer. One at a time.
      _ciPending = true; // the stamp and badges wait from now on
      const question = ciQuestion(s);
      districtStampIfNew(s, beenBefore, 'check-in', 900);
      const stampDone = _stampP;
      const badgesDone = new Promise((res) =>
        setTimeout(() => checkBadges().then(res, res), motionReduced() ? 0 : 1300),
      );
      // Checking in from the peek leaves it a peek.
      const shown = document.getElementById('sidebar').classList.contains('peek')
        ? peekDetail(spotId, true)
        : showDetail(spotId);
      Promise.resolve(shown).then(() =>
        rewardWhen(
          () => document.querySelector('button[onclick="checkIn(\'' + spotId + '\')"] svg.ic'),
          'checkin',
        ),
      );
      // What's on screen now: if something else has been opened by the time the
      // sheet is ready, it isn't opened over it (the check-in still counts).
      const view = _navSig;
      const sheetClosed = new Promise((res) =>
        setTimeout(() => question.then((q) => ciOpen(s, q, res, view)), motionReduced() ? 0 : 700),
      );
      sheetClosed
        .then(() => Promise.all([stampDone, badgesDone]))
        .then(() => momentsWait())
        .then(() => introduceQuests())
        .then(() => momentsWait(true))
        .then(() => {
          if (crawl) crawlAfterCheckIn(spotId);
          return window.offerInstall();
        });
    },
    () => {
      showToast(
        'Could not get your location. Please allow location access.',
        3500,
      );
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
  );
}
/* ── CHECK-IN SHEET ──
   After a check-in works: "You're checked in", the spot's name and at most one
   question about something the spot is missing, the first that fits:
     a. no price: "How much is a glass here?" (Add a spot's price choices),
        saved at once with fill_missing_price, with Change for a wrong tap;
     b. no hours: a button to the hours form (left out when your suggestion
        for this spot is still waiting);
     otherwise no question. Then Rate this Hơi (or Your rating) and Not now.
   It never shows at any other time. X, Not now, a tap outside, a swipe down and
   Back all close it, and nothing is asked again for that visit. If the price
   function isn't in the database yet, the price question is skipped. */
let _ci = null; // { sid, q, busy, price, res }
let _ciPending = false; // a check-in worked and its sheet is about to open
let _priceFn; // true once the price function answered; false if it's missing
// Is the price function there? Asked with an empty price, which it refuses
// before looking at anything, so nothing is saved.
async function priceFnReady(sid) {
  if (_priceFn !== undefined) return _priceFn;
  try {
    const call = db.rpc('fill_missing_price', { p_spot_id: sid, p_price: '' });
    const r = await ciInTime(call, { late: true });
    if (r.late) return false; // slow: skip it this time, ask again next time
    if (!r.error && typeof r.data === 'string') return (_priceFn = true);
    const m = (r.error && (r.error.code + ' ' + r.error.message)) || '';
    if (/PGRST202|42883|404|Could not find the function/i.test(m)) _priceFn = false;
    return false;
  } catch (e) {
    return false;
  }
}
function spotHasPrice(s) {
  return !!String(s.pricePerGlass || '').trim();
}
// The question for this check-in. The two database checks run side by side,
// each given at most 2.5 seconds, so the sheet (and the stamp and badges after
// it) never waits long; a check that's slower skips its question.
const CI_CHECK_MS = 2500;
function ciInTime(p, fallback) {
  return Promise.race([p, new Promise((res) => setTimeout(() => res(fallback), CI_CHECK_MS))]);
}
async function ciQuestion(s) {
  if (!s || s.status !== 'active') return null;
  const noHours = s.openH == null || s.closeH == null || s.openH === '' || s.closeH === '';
  const priceP = spotHasPrice(s) ? Promise.resolve(false) : priceFnReady(s.id);
  const hoursP = !noHours
    ? Promise.resolve(false)
    : canSetHours(s)
      ? Promise.resolve(true)
      : ciInTime(
          Promise.resolve(
            db
              .from('hours_suggestions')
              .select('id')
              .eq('spot_id', s.id)
              .eq('user_id', cur.id)
              .eq('status', 'pending')
              .limit(1),
          ).then(
            ({ data, error }) => !error && !(data || []).length,
            () => false,
          ),
          false,
        );
  if (await priceP) return 'price';
  if (await hoursP) return 'hours';
  return null;
}
// "15,000₫" -> "15k"
function priceK(p) {
  const n = parseInt(String(p || '').replace(/[^\d]/g, ''), 10);
  return n >= 1000 ? Math.round(n / 1000) + 'k' : String(p || '');
}
function ciOpen(s, q, res, view) {
  // Something else opened meanwhile (the rating screen, another spot, a form,
  // the menu): no sheet over it. The stamp and badges still follow.
  const busy =
    view !== _navSig ||
    !!document.getElementById('rateScreen') ||
    !!document.getElementById('modal') ||
    document.documentElement.classList.contains('drawer-on') ||
    !document.querySelector(`#sidebarBody > .sv[data-spot="${s.id}"]`);
  if (!cur || busy || document.getElementById('ciSheet')) {
    _ciPending = false;
    return res();
  }
  momentsStepAside();
  // "Checking your location…" and any other small message go: none sits on the sheet.
  clearTimeout(window._toastT);
  const toast = document.getElementById('badgeToast');
  if (toast) toast.classList.remove('show');
  _ci = { sid: s.id, q, busy: false, price: null, res, opener: document.activeElement };
  navPush('checkin:' + s.id);
  const rate = canRateSpot(s)
    ? `<button type="button" class="btn-gold ci-rate" onclick="ciGo('rate')">${ic('glass')} ${rateLabel(s, true)}</button>`
    : '';
  const el = document.createElement('div');
  el.id = 'ciSheet';
  el.className = 'ci';
  el.onclick = (e) => {
    if (e.target === el) ciClose();
  };
  el.innerHTML = `<div class="ci-panel" role="dialog" aria-modal="true" aria-labelledby="ciTitle">
    <div class="ci-grab" aria-hidden="true"></div>
    <div class="ci-head">
      <span class="ci-ico" aria-hidden="true">${ic('success-full')}</span>
      <div class="ci-titles"><h2 id="ciTitle" tabindex="-1">You're checked in</h2><div class="ci-spot">${esc(spotTitle(s))}</div></div>
      <button type="button" class="ci-x" onclick="ciClose()" aria-label="Close">${ic('close')}</button>
    </div>
    ${q ? '<div class="ci-q" id="ciQ"></div>' : ''}
    <div class="ci-btns">${rate}<button type="button" class="btn-line ci-later" onclick="ciClose()">Not now</button></div>
  </div>`;
  el.addEventListener('keydown', ciKey);
  document.body.appendChild(el);
  ciPaint();
  ciSwipe(el.querySelector('.ci-panel'));
  requestAnimationFrame(() => el.classList.add('show'));
  document.getElementById('ciTitle').focus({ preventScroll: true });
}
// The question, as it stands: asking, saving, thanked, or not saved.
function ciPaint(state, msg) {
  const box = document.getElementById('ciQ');
  const t = _ci;
  if (!box || !t) return;
  const s = byId(t.sid);
  if (t.q === 'hours') {
    box.innerHTML =
      '<div class="ci-qtitle">Do you know when it opens and closes?</div>' +
      `<button type="button" class="btn-line ci-hours" onclick="ciGo('hours')">${ic('hours')} ${canSetHours(s) ? 'Add hours' : 'Suggest hours'}</button>`;
    return;
  }
  if (state === 'thanks' || state === 'taken') {
    const p = state === 'taken' ? spotHasPrice(s) && s.pricePerGlass : t.price;
    box.innerHTML =
      `<div class="ci-qtitle" role="status">${p ? 'Thanks! ' + esc(priceK(p)) + ' a glass.' : 'Thanks!'}</div>` +
      `<div class="ci-sub">${state === 'taken' ? 'Someone added the price just before you.' : 'Everyone can see the price now.'}</div>` +
      (state === 'thanks' ? '<button type="button" class="ci-change" onclick="ciPaint()">Change</button>' : '');
    return;
  }
  const chosen = t.price;
  const isChip = PRICE_CHIPS.some((p) => p[1] === chosen);
  let opts = '<option value="">Select…</option>';
  for (let v = 5000; v <= 30000; v += 1000) {
    const lbl = v.toLocaleString('en-US') + '₫';
    opts += `<option value="${lbl}"${chosen === lbl ? ' selected' : ''}>${lbl}</option>`;
  }
  box.innerHTML =
    '<div class="ci-qtitle" id="ciQt">How much is a glass here?</div>' +
    '<div class="ci-chips" role="group" aria-labelledby="ciQt">' +
    PRICE_CHIPS.map(
      (p) =>
        `<button type="button" class="ci-chip" aria-pressed="${chosen === p[1]}" onclick="ciPrice('${p[1]}')">${p[0]}</button>`,
    ).join('') +
    `<button type="button" class="ci-chip" id="ciOtherBtn" aria-pressed="${!!chosen && !isChip}" aria-expanded="${(!!chosen && !isChip) || !!t.otherOpen}" onclick="ciOther()">Other</button>` +
    '</div>' +
    `<div class="ci-other-row"${(chosen && !isChip) || t.otherOpen ? '' : ' hidden'} id="ciOtherRow"><select id="ciOther" class="ci-other" aria-label="Other price" onpointerdown="ciOtherPtr()" onkeydown="ciOtherKey(event)" onchange="ciOtherChange(this)">${opts}</select>` +
    '<button type="button" class="btn-gold ci-save" id="ciSave" hidden onclick="ciSaveOther()"></button></div>' +
    `<div class="ci-msg" id="ciMsg" role="alert"${msg ? '' : ' hidden'}>${msg ? esc(msg) : ''}</div>`;
  if (state === 'busy')
    box.querySelectorAll('.ci-chip, .ci-other, .ci-save').forEach((b) => b.setAttribute('aria-disabled', 'true'));
}
function ciOther() {
  const row = document.getElementById('ciOtherRow');
  const b = document.getElementById('ciOtherBtn');
  if (!row || (_ci && _ci.busy)) return;
  row.hidden = !row.hidden;
  if (_ci) _ci.otherOpen = !row.hidden; // stays open if saving fails
  if (b) b.setAttribute('aria-expanded', String(!row.hidden));
  if (!row.hidden) document.getElementById('ciOther').focus();
}
// "Other": a tap or click on a price saves at once. With the keyboard, arrows
// and typed numbers only move through the list; "Save 13k" or Enter saves.
// Leaving the list, Escape or closing the sheet saves nothing.
function ciOtherPtr() {
  if (_ci) _ci.kbd = false;
}
function ciOtherKey(e) {
  if (!_ci) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    return ciSaveOther();
  }
  if (e.key === 'Escape' || e.key === 'Tab') return;
  _ci.kbd = true;
}
function ciOtherChange(sel) {
  const btn = document.getElementById('ciSave');
  if (!_ci || !sel.value) {
    if (btn) btn.hidden = true;
    return;
  }
  if (!_ci.kbd) return ciPrice(sel.value);
  if (btn) {
    btn.textContent = 'Save ' + priceK(sel.value);
    btn.hidden = false;
  }
}
function ciSaveOther() {
  const sel = document.getElementById('ciOther');
  if (sel && sel.value) ciPrice(sel.value);
}
// A price tap saves at once. Two quick taps send one answer.
async function ciPrice(p) {
  const t = _ci;
  if (!t || t.busy || !cur) return;
  const s = byId(t.sid);
  if (!s) return;
  if (p === t.price && spotHasPrice(s) && s.pricePerGlass === p) return ciPaint('thanks');
  t.busy = true;
  const was = t.price;
  t.price = p;
  ciPaint('busy');
  let data = null,
    error = null;
  try {
    ({ data, error } = await db.rpc('fill_missing_price', { p_spot_id: t.sid, p_price: p }));
  } catch (e) {
    error = e;
  }
  t.busy = false;
  if (_ci !== t) return;
  if (!error && data === 'ok') {
    s.pricePerGlass = p;
    ciPriceShown(t.sid);
    return ciPaint('thanks');
  }
  if (!error && data === 'has price') {
    try {
      const { data: row } = await db.from('spots').select('price_per_glass').eq('id', t.sid).maybeSingle();
      if (row && String(row.price_per_glass || '').trim()) s.pricePerGlass = row.price_per_glass;
    } catch (e) {}
    if (_ci !== t) return;
    ciPriceShown(t.sid);
    return ciPaint('taken');
  }
  t.price = was;
  ciPaint('', "Couldn't save that. You can try again.");
}
// The new price everywhere at once: the spot page under the sheet, the map,
// the lists and the under 15k filter (which read it from the spot).
function ciPriceShown(sid) {
  svRedraw(sid);
  drawMarkers();
}
// Redraws the open spot page in place (no new Back step), keeping its scroll.
function svRedraw(id) {
  const s = byId(id);
  const old = document.querySelector(`#sidebarBody > .sv[data-spot="${id}"]`);
  if (!s || !old) return;
  const sc = old.querySelector('.sv-scroll');
  const gal = old.querySelector('.sv-gallery');
  const top = sc ? sc.scrollTop : 0,
    left = gal ? gal.scrollLeft : 0;
  old.outerHTML = spotViewHTML(s);
  const n = document.querySelector(`#sidebarBody > .sv[data-spot="${id}"]`);
  if (!n) return;
  const sc2 = n.querySelector('.sv-scroll');
  if (sc2) sc2.scrollTop = top;
  const gal2 = n.querySelector('.sv-gallery');
  if (gal2 && left) {
    gal2.scrollLeft = left;
    svGalScroll(gal2);
  }
}
// Rate or the hours form: the sheet goes first, then that opens in its place.
function ciGo(what) {
  const t = _ci;
  if (!t) return;
  const id = t.sid;
  ciClose(true);
  if (what === 'rate') openRate(id);
  else suggestHours(id);
}
// Escape closes; Tab stays inside the sheet.
function ciKey(e) {
  if (document.getElementById('modal')) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    return ciClose();
  }
  if (e.key !== 'Tab') return;
  const f = [...e.currentTarget.querySelectorAll('button, select')].filter((x) => x.offsetParent !== null);
  if (!f.length) return;
  const first = f[0],
    last = f[f.length - 1];
  if (e.shiftKey && (document.activeElement === first || !e.currentTarget.contains(document.activeElement))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}
// Closed with X, Not now, a tap outside or a swipe: also drops its Back entry.
// Back itself uses ciCloseUI().
function ciClose(handOff) {
  const sig = _ci ? 'checkin:' + _ci.sid : '';
  ciCloseUI(handOff);
  if (sig && _navSig === sig) navTrim(1);
}
function ciCloseUI(handOff) {
  const el = document.getElementById('ciSheet');
  const t = _ci;
  _ci = null;
  _ciPending = false;
  if (el) el.remove();
  if (t && !handOff && t.opener && t.opener.isConnected && t.opener.focus) {
    try {
      t.opener.focus({ preventScroll: true });
    } catch (e) {}
  }
  if (t && t.res) t.res();
}
// Swipe down to close (phones): the sheet follows the finger.
function ciSwipe(panel) {
  if (!panel) return;
  let g = null;
  panel.addEventListener(
    'touchstart',
    (e) => {
      g = null;
      if (e.touches.length !== 1) return;
      const ok = !e.target.closest('select');
      g = swipeStart(e.touches[0], e.timeStamp, ok);
    },
    { passive: true },
  );
  panel.addEventListener(
    'touchmove',
    (e) => {
      if (!g) return;
      const tt = e.touches[0];
      if (!swipeDecide(g, tt, 'down')) return;
      e.preventDefault();
      const off = Math.max(0, tt.clientY - g.y - g.slopY);
      swipeSample(g, e.timeStamp, off);
      panel.style.transition = 'none';
      panel.style.transform = 'translateY(' + off + 'px)';
    },
    { passive: false },
  );
  const end = (e) => {
    const was = g;
    g = null;
    if (!was || was.mode !== 'drag') return;
    panel.style.transition = 'transform var(--t-exit) var(--ease)';
    if (e.type === 'touchend' && swipePast(was, panel.getBoundingClientRect().height)) return ciClose();
    panel.style.transform = '';
  };
  panel.addEventListener('touchend', end, { passive: true });
  panel.addEventListener('touchcancel', end, { passive: true });
}
function dbToReview(r) {
  return {
    id: r.id,
    // A deleted account's reviews share a tag, so the score rules still apply.
    userId: r.user_id || (r.former_key ? 'former:' + r.former_key : 'anon'),
    who: r.who || 'Anonymous',
    ratings: r.ratings || {},
    txt: r.txt || '',
    when: r.review_date,
    createdAt: r.created_at || null,
    helpful: r.helpful || [],
  };
}

/* ============================================================
   HELPERS — pure utility functions
   ============================================================ */
const esc = (t) =>
  (t == null ? '' : String(t)).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
// For a value placed inside onclick="f('...')".
const jsStr = (v) =>
  esc(String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
// Only a link into the app's own photo storage may be opened or linked to. esc()
// alone wouldn't stop a "javascript:" link.
function storageUrl(u) {
  return /^https:\/\/genqahabkjsmnoqbnkob\.supabase\.co\/storage\/v1\/object\/public\/spot-photos\/[^"'<>\s]+$/.test(
    String(u || ''),
  )
    ? String(u)
    : '';
}
// A title's first word is its icon, like the crown in "👑 Bia Hơi King".
// King and Queen pick their crown (profiles.crown_style): the Cap crown (default)
// or the Crowned glass. The database keeps everyone else on 'cap', so the pick
// goes when the title does.
const titleIcon = (t, crown) => {
  const k = String(t || '').split(' ')[0];
  return k === '👑'
    ? ic(crown === 'glass' ? 'crown-glass' : 'crown', 'ic-title')
    : k === '🏮'
      ? ic('tap', 'ic-title')
      : esc(k);
};
// The title's words without its leading emoji: "Bia Hơi Queen".
const titleText = (t) => String(t || '').split(' ').slice(1).join(' ');
const hasCrownTitle = (u) => !!u && /^👑 /.test(u.title || '');
// The title icon for a profile row, with its crown pick.
const titleIconFor = (u) => (u && u.title ? titleIcon(u.title, u.crown_style) : '');
// IDs go straight into onclick handlers across the app, so a row with an unsafe ID
// isn't loaded at all. The database refuses new ones; this covers any older ones.
function safeIdRows(rows) {
  return (rows || []).filter((r) => {
    const ok = /^[A-Za-z0-9_-]+$/.test(String(r.id));
    if (!ok) console.warn('Skipped a row with an unsafe ID:', r.id);
    return ok;
  });
}
const byId = (id) => spots.find((s) => s.id === id);
const userById = (id) => profilesCache[id] || null;
function revAvg(r) {
  const v = RCATS.map((c) => r.ratings[c[0]]).filter((x) => x > 0);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
}
// Only each person's latest review counts. Anonymous reviews can't be matched up,
// so each of those stands alone.
function countedReviews(s) {
  const when = (r) => new Date(r.createdAt || r.when || 0).getTime() || 0;
  const idTime = (r) => parseInt(String(r.id).slice(1), 10) || 0;
  const seen = new Set();
  return [...s.reviews]
    .sort((a, b) => when(b) - when(a) || idTime(b) - idTime(a))
    .filter((r) => {
      if (!r.userId || r.userId === 'anon') return true;
      if (seen.has(r.userId)) return false;
      seen.add(r.userId);
      return true;
    });
}
// Rankings only: a spot creator's own review doesn't count toward its place in
// Top rated (or anything built on it). The score shown counts everyone.
function scoredReviews(s) {
  return countedReviews(s).filter(
    (r) => !(r.userId && r.userId !== 'anon' && r.userId === s.createdBy),
  );
}
function reviewCount(s) {
  if (s.saved) return s.saved.n; // the saved copy: its own numbers
  return countedReviews(s).length;
}
// The number shown next to a score: everyone's latest rating, the person who
// added the spot included.
function ratingCount(s) {
  if (s.saved) return s.saved.n;
  return countedReviews(s).filter((r) => revAvg(r) > 0).length;
}
// "1 rating so far", then "2 ratings".
function ratingsLabel(n) {
  return n === 1 ? '1 rating so far' : n + ' ratings';
}
// One category's average over everyone's latest rating (0 if nobody rated it).
function catAvg(s, key) {
  if (s.saved) return s.saved[key] || 0; // the copy keeps Beer and Food only
  const v = countedReviews(s)
    .map((r) => r.ratings[key])
    .filter((x) => x > 0);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
}
function myLatestReview(s) {
  return cur && s ? countedReviews(s).find((r) => r.userId === cur.id) : null;
}
// The score shown everywhere: the average of everyone's latest rating.
function spotAvg(s) {
  if (s.saved) return s.saved.avg;
  const a = countedReviews(s)
    .map(revAvg)
    .filter((x) => x > 0);
  return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
}
function myPhotoCount(uid) {
  return spots.reduce(
    (a, s) => a + allPhotos(s).filter((p) => p.uploaded_by === uid).length,
    0,
  );
}
function dist(a, b, c, d) {
  const R = 6371,
    dx = ((c - a) * Math.PI) / 180,
    dy = ((d - b) * Math.PI) / 180;
  const x =
    Math.sin(dx / 2) ** 2 +
    Math.cos((a * Math.PI) / 180) *
      Math.cos((c * Math.PI) / 180) *
      Math.sin(dy / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
function fmtHr(h) {
  if (h == null || h === '') return '';
  h = +h;
  const d = h % 24,
    ap = d < 12 || d === 24 ? 'am' : 'pm';
  let hh = d % 12;
  if (hh === 0) hh = 12;
  return hh + ap;
}
// The most recent 6am in Hanoi (always UTC+7). A flag set before it has expired.
function last6amHanoi(nowMs) {
  const HANOI = 7 * 3600000,
    SIX = 6 * 3600000,
    DAY = 86400000;
  return Math.floor((nowMs + HANOI - SIX) / DAY) * DAY + SIX - HANOI;
}
function hetBiaActive(s) {
  if (!s || s.status !== 'active' || !s.hetBiaAt) return false;
  return new Date(s.hetBiaAt).getTime() >= last6amHanoi(Date.now());
}
function hetBiaLabel(s) {
  const min = Math.floor((Date.now() - new Date(s.hetBiaAt).getTime()) / 60000);
  const ago =
    min < 1
      ? 'just now'
      : min < 60
        ? min + ' min ago'
        : Math.floor(min / 60) + ' hr ago';
  return 'Hết bia · ' + ago;
}
// Hours since midnight on Hanoi's clock (always UTC+7), whatever clock the
// phone is set to. Everything that says whether a place is open uses this:
// the spot page, lists, the Open now filter, the pins and the Bia crawl.
function hanoiClock(ms) {
  const d = new Date(ms + 7 * 3600000);
  return d.getUTCHours() + d.getUTCMinutes() / 60;
}
function hoursKnown(s) {
  return !!s && s.openH != null && s.closeH != null && s.openH !== '' && s.closeH !== '';
}
// By its hours, at hour h on Hanoi's clock (h may run past 24): 'allday',
// 'open', 'closing' (the last hour), 'closed', or null (no hours).
// Hours can pass midnight (4pm to 2am); 0 to 24 is open all day.
function hoursStateAt(s, h) {
  if (!hoursKnown(s)) return null;
  const o = +s.openH;
  let c = +s.closeH;
  if (c <= o) c += 24;
  if (c - o >= 24) return 'allday';
  let t = ((h % 24) + 24) % 24;
  if (t < o) t += 24;
  if (t < o || t >= c) return 'closed';
  return c - t <= 1 ? 'closing' : 'open';
}
function hoursState(s) {
  return hoursStateAt(s, hanoiClock(Date.now()));
}
function isOpen(s) {
  if (s.status !== 'active' || hetBiaActive(s)) return false;
  const st = hoursState(s);
  return st === 'allday' || st === 'open' || st === 'closing';
}
// An active spot with no hours set. "Open now" lists these last, labelled, rather
// than hiding them (Hết bia still hides a spot).
function hoursUnconfirmed(s) {
  return (
    s.status === 'active' &&
    (s.openH == null || s.closeH == null) &&
    !hetBiaActive(s)
  );
}
function openNowOn() {
  return !!(document.getElementById('fOpen') || {}).checked;
}
const HOURS_UNCONFIRMED_TAG =
  '<span class="hours-unconfirmed">Hours not confirmed</span>';
// Under the hours in Good to know: the hours note, or, when there are no hours,
// a nudge to add them (the creator and admins) or suggest them (anyone else).
function hoursExtraHTML(s) {
  const hasHours = s.openH != null && s.closeH != null;
  if (hasHours)
    return s.hoursNote
      ? '<div class="hours-note">' + esc(s.hoursNote) + '</div>'
      : '';
  if (s.status !== 'active') return '';
  const label = !cur
    ? 'Sign in to suggest'
    : canSetHours(s)
      ? 'Add hours'
      : 'Suggest hours';
  return (
    '<div class="hours-nudge"><span>Know them?</span> <button type="button" class="btn-line btn-sm" onclick="' +
    (cur ? "suggestHours('" + s.id + "')" : 'authModal(false)') +
    '">' +
    label +
    '</button></div>'
  );
}
function rolePill(role) {
  return `<span class="pill role-${role}">${role}</span>`;
}
const val = (id) => {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
};
function spotIsComplete(s) {
  return !!(
    s.address &&
    s.pricePerGlass &&
    s.openH != null &&
    s.openH !== '' &&
    s.closeH != null &&
    s.closeH !== '' &&
    s.payment &&
    s.vibes &&
    s.vibes.length &&
    s.desc &&
    s.photos &&
    s.photos.length
  );
}
function hanoiHour(ts) {
  if (!ts) return -1;
  const d = new Date(ts);
  if (isNaN(d)) return -1;
  return (d.getUTCHours() + 7) % 24;
}
function awardCounts(uid) {
  const c = { photo: 0, reviewer: 0, explorer: 0 };
  monthlyAwards.forEach((a) => {
    if (a.user_id === uid && c[a.award_type] != null) c[a.award_type]++;
  });
  return c;
}
async function loadNotifs() {
  if (!cur) {
    notifs = [];
    updateBell();
    return;
  }
  const { data } = await db
    .from('notifications')
    .select('*')
    .eq('user_id', cur.id)
    .order('created_at', { ascending: false })
    .limit(50);
  // Nothing caused by someone you've blocked (older ones, from before the block).
  notifs = (data || []).filter((n) => !isBlocked(n.actor_id));
  updateBell();
  celebrateVerified();
}
// The Verified moment is for the spot's creator only: once per "your spot was
// verified" notification on this phone, when it arrives or at their next visit.
// Not for whoever tapped Verify.
function celebrateVerified() {
  if (!cur) return;
  // Not under the splash or the welcome card: wait until the map is showing.
  const wel = document.getElementById('welcomeOverlay');
  if (document.getElementById('splash') || (wel && !wel.classList.contains('hidden')))
    return setTimeout(celebrateVerified, 800);
  const key = 'bhVerifiedSeen_' + cur.id;
  let seen = [];
  try {
    seen = JSON.parse(localStorage.getItem(key) || '[]');
  } catch (e) {}
  const fresh = notifs.filter(
    (n) => n.type === 'verified' && !n.read && !seen.includes(String(n.id)),
  );
  if (!fresh.length) return;
  try {
    localStorage.setItem(
      key,
      JSON.stringify([...seen, ...fresh.map((n) => String(n.id))].slice(-200)),
    );
  } catch (e) {}
  momentCard(
    'verified',
    'Verified!',
    fresh.length > 1
      ? fresh.length + ' of your spots were verified. Thanks for putting them on the map.'
      : esc(
          (notifText(fresh[0]) || 'Your spot was verified.')
            .replace(/\s*\p{Extended_Pictographic}️?/gu, '')
            .trim(),
        ),
  );
}
// A short card in the middle of the screen for a reward moment that has no
// icon on screen to play on. Taps go through it; it leaves after a few seconds.
function momentCard(m, title, sub) {
  // Wait for a badge-earned popup to finish first.
  if (document.getElementById('badgeCard') || document.getElementById('stampCard'))
    return setTimeout(() => momentCard(m, title, sub), 800);
  const old = document.getElementById('momentCard');
  if (old) old.remove();
  const el = document.createElement('div');
  el.id = 'momentCard';
  el.className = 'moment-card';
  el.setAttribute('role', 'status');
  el.innerHTML =
    '<div class="moment-ico">' +
    ic(REWARDS[m][0]) +
    '</div><div class="moment-title">' +
    title +
    '</div>' +
    (sub ? '<div class="moment-sub">' + sub + '</div>' : '');
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  playReward(el.querySelector('.moment-ico svg.ic'), m);
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 350);
  }, 3200);
}
function unreadCount() {
  return notifs.filter((n) => !n.read).length;
}
function updateBell() {
  const n = unreadCount();
  const dot = document.getElementById('avNotifDot');
  if (dot) dot.style.display = n ? 'block' : 'none';
  const mc = document.getElementById('menuNotifCount');
  if (mc) {
    // The number alone, as in the menu's design; screen readers hear "3 new".
    mc.innerHTML = n ? (n > 9 ? '9+' : n) + '<span class="sr-only"> new</span>' : '';
    mc.style.display = n ? 'inline-flex' : 'none';
  }
  menuDots();
}
function notifIcon(t) {
  const name =
    {
      like: 'like-full',
      reply: 'reply',
      helpful: 'helpful-full',
      verified: 'verified-full',
      hours: 'hours',
      nickname: 'nonla',
    }[t] || 'bell';
  return ic(name, 'ic-notif');
}
// "4 months ago" for a date or timestamp.
function relDate(when) {
  const t = Date.parse(String(when).slice(0, 10) + 'T00:00:00Z');
  if (isNaN(t)) return String(when || '');
  const d = Math.floor((Date.now() - t) / 86400000);
  const n = (v, unit) => v + ' ' + unit + (v === 1 ? '' : 's') + ' ago';
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 7) return n(d, 'day');
  if (d < 30) return n(Math.floor(d / 7), 'week');
  if (d < 365) return n(Math.floor(d / 30), 'month');
  return n(Math.floor(d / 365), 'year');
}
// Relative date, with the exact one on hover.
function whenHTML(when) {
  if (!when) return '';
  const t = Date.parse(String(when).slice(0, 10) + 'T00:00:00Z');
  if (isNaN(t)) return esc(String(when));
  const full = new Date(t).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return '<span title="' + full + '">' + relDate(when) + '</span>';
}
function timeAgo(ts) {
  const s = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return m + 'm ago';
  const h = Math.floor(m / 60);
  if (h < 24) return h + 'h ago';
  const d = Math.floor(h / 24);
  if (d < 7) return d + 'd ago';
  return relDate(ts);
}
// Older and newer notifications both store only "liked your photo", so name the
// spot here. The verified message already has the name in it.
// The spot a notification is about: its spot_id, or else the spot that owns
// its review or photo (for rows saved without a spot).
function notifSpot(n) {
  if (n.spot_id) {
    const s = byId(n.spot_id);
    if (s) return s;
  }
  if (n.review_id) {
    const s = spots.find((x) =>
      (x.reviews || []).some((r) => String(r.id) === String(n.review_id)),
    );
    if (s) return s;
  }
  if (n.photo_id) {
    const s = spots.find((x) =>
      allPhotos(x).some((p) => String(p.id) === String(n.photo_id)),
    );
    if (s) return s;
  }
  return null;
}
// "Niall found your review helpful" -> "Niall found your review of Bia X helpful".
function notifText(n) {
  const body = n.body || '';
  const s = notifSpot(n);
  if (!s || !s.name || body.includes(s.name)) return body;
  if (s.nickname && body.includes(s.nickname)) return body;
  if (/your (review|photo)/.test(body))
    return body.replace(/your (review|photo)/, 'your $1 of ' + spotTitle(s));
  return body + ' on ' + spotTitle(s);
}
// Teaching empty state: icon, title, a line of help and an optional gold button.
function emptyStateHTML(o) {
  return (
    '<div class="empty-state"><div class="es-ico" aria-hidden="true">' +
    o.icon +
    '</div><div class="es-title">' +
    o.title +
    '</div><div class="es-text">' +
    o.text +
    '</div>' +
    (o.cta
      ? '<button type="button" class="btn-gold es-cta" onclick="' +
        o.onclick +
        '">' +
        o.cta +
        '</button>'
      : '') +
    '</div>'
  );
}
// Only the real badge IDs count towards any "n / total", so an old saved ID
// can never push a count past BADGES.length.
function validBadgeIds(list) {
  const ok = new Set(BADGES.map((b) => b.id));
  return [...new Set(list || [])].filter((id) => ok.has(id));
}
function openInbox() {
  if (!cur) {
    authModal(false);
    return;
  }
  const items = notifs.length
    ? notifs
        .map((n) => {
          const unread = !n.read;
          const ns = notifSpot(n);
          return (
            '<div' +
            (ns
              ? ' onclick="notifGo(\'' +
                jsStr(ns.id) +
                "','" +
                jsStr(n.review_id || '') +
                '\')"'
              : '') +
            ' style="display:flex;gap:10px;align-items:flex-start;padding:11px 12px;border-radius:10px;margin-bottom:6px;' +
            (unread
              ? 'background:rgba(245,179,1,.10);'
              : 'background:var(--card);') +
            'border:1px solid var(--line);' +
            (ns ? 'cursor:pointer;' : '') +
            '">' +
            '<div style="font-size:18px;line-height:1.2">' +
            notifIcon(n.type) +
            '</div>' +
            '<div style="flex:1;min-width:0"><div style="font-size:13.5px;color:var(--ink);line-height:1.35">' +
            esc(notifText(n)) +
            '</div>' +
            '<div style="font-size:11px;color:var(--muted);margin-top:2px">' +
            timeAgo(n.created_at) +
            '</div></div>' +
            (unread
              ? '<span style="width:8px;height:8px;border-radius:50%;background:var(--gold);flex-shrink:0;margin-top:5px"></span>'
              : '') +
            '</div>'
          );
        })
        .join('')
    : emptyStateHTML({
        icon: ic('bell'),
        title: "You're all caught up",
        text: 'Likes on your photos, replies and helpful votes on your reviews will show up here.',
      });
  modal(
    '<h2 style="margin:0 0 12px;font-size:18px">' + ic('bell-full') + ' Notifications</h2><div class="scroll-fade" style="max-height:60vh;overflow-y:auto;margin:0 -4px;padding:0 4px">' +
      items +
      '</div>',
  );
  if (notifs.some((n) => !n.read)) {
    notifs.forEach((n) => (n.read = true));
    updateBell();
    db.from('notifications')
      .update({ read: true })
      .eq('user_id', cur.id)
      .eq('read', false)
      .then(() => {});
  }
}
function notifGo(sid, rid) {
  closeModal();
  const s = byId(sid);
  if (!s) return;
  if (typeof map !== 'undefined' && map && s.lat)
    map.setView([s.lat, s.lng], 17);
  showDetail(sid);
  if (!rid) return;
  // After the sheet has opened, bring the review into view and mark it briefly.
  setTimeout(() => {
    const el = document.getElementById('rv-' + rid);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: motionReduced() ? 'auto' : 'smooth' });
    el.classList.add('rv-flash');
    setTimeout(() => el.classList.remove('rv-flash'), 1800);
  }, 450);
}

/* ============================================================
   QUESTS & PROGRESS — newcomer unlock system
   ============================================================ */
function getUserStats(uid) {
  let spotsAdded = 0,
    reviewCount = 0;
  const spotIdsReviewed = new Set();
  spots.forEach((s) => {
    if (s.createdBy === uid) spotsAdded++;
    s.reviews.forEach((r) => {
      if (r.userId === uid) {
        reviewCount++;
        spotIdsReviewed.add(s.id);
      }
    });
  });
  return { spotsAdded, reviewCount, uniqueSpotsReviewed: spotIdsReviewed.size };
}
function questComplete(uid) {
  const { reviewCount } = getUserStats(uid);
  return reviewCount >= QUEST_A_REVIEWS;
}
async function checkAndUpgrade() {
  if (!cur || cur.role !== 'newcomer') return;
  if (questComplete(cur.id)) {
    const { data, error } = await db.rpc('claim_active');
    if (error || data !== 'active') return;
    cur.role = 'active';
    profilesCache[cur.id] = cur;
    setUserLabel();
    if (typeof fireConfetti === 'function') fireConfetti();
    modal(`<h2>${ic('celebrate-full')} You're now Active!</h2>
      <p>You've contributed enough to unlock full reviews and trusted status. Your spots will now be auto-verified. Thanks for helping build the map!</p>
      <button class="btn-gold" style="width:100%;margin-top:10px" onclick="closeModal()">Let's go ${ic('celebrate-full')}</button>`);
  }
}
function questProgressHTML(uid, role) {
  const { reviewCount } = getUserStats(uid);
  const done = role && role !== 'newcomer';
  const aRev = done ? QUEST_A_REVIEWS : Math.min(reviewCount, QUEST_A_REVIEWS);
  const aDone = done || reviewCount >= QUEST_A_REVIEWS;
  const subtitle = done
    ? '<span style="color:var(--green);font-size:12px">' + ic('confirm') + ' Completed: Active status unlocked</span>'
    : '<span style="font-size:12px;color:var(--muted)">Write ' +
      QUEST_A_REVIEWS +
      ' reviews to unlock full-length reviews and auto-verified spots.</span>';
  return `<div class="quest-box">
    <h4 style="display:flex;justify-content:space-between;align-items:center;margin:0 0 6px">
      <span>${ic('areas-full')} Quest: Active status</span>
    </h4>
    <div style="margin-bottom:10px">${subtitle}</div>
    <div class="quest-path">
      <div class="label" style="color:${aDone ? 'var(--green)' : 'var(--ink)'}">Write ${QUEST_A_REVIEWS} reviews ${aDone ? ic('confirm') : ''}</div>
      <div class="q-step"><span>Reviews written</span><span>${aRev}/${QUEST_A_REVIEWS}</span></div>
      <div class="q-bar"><div class="q-bar-fill${aRev >= QUEST_A_REVIEWS ? ' done' : ''}" style="width:${(aRev / QUEST_A_REVIEWS) * 100}%"></div></div>
    </div>
  </div>`;
}

/* ============================================================
   MAP — Leaflet setup, tile layers, markers
   ============================================================ */
const map = L.map('map').setView(HANOI, 13);
// A zoomToShowLayer callback can outlive its marker when the list redraws mid-zoom.
// It then asks about the marker's missing parent, and the throw stops spots opening.
const _mapHasLayer = map.hasLayer;
map.hasLayer = (layer) => !!layer && _mapHasLayer.call(map, layer);
/* Basemap. Every tile setting lives in BASEMAPS, so the map style can be changed in
   one place. Light is CARTO Voyager as it comes. Dark is the same Voyager split into
   its base and label layers, each darkened by its own CSS filter (.bm-dark-base and
   .bm-dark-labels in styles.css), so the land matches the app's warm grey and the
   street names stay bright. The filters only exist in dark mode. */
const CARTO_ATTR =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors © <a href="https://carto.com/">CARTO</a>';
const cartoTiles = (style) =>
  'https://{s}.basemaps.cartocdn.com/rastertiles/' +
  style +
  '/{z}/{x}/{y}{r}.png?key=cb1_4g01_1_a710462f6b36314120ec668e';
const TILE_OPTS = { maxZoom: 20, maxNativeZoom: 18, attribution: CARTO_ATTR };
// Map names sit over the districts tints (350) and under circles and pins (400+).
const _labelPane = map.createPane('mapLabels');
_labelPane.style.zIndex = 360;
_labelPane.style.pointerEvents = 'none';
const BASEMAPS = {
  light: () => L.tileLayer(cartoTiles('voyager'), TILE_OPTS),
  dark: () =>
    L.layerGroup([
      L.tileLayer(cartoTiles('voyager_nolabels'), { ...TILE_OPTS, className: 'bm-dark-base' }),
      L.tileLayer(cartoTiles('voyager_only_labels'), {
        ...TILE_OPTS,
        pane: 'mapLabels',
        className: 'bm-dark-labels',
      }),
    ]),
};
const _basemaps = {};
let _basemapOn = null;
function setBasemap(theme) {
  const key = theme === 'dark' ? 'dark' : 'light';
  const next = _basemaps[key] || (_basemaps[key] = BASEMAPS[key]());
  if (_basemapOn === next) return;
  if (_basemapOn) map.removeLayer(_basemapOn);
  next.addTo(map);
  _basemapOn = next;
}
setBasemap(localStorage.getItem('theme'));
const cluster = L.markerClusterGroup({
  maxClusterRadius: 45,
  iconCreateFunction(c) {
    const n = c.getChildCount();
    const sz = n < 10 ? 'sm' : n < 30 ? 'md' : 'lg';
    const px = sz === 'sm' ? 36 : sz === 'md' ? 46 : 58;
    return L.divIcon({
      className: '',
      html: `<div class="bh-cluster ${sz}">${n}</div>`,
      iconSize: [px, px],
      iconAnchor: [px / 2, px / 2],
    });
  },
});
map.addLayer(cluster);
// Frames the Hanoi spots. A faraway spot would otherwise zoom out to all of Vietnam.
function hanoiSpots() {
  return spots.filter(
    (s) => s.status === 'active' && dist(HANOI[0], HANOI[1], s.lat, s.lng) < 40,
  );
}
function fitMapToSpots() {
  const pts = hanoiSpots().map((s) => [s.lat, s.lng]);
  if (!pts.length) return map.setView(HANOI, 13);
  map.invalidateSize();
  map.fitBounds(L.latLngBounds(pts), {
    paddingTopLeft: [24, 24],
    paddingBottomRight: [24, isPhoneLayout() ? 90 : 24],
    maxZoom: 15,
    animate: false,
  });
}
// A saved Where filter frames the map on its spots on start, so spots outside
// the opening view (Hanoi) show on the map and in the list.
function frameAreaSpots() {
  frameWhere();
}
// Reload tiles for the new size, or resized and rotated screens show grey areas.
let _mapResizeTimer = null;
function refreshMapSize() {
  clearTimeout(_mapResizeTimer);
  _mapResizeTimer = setTimeout(() => map.invalidateSize(), 150);
}
window.addEventListener('resize', refreshMapSize);
window.addEventListener('orientationchange', refreshMapSize);
let tmpMarker = null,
  adding = false;
try {
  window._showGhosts = !!localStorage.getItem('bhGhosts');
} catch (e) {}
// The pin glyph: the bia hơi glass, always full. The half/full rule is for buttons
// you press, not for spots on the map; a selected pin is highlighted by its ring
// (highlightMarker adds .selected to .bia-pin), not by the beer level.
const PIN_GLYPH = '<span class="pin-glyph">' + ic('glass-full') + '</span>';
function pinIcon(closed, unverified, hetBia) {
  let cls = 'bia-pin';
  if (closed) cls += ' closed';
  else if (hetBia) cls += ' het-bia';
  else if (unverified) cls += ' unverified';
  return L.divIcon({
    className: '',
    html:
      !closed && hetBia
        ? `<div class="${cls}"><span class="hb-beer">${PIN_GLYPH}</span><span class="hb-tag">Hết bia</span></div>`
        : `<div class="${cls}">${PIN_GLYPH}</div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 44],
  });
}
function highlightMarker(id) {
  clearMarkerHighlight();
  const m = window._spotMarkers && window._spotMarkers[id];
  if (!m) return;
  window._highlightedMarker = { id, m };
  const applyRing = () => {
    const el = m.getElement();
    if (el) {
      const pin = el.querySelector('.bia-pin');
      if (pin) pin.classList.add('selected');
    }
  };
  applyRing();
  cluster.zoomToShowLayer(m, () => setTimeout(applyRing, 60));
}
function clearMarkerHighlight() {
  if (!window._highlightedMarker) return;
  const el = window._highlightedMarker.m.getElement();
  if (el) {
    const pin = el.querySelector('.bia-pin');
    if (pin) pin.classList.remove('selected');
  }
  window._highlightedMarker = null;
}
/* ── SPOTS: spot sheet (peek on mobile, full on mobile and desktop) ──
   One element, #sidebar, holds both states. Peek and full share the same markup,
   so expanding is a class change and the sheet and gallery animate as one. */
function svScroller() {
  return document.querySelector('#sidebarBody .sv-scroll');
}
function svMobile() {
  return isPhoneLayout();
}
// Dims the map behind the mobile sheet: lighter for peek, darker for full.
function setSheetDim(mode) {
  const ov = document.getElementById('sheetOverlay');
  if (!ov) return;
  ov.classList.toggle('on', !!mode);
  ov.classList.toggle('sv-peek', mode === 'peek');
  ov.classList.toggle('sv-full', mode === 'full');
}
// Coming up from closed, the sheet only slides; it doesn't also change height.
function svSlideOnly(sb) {
  clearTimeout(window._svMotionT);
  sb.style.height = '';
  sb.style.transition = 'transform var(--t-enter) var(--ease)';
  window._svMotionT = setTimeout(() => {
    sb.style.transition = '';
  }, 460);
}
function svShown(sb) {
  return sb.classList.contains('peek') || sb.classList.contains('open');
}
function peekDetail(id, refresh) {
  const s = byId(id);
  if (!s) return;
  if (!svMobile()) return showDetail(id);
  clearEditPin();
  window._peekSpotId = id;
  const sb = document.getElementById('sidebar');
  const wasShown = svShown(sb);
  if (!wasShown) svSlideOnly(sb);
  const body = document.getElementById('sidebarBody');
  // Collapsing from full keeps the same element, so the sheet shrinks rather than redraws.
  if (refresh || !wasShown || !body.querySelector(`.sv[data-spot="${id}"]`))
    body.innerHTML = spotViewHTML(s);
  sb.classList.remove('open');
  sb.classList.add('peek', 'spot');
  sb.scrollTop = 0;
  const sc = svScroller();
  if (sc) sc.scrollTop = 0;
  navPush('peek:' + id);
  setSheetDim('peek');
  const isl = document.getElementById('floatingIsland');
  if (isl) isl.style.display = 'none';
  highlightMarker(id);
  // Keep the pin above the sheet.
  setTimeout(() => {
    if (!sb.classList.contains('peek')) return;
    const pt = map.latLngToContainerPoint([s.lat, s.lng]);
    if (pt.y > window.innerHeight * 0.5)
      map.panBy([0, pt.y - window.innerHeight * 0.3], {
        animate: true,
        duration: 0.3,
      });
  }, 350);
}
function expandFromPeek() {
  const id = window._peekSpotId;
  if (!id) return;
  showDetail(id);
}
// Full back to peek. Uses the history entry peek left behind when there is one.
function collapseToPeek(id) {
  const n = _navStack.length;
  if (
    n >= 2 &&
    _navStack[n - 1] === 'detail:' + id &&
    _navStack[n - 2] === 'peek:' + id
  ) {
    history.back(); // popstate shows the peek
    return;
  }
  peekDetail(id);
}
// Closes the sheet and drops the spot's history entries, so Back doesn't reopen it.
function closeSpotSheet() {
  let n = 0;
  while (
    n < _navStack.length &&
    /^(peek|detail|dist):/.test(_navStack[_navStack.length - 1 - n])
  )
    n++;
  closeSidebar();
  navTrim(n);
}
function svIsPeek() {
  return document.getElementById('sidebar').classList.contains('peek');
}
// ✕: full collapses to peek, peek closes. Desktop goes back, as before.
function svX(id) {
  if (!svMobile()) return bhBack();
  if (svIsPeek()) closeSpotSheet();
  else collapseToPeek(id);
}
function svToggle(id) {
  if (!svMobile()) return;
  if (svIsPeek()) expandFromPeek();
  else collapseToPeek(id);
}
function svHeadTap() {
  if (svMobile() && svIsPeek()) expandFromPeek();
}
function sheetOverlayTap() {
  const sb = document.getElementById('sidebar');
  if (sb.classList.contains('spot') || sb.classList.contains('dsheet'))
    closeSpotSheet();
  else closeSheet();
}
// The gallery: dots and counter follow the swipe.
function svGalScroll(g) {
  const hero = g.closest('.sv-hero');
  if (!hero) return;
  const n = g.children.length;
  const i = Math.min(
    n - 1,
    Math.max(0, Math.round(g.scrollLeft / Math.max(1, g.clientWidth))),
  );
  hero.querySelectorAll('.sv-dot').forEach((d, x) => {
    d.classList.toggle('on', x === i);
    d.setAttribute('aria-current', x === i ? 'true' : 'false');
  });
  const c = hero.querySelector('.sv-count');
  if (c) c.innerHTML = ic('gallery') + ' ' + (i + 1) + ' / ' + n;
}
function svGalGo(btn, i) {
  const g = btn.closest('.sv-hero').querySelector('.sv-gallery');
  const still = motionReduced();
  g.scrollTo({ left: i * g.clientWidth, behavior: still ? 'auto' : 'smooth' });
}
function svGalleryHTML(s) {
  const photos = s.photos || [];
  if (!photos.length)
    return '<div class="sv-hero sv-hero-empty"><div class="sv-hero-ph"><span class="sv-hero-ph-icon" aria-hidden="true">' + ic('glass') + '</span>' + (s.saved ? '' : '<span>No photos yet</span>') + '</div></div>';
  // Cover first; each slide keeps its index in s.photos for the photo viewer.
  const order = photos.map((p, i) => i);
  const ci = coverUrl(s)
    ? photos.findIndex((p) => p.url === coverUrl(s))
    : -1;
  if (ci > 0) order.unshift(order.splice(ci, 1)[0]);
  const n = order.length;
  const slides = order
    .map(
      (pi, k) =>
        `<button type="button" class="sv-slide" onclick="viewPhoto('${s.id}',${pi},this)" aria-label="Open photo ${k + 1} of ${n}"><img ${photoSrc(photos[pi].url, 800, 400, !k, true)} alt=""></button>`,
    )
    .join('');
  const dots =
    n > 1 && n <= 10
      ? `<div class="sv-dots">${order.map((pi, k) => `<button type="button" class="sv-dot${k ? '' : ' on'}" aria-label="Show photo ${k + 1}" aria-current="${k ? 'false' : 'true'}" onclick="svGalGo(this,${k})"></button>`).join('')}</div>`
      : '';
  return `<div class="sv-hero">
    <div class="sv-gallery" onscroll="svGalScroll(this)">${slides}</div>
    ${dots}
    <div class="sv-count" aria-hidden="true">${ic('gallery')} 1 / ${n}</div>
  </div>`;
}
// After a photo is added or removed, without rebuilding the rest of the view.
function svRefreshHero(s) {
  const hero = document.querySelector(
    `#sidebarBody .sv[data-spot="${s.id}"] .sv-hero`,
  );
  if (hero) hero.outerHTML = svGalleryHTML(s);
}
// By its hours, on Hanoi's clock: "Open until 11pm", "Closes at 11pm" in the
// last hour, "Closed · opens 4pm", "Open all day". No hours: no chip.
function hoursChipHTML(s) {
  const st = hoursState(s);
  if (st === 'allday') return '<span class="chip open">' + ic('opennow') + ' Open all day</span>';
  if (st === 'open') return '<span class="chip open">' + ic('opennow') + ' Open until ' + fmtHr(s.closeH) + '</span>';
  if (st === 'closing') return '<span class="chip chip-closing">' + ic('closing') + ' Closes at ' + fmtHr(s.closeH) + '</span>';
  if (st === 'closed') return '<span class="chip chip-shut">Closed · opens ' + fmtHr(s.openH) + '</span>';
  return '';
}
function svChipsHTML(s) {
  const stateChip =
    s.status === 'perm_closed'
      ? '<span class="chip closed">' + ic('candle') + ' Permanently closed</span>'
      : s.status === 'temp_closed'
        ? '<span class="chip closed">Temporarily closed</span>'
        : s.status && s.status !== 'active'
          ? '<span class="chip closed">Closed</span>'
          : hetBiaActive(s)
            ? '<span class="chip closed">' + ic('hetbia') + ' ' + hetBiaLabel(s) + '</span>'
            : hoursChipHTML(s);
  // The saved copy doesn't say whether a spot is verified: no chip either way.
  const verified = s.saved
    ? ''
    : s.verified
      ? '<span class="chip verified">' + ic('verified-cut') + ' Verified</span>'
      : '<span class="chip unverified sv-full-only">' + ic('verified') + ' Unverified</span>';
  const risk =
    s.atRisk && s.status !== 'perm_closed'
      ? '<span class="chip chip-risk">' + ic('atrisk') + ' At risk</span>'
      : '';
  const vibes = (s.vibes || [])
    .slice(0, 2)
    .map((v) => `<span class="chip chip-soft sv-peek-only">${vibeHTML(v)}</span>`)
    .join('');
  const price = s.pricePerGlass
    ? '<span class="chip chip-price">' + ic('price') + ' ' + esc(s.pricePerGlass) + '</span>'
    : '';
  return stateChip + price + verified + risk + vibes;
}
// Under the name: the score large, "Beer 3.5 · Food 4.0" beside it (one nobody
// has rated says "not rated yet"; with neither rated, no line), and the number
// of ratings under those.
function svScoreHTML(s) {
  const avg = spotAvg(s);
  if (!avg) return '<div class="sv-score-top"><span class="sv-noscore">No ratings yet</span></div>';
  const two = RCATS.slice(0, 2).map((c) => [c[1], catAvg(s, c[0])]);
  const cats = two.some((x) => x[1])
    ? '<span class="sv-cats">' +
      two
        .map((x) => (x[1] ? `<b>${x[0]} ${x[1].toFixed(1)}</b>` : `<span class="sv-cat-na">${x[0]} not rated yet</span>`))
        .join(' · ') +
      '</span>'
    : '';
  return `<div class="sv-score-top"><span class="sv-big">${avg.toFixed(1)}<span class="sr-only"> out of 5</span></span><span class="sv-score-side">${cats}<span>${ratingsLabel(ratingCount(s))}</span></span></div>`;
}
// Rating is for spots that are open for business: none on a closed one.
function canRateSpot(s) {
  return !!s && (!s.status || s.status === 'active');
}
// The Rate button's words: "Your rating" once you've rated the spot.
function rateLabel(s, long) {
  return cur && myLatestReview(s) ? 'Your rating' : long ? 'Rate this Hơi' : 'Rate';
}
// All five categories, always. An empty one says so rather than disappearing.
function svRatingsHTML(s) {
  if (!ratingCount(s))
    return (
      '<div class="sv-norate"><span>No ratings yet.' +
      (canRateSpot(s) ? ' Been here?' : '') +
      '</span>' +
      (canRateSpot(s)
        ? `<button type="button" class="btn-gold btn-sm" onclick="openRate('${s.id}')">${ic('glass')} Rate</button>`
        : '') +
      '</div>'
    );
  // The saved copy keeps the Beer and Food scores; the others need live data.
  if (s.saved)
    return (
      RCATS.slice(0, 2)
        .map((c) => {
          const avg = catAvg(s, c[0]);
          return `<div class="sv-score"><span class="sv-score-lbl">${esc(c[1])}</span><span class="sv-track" aria-hidden="true"><span class="sv-fill" style="width:${Math.round((avg / 5) * 100)}%"></span></span>${avg ? `<span class="sv-num">${avg.toFixed(1)}</span>` : '<span class="sv-num na">No rating yet</span>'}</div>`;
        })
        .join('') + liveNoteHTML('The other scores')
    );
  const counted = countedReviews(s);
  return RCATS.map((c) => {
    const vals = counted.map((r) => r.ratings[c[0]]).filter((v) => v > 0);
    const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    const pct = Math.round((avg / 5) * 100);
    return `<div class="sv-score"><span class="sv-score-lbl">${esc(c[1])}</span><span class="sv-track" aria-hidden="true"><span class="sv-fill" style="width:${pct}%"></span></span>${vals.length ? `<span class="sv-num">${avg.toFixed(1)}</span>` : '<span class="sv-num na">No rating yet</span>'}</div>`;
  }).join('');
}
// "Added by" and "Named by" on a spot page. A member's name once the names
// are in (a loading shape until then), "A former member", "A member" for
// someone you've blocked, and Anonymous only with nobody behind the spot.
function svWhoHTML(s) {
  const who = (id) => {
    if (isFormer(id)) return FORMER_MEMBER;
    if (isBlocked(id)) return 'A member';
    const u = userById(id);
    if (u) return `<a onclick="showProfile('${u.id}')">${crownFor(u.id)}${esc(u.name)}</a>`;
    return _namesIn ? 'A member' : '<span class="sk sk-name" role="img" aria-label="Loading the name"></span>';
  };
  const added = isPerson(s.createdBy) || isFormer(s.createdBy) ? who(s.createdBy) : 'Anonymous';
  const named = s.nickname && s.nicknameBy && (isPerson(s.nicknameBy) || isFormer(s.nicknameBy)) ? who(s.nicknameBy) : '';
  return (
    `<div class="sv-who" data-who="${s.id}"><div class="sv-added">Added by ${added}</div>` +
    (named ? `<div class="sv-added">Named by ${named}</div>` : '') +
    '</div>'
  );
}
function spotViewHTML(s) {
  const id = s.id;
  const copy = !!s.saved; // from the saved copy: no reviews, photos or check-ins to show
  const canVerify = canVerifySpot(s) && !s.verified && !copy;
  const rateOk = canRateSpot(s);
  const ciOk = s.status === 'active'; // no Check in at a closed spot
  const cover =
    coverUrl(s) || (s.photos && s.photos.length ? s.photos[0].url : '');
  const coverIdx = s.photos
    ? Math.max(
        0,
        s.photos.findIndex((p) => p.url === cover),
      )
    : 0;
  const thumb = cover
    ? `<button type="button" class="sv-thumb" onclick="event.stopPropagation();viewPhoto('${id}',${coverIdx},this)" aria-label="Open photo of ${esc(spotTitle(s))}"><img ${photoSrc(cover, 72, 72, true)} alt=""></button>`
    : '<span class="sv-thumb sv-thumb-ph" aria-hidden="true">' + ic('glass') + '</span>';
  const gmaps = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;
  const dm = window._me
    ? dist(window._me[0], window._me[1], s.lat, s.lng)
    : null;
  const distStr =
    dm != null
      ? dm < 1
        ? (dm * 1000).toFixed(0) + 'm away'
        : dm.toFixed(1) + 'km away'
      : '';
  const facts = [
    [
      'Hours',
      s.openH != null && s.closeH != null
        ? fmtHr(s.openH) + ' – ' + fmtHr(s.closeH)
        : 'Hours not confirmed.',
      hoursExtraHTML(s),
    ],
    ['Price / glass', s.pricePerGlass || 'Unknown'],
    ['Payment', s.payment || 'Not listed'],
    spotWhereLong(s) ? ['Place', spotWhereLong(s)] : null,
    distStr ? ['Distance', distStr] : null,
  ].filter(Boolean);
  const fa = s.lastCheckinAt ? checkinAgo(s.lastCheckinAt) : '';
  const bookmarked = cur && (cur.bookmarks || []).includes(id);
  // The list leaves out blocked people's reviews, so its heading counts only the
  // ones shown (their ratings still count in the score above).
  const nShown = countedReviews(s).filter((r) => !isBlocked(r.userId)).length;
  const sortBtns =
    s.reviews.filter((r) => !isBlocked(r.userId)).length > 1
      ? `<div style="display:flex;gap:4px" id="sortBtns">
          <button class="sort-btn on" data-sort="newest" onclick="sortReviews('${id}','newest',this)">Newest</button>
          <button class="sort-btn" data-sort="top" onclick="sortReviews('${id}','top',this)">Top rated</button>
          <button class="sort-btn" data-sort="helpful" onclick="sortReviews('${id}','helpful',this)">Helpful</button>
        </div>`
      : '';
  return `<div class="panel detail sv" data-spot="${id}">
    <button type="button" class="sv-handle" onclick="svToggle('${id}')" aria-label="Expand or collapse"><span></span></button>
    <button type="button" class="sv-x" onclick="svX('${id}')" aria-label="Close">${ic('close')}</button>
    ${svGalleryHTML(s)}
    <div class="sv-scroll"><div class="sv-pad">
      <div class="sv-head" onclick="svHeadTap()">
        ${thumb}
        <div class="sv-title">
          <h2 class="sv-name">${esc(spotTitle(s))}</h2>
          ${s.nickname ? `<div class="sv-signname">${esc(s.name)}</div>` : ''}
        </div>
      </div>
      ${svScoreHTML(s)}
      <div class="sv-chips">${svChipsHTML(s)}</div>
      ${crawlPickHTML(s)}
      <div class="sv-actions${rateOk && ciOk ? '' : rateOk || ciOk ? ' sv-actions-two' : ' sv-actions-one'}">
        ${rateOk ? `<button type="button" class="sv-btn primary sv-btn-rate" onclick="openRate('${id}')">${ic('glass')} ${rateLabel(s)}</button>` : ''}
        ${ciOk ? `<button type="button" class="sv-btn sv-btn-checkin" onclick="checkIn('${id}')">${checkInLabel(id)}</button>` : ''}
        <a class="sv-btn" href="${gmaps}" target="_blank" rel="noopener">${ic('directions')} Directions</a>
      </div>
      <div class="sv-full-only">
        <div class="sv-actions sv-actions-2">
          <button type="button" id="bk-btn-${id}" class="${bkBtnClass(bookmarked)}" onclick="toggleBookmark('${id}')">${bookmarked ? ic('save-full') + ' Saved' : ic('save') + ' Save'}</button>
          ${crawlCanAdd(s) ? `<button type="button" class="sv-btn sv-btn-2" id="cw-btn-${id}" onclick="crawlAddSheet('${id}')">${ic('addtolist')} Crawl</button>` : ''}
          <button type="button" class="sv-btn sv-btn-2" onclick="shareSpot('${id}')">${ic('share')} Share</button>
          <button type="button" class="sv-btn sv-btn-2" onclick="spotMoreMenu('${id}')">${ic('more')} More</button>
        </div>
        ${canVerify ? `<div class="sv-more"><button class="btn-verify" onclick="verifySpot('${id}')">${ic('verified')} Verify spot</button></div>` : ''}
        ${s.address ? `<div class="sv-addr">${ic('pin')} <span>${esc(s.address)}</span></div>` : ''}
        ${s.desc ? `<div class="desc">${esc(s.desc)}</div>` : ''}
        ${hetBiaBoxHTML(s)}
        ${!s.verified && !copy ? `<div class="hint-verify">${isPerson(s.createdBy) || isFormer(s.createdBy) ? 'Not verified yet.' : 'Added anonymously. Not verified yet.'}${canVerify ? " If you've been here and it's real, hit <b>Verify</b>." : cur ? ' Active members can verify it.' : ' Sign in to verify it.'}</div>` : ''}
        <section class="sv-sec"><h3 class="sv-stitle">Ratings</h3>${svRatingsHTML(s)}</section>
        <section class="sv-sec"><h3 class="sv-stitle">Good to know</h3>
          <div class="sv-facts">${facts.map((f) => `<div class="sv-fact"><div class="k">${f[0]}</div><div class="v">${esc(f[1])}${f[2] || ''}</div></div>`).join('')}</div>
          ${copy ? '' : svWhoHTML(s)}
          ${nicknameRowHTML(s)}
        </section>
        ${(s.vibes || []).length ? `<section class="sv-sec"><h3 class="sv-stitle">Vibe</h3><div class="sv-vibes">${s.vibes.map((v) => `<span class="sv-vchip">${vibeHTML(v)}</span>`).join('')}</div></section>` : ''}
        <section class="sv-sec"><h3 class="sv-stitle">Last checked in</h3>
          ${copy ? liveNoteHTML('Check-ins') : `<div class="sv-checkin">${ic('lastcheckin')} ${fa ? 'Last checked in ' + fa : 'No check-ins yet'}</div>`}
        </section>
        <section class="sv-sec" id="spotPhotoSec">${copy ? '<h3 class="sv-stitle">Photos</h3>' + liveNoteHTML('Photos') : photoSecHTML(s)}</section>
        <section class="sv-sec">
          <div class="sv-sec-row"><h3 class="sv-stitle">Reviews${nShown ? ' · ' + nShown : ''}</h3>${sortBtns}</div>
          <div id="reviewList">${
            copy
              ? liveNoteHTML('Reviews')
              : s.reviews.some((r) => !isBlocked(r.userId))
              ? sortedReviews(s, 'newest')
                  .map((r) => reviewHTML(s, r))
                  .join('')
              : cur && rateOk
                ? emptyStateHTML({
                    icon: ic('review'),
                    title: 'No reviews yet',
                    text: 'Been here? Be the first to rate the beer, the food or both. Your take helps the next thirsty traveller.',
                    cta: 'Write a review',
                    onclick: `openRate('${id}')`,
                  })
                : '<div style="color:var(--muted);font-size:13px">No reviews yet.' + (rateOk ? ' Be the first.' : '') + '</div>'
          }</div>
        </section>
        ${rateOk ? `<section class="sv-sec sv-rate-sec"><button type="button" class="btn-gold sv-rate-big" onclick="openRate('${id}')">${ic('glass-full')} ${rateLabel(s, true)}</button></section>` : ''}
      </div>
    </div></div>
    <button type="button" class="sv-expand" onclick="expandFromPeek()">View full details <span aria-hidden="true">${ic('up')}</span></button>
  </div>`;
}
/* ── Sidebar swipe gestures (mobile) ── */
function setupSwipe() {
  const sb = document.getElementById('sidebar');
  // "spot" styles the sidebar for the spot sheet. Any other view drawn into it
  // (list, profile, add form…) takes it off again.
  const sbBody = document.getElementById('sidebarBody');
  if (sbBody && window.MutationObserver)
    new MutationObserver(() => {
      sb.classList.toggle('spot', !!sbBody.querySelector(':scope > .sv'));
      // The district sheet: same bottom sheet, sized to its content.
      sb.classList.toggle('dsheet', !!sbBody.querySelector(':scope > .dsv'));
      // Add a spot: step 1 leaves the map showing above; step 2 fills the sheet.
      sb.classList.toggle('add1', !!sbBody.querySelector(':scope > .add1'));
      sb.classList.toggle('add2', !!sbBody.querySelector(':scope > .add2'));
      // The Bia crawl: the plan or the end leaves the top of the map showing,
      // the card on the crawl is as tall as it needs. Its pins go with it.
      const cwp = sbBody.querySelector(':scope > .crawl-panel');
      sb.classList.toggle('cwsb', !!cwp);
      sb.classList.toggle('cwon', !!(cwp && (cwp.classList.contains('cw-on') || cwp.classList.contains('cw-endp'))));
      sb.classList.toggle('cwhome', !!(cwp && cwp.classList.contains('cw-home')));
      // A suggestion, with Near me / On the map and how many spots: taller.
      sb.classList.toggle('cwsug', !!(cwp && cwp.classList.contains('cw-sug')));
      if (!cwp && _cwLayer) crawlMapOff();
      crawlPill();
      // Add a spot left another way (a spot opened from the map, say): step 1's
      // pin goes and its draft stays; step 2 saves what's chosen.
      if (!sbBody.querySelector(':scope > .add-panel')) {
        if (adding && !window._editPin) addLeaveUI();
        if (_am) addMoreExit(_am);
      }
    }).observe(sbBody, { childList: true });
  // Drag down to close: the sheet follows the finger (see SWIPE TO CLOSE).
  let g = null;
  sb.addEventListener(
    'touchstart',
    (e) => {
      g = null;
      if (!isPhoneLayout() || e.touches.length !== 1 || !svShown(sb)) return;
      const t = e.touches[0];
      g = swipeStart(t, e.timeStamp, sheetCanDrag(sb, e.target));
    },
    { passive: true },
  );
  sb.addEventListener(
    'touchmove',
    (e) => {
      if (!g) return;
      const t = e.touches[0];
      if (!swipeDecide(g, t, 'down')) return;
      e.preventDefault(); // the sheet moves, not the page or the list
      const off = Math.max(0, t.clientY - g.y - g.slopY);
      swipeSample(g, e.timeStamp, off);
      sb.style.transition = 'none';
      sb.style.transform = 'translateY(' + off + 'px)';
    },
    { passive: false },
  );
  const end = (e) => {
    if (!g) return;
    const t = e.changedTouches[0];
    const dy = t.clientY - g.y,
      dx = Math.abs(t.clientX - g.x);
    const was = g;
    g = null;
    if (was.mode === 'drag') {
      const h = sb.getBoundingClientRect().height;
      sheetRelease(sb, e.type === 'touchend' && swipePast(was, h), was.off);
      return;
    }
    // A swipe up on a peek opens the full sheet, as before.
    if (e.type === 'touchend' && dy < -55 && dx < 50 && sb.classList.contains('peek'))
      expandFromPeek();
  };
  sb.addEventListener('touchend', end, { passive: true });
  sb.addEventListener('touchcancel', end, { passive: true });
}

/* ============================================================
   SWIPE TO CLOSE (phones)
   The bottom sheet follows a finger dragging it down: from its handle or top
   bar, or from its content once that is scrolled to the top. Past a third of
   its height (at most 140 px), or on a quick flick, it does exactly what its
   close button does: a full spot sheet drops to its peek, a peek or any other
   sheet closes, with the same Back history. Otherwise it springs back. The
   menu opens from the right, so it closes with a swipe to the right; a swipe
   down in it just scrolls it. Text fields and the map are left alone, and a
   sideways swipe (the photo gallery) never moves the sheet. The release
   animates out (shorter than the way in, no bounce); Animations off and
   reduced motion make it instant (the global rule in styles.css).
   ============================================================ */
const SWIPE_SLOP = 8; // px a finger moves before it counts as a drag
const SWIPE_FLICK = 0.5; // px per ms: a quick flick closes from a short drag
function swipeStart(t, ts, ok) {
  return { x: t.clientX, y: t.clientY, ok, mode: '', slopX: 0, slopY: 0, off: 0, s: [[ts, 0]] };
}
// Decides on the first real move whether this touch drags the panel
// ('drag') or does something else (scrolls, swipes the gallery: 'other').
function swipeDecide(g, t, dir) {
  if (g.mode === 'drag') return true;
  if (g.mode) return false;
  const dx = t.clientX - g.x,
    dy = t.clientY - g.y;
  if (Math.abs(dx) < SWIPE_SLOP && Math.abs(dy) < SWIPE_SLOP) return false;
  const along = dir === 'down' ? dy : dx;
  const across = dir === 'down' ? Math.abs(dx) : Math.abs(dy);
  g.mode = g.ok && along > 0 && along > across ? 'drag' : 'other';
  g.slopY = dir === 'down' ? dy : 0;
  g.slopX = dir === 'right' ? dx : 0;
  return g.mode === 'drag';
}
// Keeps the last tenth of a second of the drag, for its speed at release.
function swipeSample(g, ts, off) {
  g.off = off;
  g.s.push([ts, off]);
  while (g.s.length > 2 && ts - g.s[0][0] > 100) g.s.shift();
}
function swipePast(g, size) {
  const a = g.s[0],
    b = g.s[g.s.length - 1];
  const v = b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
  const moved = g.off + g.slopX + g.slopY; // the whole way the finger went
  return moved > Math.min(140, size / 3) || (v > SWIPE_FLICK && moved > 24);
}
// Where a drag down may move the sheet: not from a text field or a map, and
// not while anything under the finger is scrolled down (the list, the spot's
// content, a long field): that scrolls back up first.
function sheetCanDrag(sb, el) {
  if (!el || !el.closest) return false;
  if (el.closest('input, textarea, select, [contenteditable="true"], .leaflet-container')) return false;
  // Add a spot (and Edit spot): only from the sheet's handle or the form's
  // header, never from the form itself, so filling it in can't close it.
  const form = el.closest('.spot-form');
  if (form && !el.closest('.sf-head')) return false;
  for (let n = el; n; n = n.parentElement) {
    if (n.scrollTop > 0) return false;
    if (n === sb) break;
  }
  return true;
}
// The close button's action for whatever the sheet holds.
function sheetSwipeClose(sb) {
  const sv = document.querySelector('#sidebarBody > .sv');
  if (sv && sb.classList.contains('open')) return collapseToPeek(sv.dataset.spot); // full spot: to its peek
  if (sb.classList.contains('spot') || sb.classList.contains('dsheet')) return closeSpotSheet();
  closeSheet();
}
function sheetRelease(sb, close, off) {
  const ease = 'var(--t-exit) var(--ease)';
  const tidy = () =>
    setTimeout(() => {
      sb.style.transition = '';
    }, 320);
  const sv = document.querySelector('#sidebarBody > .sv');
  if (close && sv && sb.classList.contains('open')) {
    // Full to peek: hold the sheet where the finger left it, then let its height
    // settle on the peek's, so it doesn't jump back up first.
    clearTimeout(window._svMotionT);
    sb.style.transition = 'none';
    sb.style.height = Math.max(0, sb.getBoundingClientRect().height - off) + 'px';
    sb.style.transform = '';
    void sb.offsetHeight;
    sheetSwipeClose(sb);
    const t0 = Date.now();
    const settle = () => {
      if (!sb.classList.contains('peek') && Date.now() - t0 < 800) return requestAnimationFrame(settle);
      sb.style.transition = 'height ' + ease;
      sb.style.height = '';
      window._svMotionT = setTimeout(() => {
        sb.style.transition = '';
      }, 320);
    };
    requestAnimationFrame(settle);
    return;
  }
  sb.style.transition = 'transform ' + ease;
  sb.style.transform = '';
  if (close) {
    sheetSwipeClose(sb);
    sb.style.transition = 'transform ' + ease; // the close may set its own; release eases out
  }
  tidy();
}

// The menu: the app card slides back right with the finger.
function setupDrawerSwipe() {
  const app = document.getElementById('app');
  let g = null;
  const pose = (p) => {
    const w = (document.querySelector('.dr-panel') || { offsetWidth: 240 }).offsetWidth + 22;
    app.style.transform =
      'translateX(' + -w * (1 - p) + 'px) scale(' + (0.84 + 0.16 * p) + ') perspective(1400px) rotateY(' + 10 * (1 - p) + 'deg)';
    app.style.borderRadius = 26 * (1 - p) + 'px';
    return w;
  };
  const start = (e) => {
    g = null;
    if (!drawerIsOpen() || e.touches.length !== 1) return;
    g = swipeStart(e.touches[0], e.timeStamp, true);
  };
  const move = (e) => {
    if (!g) return;
    const t = e.touches[0];
    if (!swipeDecide(g, t, 'right')) return;
    e.preventDefault();
    const dx = Math.max(0, t.clientX - g.x - g.slopX);
    app.style.transition = 'none';
    const w = (document.querySelector('.dr-panel') || { offsetWidth: 240 }).offsetWidth + 22;
    swipeSample(g, e.timeStamp, dx);
    pose(Math.min(1, dx / w));
  };
  const end = (e) => {
    if (!g) return;
    const was = g;
    g = null;
    if (was.mode !== 'drag') return;
    const w = (document.querySelector('.dr-panel') || { offsetWidth: 240 }).offsetWidth + 22;
    const close = e.type === 'touchend' && (was.off + was.slopX > w * 0.35 || swipePast(was, Infinity));
    const ease = 'var(--t-exit) var(--ease)';
    app.style.transition = 'transform ' + ease + ', border-radius ' + ease;
    app.style.transform = '';
    app.style.borderRadius = '';
    if (close) closeDrawer(); // what its X does
    setTimeout(() => {
      if (!g) app.style.transition = '';
    }, 320);
  };
  [document.getElementById('drawer'), document.getElementById('drawerScrim')].forEach((el) => {
    if (!el) return;
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end, { passive: true });
    el.addEventListener('touchcancel', end, { passive: true });
  });
}

// Pull-to-refresh: off while anything is open over the map, so a swipe down to
// close something never reloads the app. On the bare map it works as before.
function overlayOpen() {
  const h = document.documentElement;
  if (h.classList.contains('drawer-on')) return true;
  if (document.getElementById('modal') || document.getElementById('pinConfirmBar')) return true;
  const lb = document.getElementById('photoLightbox');
  if (lb && lb.classList.contains('open')) return true;
  const w = document.getElementById('welcomeOverlay');
  if (w && !w.classList.contains('hidden')) return true;
  // Nearby: its chip and closest-spot card sit over the map while it's on.
  const nc = document.getElementById('nearChip');
  if (nc && !nc.hidden) return true;
  const sb = document.getElementById('sidebar');
  return !!(sb && isPhoneLayout() && svShown(sb));
}
function ptrSync() {
  const on = overlayOpen();
  const h = document.documentElement;
  if (h.classList.contains('no-ptr') !== on) h.classList.toggle('no-ptr', on);
}
function setupPtrGuard() {
  if (!window.MutationObserver) return;
  const mo = new MutationObserver(ptrSync);
  const watch = (el, opts) => el && mo.observe(el, opts);
  watch(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  watch(document.body, { childList: true });
  ['sidebar', 'photoLightbox', 'welcomeOverlay', 'nearChip'].forEach((id) =>
    watch(document.getElementById(id), { attributes: true, attributeFilter: ['class', 'hidden'] }),
  );
  ptrSync();
}
/* ── MAP: marker rendering ── */
function drawMarkers() {
  cluster.clearLayers();
  window._spotMarkers = {};
  visibleSpots().forEach((s) => {
    // Zoomed out (or in the Districts view), the circles and pins stand in for the spots.
    if (plHidesSpot(s)) return;
    const closed = s.status !== 'active',
      unverified = s.verified === false || (!s.verified && !s.saved); // the saved copy doesn't say
    const m = L.marker([s.lat, s.lng], {
      icon: pinIcon(closed, unverified, hetBiaActive(s)),
      title: spotTitle(s),
      alt: spotTitle(s),
    });
    const _ptu =
      coverUrl(s) || (s.photos && s.photos.length ? s.photos[0].url : '');
    const popPhoto = _ptu
      ? `<img class="popup-thumb" ${photoSrc(_ptu, 240, 80, true)} onclick="map.closePopup();isPhoneLayout()?peekDetail('${s.id}'):showDetail('${s.id}')" alt="">`
      : '';
    const popOpen = hetBiaActive(s)
      ? '<span style="color:#c62828;font-weight:700;font-size:11px"> · ' + hetBiaLabel(s) + '</span>'
      : isOpen(s)
        ? '<span style="color:#2e7d32;font-weight:700;font-size:11px"> · Open now</span>'
        : openNowOn() && hoursUnconfirmed(s)
          ? ' · ' + HOURS_UNCONFIRMED_TAG
          : '';
    const popAvg = spotAvg(s);
    m.bindPopup(
      `${popPhoto}<div style="padding:6px 8px 6px"><b style="font-size:14px">${esc(spotTitle(s))}</b>${popOpen}<div style="margin:5px 0">${popAvg ? `<span class="rate-pill">${scoreGlass(popAvg)}</span> <span style="color:#888;font-size:11px">(${ratingCount(s)} rating${ratingCount(s) === 1 ? '' : 's'})</span>` : '<span style="color:#888;font-size:11px">No ratings yet</span>'}</div>${s.pricePerGlass ? `<div style="color:#888;font-size:11px;margin-bottom:6px">${esc(s.pricePerGlass)}</div>` : ''}<button onclick="map.closePopup();isPhoneLayout()?peekDetail('${s.id}'):showDetail('${s.id}')" style="background:var(--gold);color:var(--nav-bg);border:none;border-radius:7px;padding:6px 0;font-size:12px;font-weight:700;cursor:pointer;width:100%;font-family:inherit">View details ${ic('next')}</button></div>`,
      {
        maxWidth: 220,
        autoPanPaddingBottomRight: L.point(0, 80),
        className: 'bh-popup',
      },
    );
    // Beyond the Near me circle: still on the map, just quieter. (A class, because
    // clustering resets a marker's own opacity.)
    if (nearFar(s))
      m.on('add', () => {
        if (m._icon) m._icon.classList.add('pin-far');
      });
    window._spotMarkers[s.id] = m;
    cluster.addLayer(m);
  });
  if (window._showGhosts && !plHidesSpots()) {
    spots
      .filter((s) => s.status === 'perm_closed')
      .forEach((s) => {
        const gm = L.marker([s.lat, s.lng], {
          icon: ghostIcon(),
          title: spotTitle(s) + ' (closed)',
          alt: spotTitle(s) + ' (closed)',
        });
        gm.bindPopup(
          '<div style="padding:6px 8px"><b style="font-size:14px">' +
            esc(spotTitle(s)) +
            '</b><div style="color:#888;font-size:11px;margin:3px 0">' + ic('candle-full') + ' Closed' +
            (s.closedAt ? ' · ' + s.closedAt : '') +
            '</div><button onclick="map.closePopup();isPhoneLayout()?peekDetail(\'' +
            s.id +
            "'):showDetail('" +
            s.id +
            '\')" style="background:#8a8272;color:#fff;border:none;border-radius:7px;padding:5px 0;font-size:12px;font-weight:700;cursor:pointer;width:100%;font-family:inherit">View ' + ic('next') + '</button></div>',
          { maxWidth: 200, className: 'bh-popup' },
        );
        cluster.addLayer(gm);
      });
  }
  plRender();
}

/* ============================================================
   FILTERING — spot search and filter logic
   ============================================================ */
// A map link pasted in Search, while it opens: { q, state, seq }. See SEARCH: A MAP LINK.
var _sl = null,
  _slSeq = 0;
function onSearch() {
  const q = document.getElementById('searchBox').value;
  const clr = document.getElementById('searchClear');
  if (clr) clr.classList.toggle('show', q.length > 0);
  // Typing replaces "Nearest to" a place picked earlier (a space too, so the
  // map's box, which shows the place, never holds both).
  if (q) placeClear(true);
  if (_sl && _sl.q !== q.trim()) _sl = null; // the text changed: drop the old link's answer
  placesSchedule(q.trim());
  msSync();
  clearTimeout(window._searchT);
  window._searchT = setTimeout(() => {
    // A map link also takes the place of start-up's list skeleton, so
    // "Opening the link…" shows at once (the list itself waits for start-up).
    const skel = !!document.querySelector('#sidebarBody .sk-row');
    if (listShowing() || searchModeOn() || (skel && searchLinkQ())) renderList();
  }, 120);
}
function clearSearch() {
  const sb = document.getElementById('searchBox');
  if (sb) sb.value = '';
  const clr = document.getElementById('searchClear');
  if (clr) clr.classList.remove('show');
  msSync();
  const rb = document.getElementById('resultBar');
  if (rb) {
    rb.textContent = '';
    rb.classList.remove('show');
  }
  // Clear only clears: it redraws the list if that's what's showing, and never
  // swaps another panel for it.
  if (listShowing()) renderList();
}
function clearFilters() {
  const setV = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  };
  const setC = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.checked = val;
  };
  window._vibeFilter = [];
  updateVibeBtn();
  setV('fRating', '0');
  setV('fPrice', '0');
  setC('fOpen', false);
  setC('fVerified', false);
  try {
    sessionStorage.removeItem('bhFilters');
  } catch (e) {}
  renderList();
}
// "Clear filters" on the Showing line: every filter and the search box.
function clearAllFilters() {
  const sb = document.getElementById('searchBox');
  if (sb) sb.value = '';
  const clr = document.getElementById('searchClear');
  if (clr) clr.classList.remove('show');
  clearTimeout(window._searchT);
  msSync();
  clearFilters();
}
// The filters that are on, by name. Vibes count as one, however many are picked.
function activeFilterNames() {
  const v = (id) => (document.getElementById(id) || {}).value;
  const c = (id) => !!(document.getElementById(id) || {}).checked;
  return [
    (window._vibeFilter || []).length && 'Vibe',
    +v('fRating') > 0 && 'Rating',
    +v('fPrice') > 0 && 'Price',
    c('fOpen') && 'Open now',
    c('fVerified') && 'Verified only',
  ].filter(Boolean);
}
// "Open now and Verified only"
function joinAnd(a) {
  return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
}
// Filters button: full when any filter is set (the state rule).
function markFiltersBtn() {
  const b = document.getElementById('filtersBtn');
  if (!b) return;
  const n = activeFilterNames().length;
  b.classList.toggle('filters-on', n > 0);
  const lbl = document.getElementById('filtersLbl');
  if (lbl) lbl.textContent = n ? ' Filters · ' + n : ' Filters';
}
// "Local favourite" carries the nón lá wherever a vibe shows (design kit rule).
function vibeHTML(v) {
  return (v === 'Local favourite' ? ic('nonla', 'ic-nonla') + ' ' : '') + esc(v);
}
function saveFilters() {
  try {
    const f = {
      w: whereEncode(_where),
      v: window._vibeFilter || [],
      r: (document.getElementById('fRating') || {}).value || '0',
      p: (document.getElementById('fPrice') || {}).value || '0',
      o: !!(document.getElementById('fOpen') || {}).checked,
      vf: !!(document.getElementById('fVerified') || {}).checked,
      rad: (document.getElementById('fRadius') || {}).value || '',
    };
    sessionStorage.setItem('bhFilters', JSON.stringify(f));
  } catch (e) {}
}
// Filters last only while the app is open: they survive a reload, but not closing
// and opening it again. Older versions kept them for good; that copy is removed.
function loadFilters() {
  try {
    localStorage.removeItem('bhFilters');
  } catch (e) {}
  try {
    const raw = sessionStorage.getItem('bhFilters');
    if (!raw) return;
    const f = JSON.parse(raw);
    const setV = (id, val) => {
      const el = document.getElementById(id);
      if (el && val != null) el.value = val;
    };
    const setC = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.checked = !!val;
    };
    // The Where filter; older versions saved a Hanoi area instead.
    _where = whereDecode(f.w) || (f.d ? whereFromArea(f.d) : null);
    window._vibeFilter = Array.isArray(f.v) ? f.v : f.v ? [f.v] : [];
    updateVibeBtn();
    setV('fRating', f.r);
    setV('fPrice', f.p);
    setC('fOpen', f.o);
    setC('fVerified', f.vf);
    // Near me distances: 500 m, 1, 2 or 5 km. Anything else saved goes to 1 km.
    if (f.rad) setV('fRadius', ['0.5', '1', '2', '5'].includes(String(f.rad)) ? String(f.rad) : '1');
  } catch (e) {}
}
/* ── SEARCH: a forgiving matcher, built in (no library) ────────────────
   Finds spots however people type: accents, capitals, hyphens and spaces don't
   matter, small typos are forgiven, and a few English place names work. Used by
   the spot list and map (visibleSpots) and by Admin → Spots and Users. */

// Accents, đ, capitals (areaKey), then punctuation (hyphens, apostrophes...) as spaces.
function searchFold(t) {
  return areaKey(t)
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
// Letters allowed to be wrong in a word: 4 to 7 letters 1, 8 or more 2, else 0.
function searchTypos(w) {
  const n = w.length;
  return n >= 8 ? 2 : n >= 4 ? 1 : 0;
}
// Edit distance with neighbour swaps (optimal string alignment), stopping early
// once it's past max.
function searchEdits(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2 = null,
    p1 = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(p1[j] + 1, row[j - 1] + 1, p1[j - 1] + cost);
      if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        v = Math.min(v, p2[j - 2] + 1);
      row.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    p2 = p1;
    p1 = row;
  }
  return p1[b.length];
}
// The query: the whole of it, plus units that must each match. An English place
// name is one unit that matches through its own words or the places it stands for.
function searchParse(raw) {
  let q = searchFold(raw);
  if (!q) return null;
  const whole = q;
  const units = [];
  Object.keys(SEARCH_ALIASES)
    .sort((a, b) => b.length - a.length)
    .forEach((k) => {
      const kf = searchFold(k);
      const re = new RegExp('(^| )' + kf.replace(/ /g, ' ?') + '(?= |$)');
      if (re.test(q)) {
        units.push({ words: kf.split(' '), terms: SEARCH_ALIASES[k].map(searchFold) });
        q = q.replace(re, ' ').trim();
      }
    });
  q.split(' ')
    .filter(Boolean)
    .forEach((w) => units.push({ words: [w] }));
  return { whole, units };
}
// An item's searchable fields, folded once and kept until the text changes.
// kinds: 'title' (nickname, sign name, display name), 'area', 'vibe' or 'text'.
const _searchCache = new WeakMap();
function searchFields(item, texts) {
  const sig = texts.map((t) => t[0] + ':' + t[1]).join('\u0001');
  const hit = _searchCache.get(item);
  if (hit && hit.sig === sig) return hit.fields;
  const fields = texts.map(([kind, text]) => {
    const f = searchFold(text);
    return { kind, f, words: f ? f.split(' ') : [], c: f.replace(/ /g, '') };
  });
  _searchCache.set(item, { sig, fields });
  return fields;
}
// Rank tiers, best first: 0 whole query in a title; 1 a word starts a title;
// 2 exact word anywhere; 3 area; 4 typo; 5 vibe.
function searchWordTier(w, fields) {
  let best = null;
  const take = (t) => (best = best === null ? t : Math.min(best, t));
  const allow = searchTypos(w);
  for (const fd of fields) {
    if (!fd.f) continue;
    const base = fd.kind === 'area' ? 3 : fd.kind === 'vibe' ? 5 : 2;
    if (fd.kind === 'title' && fd.words[0] && fd.words[0].startsWith(w)) take(1);
    if (fd.words.includes(w)) take(base);
    else if (fd.words.some((x) => x.startsWith(w))) take(base);
    else if (w.length >= 4 && fd.c.includes(w)) take(base);
    else if (allow) {
      if (
        fd.words.some((x) => searchEdits(w, x, allow) <= allow) ||
        searchEdits(w, fd.c, allow) <= allow
      )
        take(fd.kind === 'vibe' ? 5 : 4);
    }
  }
  return best;
}
function searchUnitTier(u, fields) {
  let best = null;
  const take = (t) => (best = best === null ? t : Math.min(best, t));
  if (u.terms)
    u.terms.forEach((t) => {
      const tc = t.replace(/ /g, '');
      fields.forEach((fd) => {
        if (fd.f && (fd.f.includes(t) || fd.c.includes(tc)))
          take(fd.kind === 'area' ? 3 : fd.kind === 'vibe' ? 5 : 2);
      });
    });
  const own = u.words.map((w) => searchWordTier(w, fields));
  if (own.every((t) => t !== null)) take(Math.max(...own));
  return best;
}
// items: in today's order. textsOf(item): [[kind, text], ...].
// Returns { mode: 'all' | 'closest' | 'none', list, tier: Map(item -> tier) }.
// 'all': every word matched, best first, ties in today's order. 'closest': nothing
// matched every word, so up to 5 that match the most. 'none': nothing came close.
function searchRank(items, raw, textsOf) {
  const P = searchParse(raw);
  if (!P) return { mode: 'all', list: items, tier: new Map() };
  const wc = P.whole.replace(/ /g, '');
  const scored = items.map((item, i) => {
    const fields = searchFields(item, textsOf(item));
    let matched = 0,
      tier = 9;
    for (const u of P.units) {
      const t = searchUnitTier(u, fields);
      if (t !== null) {
        matched++;
        tier = Math.min(tier, t);
      }
    }
    if (
      fields.some(
        (fd) =>
          fd.kind === 'title' &&
          fd.f &&
          (fd.f.includes(P.whole) || (wc.length >= 4 && fd.c.includes(wc))),
      )
    )
      tier = 0;
    return { item, i, matched, tier, all: matched === P.units.length };
  });
  const byRank = (a, b) => a.tier - b.tier || a.i - b.i;
  const all = scored.filter((x) => x.all).sort(byRank);
  if (all.length)
    return { mode: 'all', list: all.map((x) => x.item), tier: new Map(all.map((x) => [x.item, x.tier])) };
  const close = scored
    .filter((x) => x.matched > 0)
    .sort((a, b) => b.matched - a.matched || byRank(a, b))
    .slice(0, 5);
  return close.length
    ? { mode: 'closest', list: close.map((x) => x.item), tier: new Map(close.map((x) => [x.item, x.tier])) }
    : { mode: 'none', list: [], tier: new Map() };
}
// A spot's searchable text.
function spotSearchTexts(s) {
  return [
    ['title', s.nickname],
    ['title', s.name],
    ['area', s.district],
    ['area', (placeOf(s) || _plById[s.place_id] || {}).name || ''],
    ['area', spotProvince(s)],
    ['text', s.address],
    ['vibe', (s.vibes || []).join(' ')],
  ];
}
// The spots the filters allow, then the search on top (best match first). The
// search result is kept in window._search for the list (ranking, Closest matches).
function visibleSpots() {
  const raw = searchLinkQ() ? '' : document.getElementById('searchBox').value; // a link isn't words to match
  const vibeSel = window._vibeFilter || [];
  const minR = +document.getElementById('fRating').value,
    maxP = +document.getElementById('fPrice').value;
  const openOnly = document.getElementById('fOpen').checked;
  const verifiedOnly = document.getElementById('fVerified').checked;
  // Near me doesn't hide anything: its distance is a circle on the map.
  const filtered = spots.filter((s) => {
    if (s.status === 'perm_closed') return false;
    if (!whereMatches(s)) return false;
    if (vibeSel.length && !vibeSel.some((vv) => (s.vibes || []).includes(vv)))
      return false;
    if (minR && spotAvg(s) < minR) return false;
    if (maxP) {
      const p = parseInt((s.pricePerGlass || '').replace(/\D/g, '')) || 0;
      if (!p || p > maxP) return false;
    }
    if (openOnly && !isOpen(s) && !hoursUnconfirmed(s)) return false;
    if (verifiedOnly && !s.verified) return false;
    return true;
  });
  if (!searchFold(raw)) {
    window._search = null;
    return filtered;
  }
  window._search = searchRank(filtered, raw, spotSearchTexts);
  return window._search.list;
}

/* ============================================================
   VIBE FILTER (multi-select) + SURPRISE PICKER
   ============================================================ */
function updateVibeBtn() {
  const btn = document.getElementById('fVibeBtn');
  if (!btn) return;
  const sel = window._vibeFilter || [];
  btn.textContent = sel.length
    ? sel.length === 1
      ? sel[0]
      : sel.length + ' vibes'
    : 'Any vibe';
  btn.style.borderColor = sel.length ? 'var(--gold)' : 'var(--line)';
  btn.style.fontWeight = sel.length ? '700' : '400';
}
function openVibeFilter() {
  const sel = window._vibeFilter || [];
  const chips = VIBES.map((v) => {
    const on = sel.includes(v);
    return (
      '<button type="button" data-v="' +
      esc(v) +
      '" data-on="' +
      (on ? '1' : '0') +
      '" class="chip-pick" onclick="toggleVibePick(this)">' +
      vibeHTML(v) +
      '</button>'
    );
  }).join('');
  modal(
    '<h2 style="margin:0 0 4px;font-size:18px">Filter by vibe</h2>' +
      '<p style="font-size:12px;color:var(--muted);margin:2px 0 12px">Pick any that appeal. Shows spots matching at least one.</p>' +
      '<div id="vibePicks" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px">' +
      chips +
      '</div>' +
      '<button class="btn-gold" style="width:100%" onclick="applyVibeFilter()">Show spots</button>' +
      '<button class="btn-line" style="width:100%;margin-top:8px" onclick="clearVibeFilter()">Clear vibes</button>',
  );
}
function toggleVibePick(btn) {
  const on = btn.getAttribute('data-on') === '1';
  btn.setAttribute('data-on', on ? '0' : '1');
}
function applyVibeFilter() {
  window._vibeFilter = [
    ...document.querySelectorAll('#vibePicks button[data-on="1"]'),
  ].map((b) => b.getAttribute('data-v'));
  updateVibeBtn();
  closeModal();
  renderList();
  saveFilters();
}
function clearVibeFilter() {
  window._vibeFilter = [];
  updateVibeBtn();
  closeModal();
  renderList();
  saveFilters();
}
function surpriseSpot() {
  let pool = visibleSpots();
  const bounds =
    typeof map !== 'undefined' && map && map.getBounds ? map.getBounds() : null;
  if (bounds) pool = pool.filter((s) => bounds.contains([s.lat, s.lng]));
  if (!pool.length) {
    showToast('No spots in view. Zoom out a little, then try Random again.');
    return;
  }
  const s = pool[Math.floor(Math.random() * pool.length)];
  if (typeof map !== 'undefined' && map && map.setView)
    map.setView([s.lat, s.lng], 16);
  if (isPhoneLayout()) peekDetail(s.id);
  else showDetail(s.id);
}

/* ============================================================
   LIST — sidebar spot list rendering
   ============================================================ */
function sortBarHTML(sortByDist) {
  const m = window._sortMode || 'top';
  const chip = (id, label) =>
    `<button class="lsort${m === id ? ' on' : ''}" onclick="setSort('${id}')">${label}</button>`;
  return (
    '<div class="list-sort">' +
    chip('top', 'Top rated') +
    chip('week', ic('popular') + ' This week') +
    chip('new', 'Newest') +
    '</div>' +
    (m === 'top' && !sortByDist
      ? '<div style="font-size:11px;color:var(--muted);padding:0 12px 6px">Ranked by rating and number of reviews. A spot needs reviews from 2 different people, and its creator&#39;s own review doesn&#39;t count.</div>'
      : '')
  );
}
function setSort(mode) {
  window._sortMode = mode;
  renderList();
}
function rankingAvg(s) {
  // The saved copy has no reviews, only the score and how many rated it.
  if (s.saved) return { n: s.saved.n, avg: s.saved.avg };
  const a = scoredReviews(s)
    .map(revAvg)
    .filter((x) => x > 0);
  return {
    n: a.length,
    avg: a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0,
  };
}
// Ranked spots need two different people besides the creator. Anonymous reviews still
// count toward the score, but they can't show that a second person was there.
function isRanked(s) {
  if (s.saved) return s.saved.n >= 2;
  const people = new Set(
    scoredReviews(s)
      .filter((r) => r.userId && r.userId !== 'anon' && revAvg(r) > 0)
      .map((r) => r.userId),
  );
  return people.size >= 2;
}
// Bayesian average: (v*R + m*C) / (v + m)
function adjRating(s) {
  if (!isRanked(s)) return 0;
  const { n, avg } = rankingAvg(s);
  const m = 5;
  const prior = window._globalAvg || 4.0;
  return (avg * n + prior * m) / (n + m);
}
function spotTime(s) {
  return new Date(s.createdAt || 0).getTime() || 0;
}
async function loadWeekPopular() {
  window._weekLoaded = true;
  try {
    const { data } = await db.rpc('week_checkin_counts');
    const map = {};
    (data || []).forEach((r) => {
      map[r.spot_id] = r.n;
    });
    window._weekCounts = map;
  } catch (e) {}
  // Only redraw the list if it's what's showing. The counts can arrive after
  // someone has opened a panel (Games, Lost spots) or a spot, which stays put.
  const body = document.getElementById('sidebarBody');
  if (adding || (body && body.querySelector('.panel, :scope > .sv'))) return;
  renderList();
}
function renderList(sortByDist) {
  markFiltersBtn();
  updateLatestDot();
  {
    var _tb = document.querySelector('.toolbar');
    if (_tb) _tb.style.display = '';
  }
  adding = false;
  clearEditPin();
  if (tmpMarker) {
    map.removeLayer(tmpMarker);
    tmpMarker = null;
  }
  drawMarkers();
  renderListBody(sortByDist);
}
// Keeps the list in step with the map. Only runs while the list is on screen, so an
// open spot or the add-a-spot form is never rebuilt.
map.on('moveend', () => {
  if (document.getElementById('areaLine')) renderListBody();
});
// The search bar, filters and "Showing N of M" belong to the spot list, so they
// show only while the panel holds the list. One watcher decides, whatever
// opened the panel: the list marks the element it drew, anything else replaces it.
let _listFirst = null;
function renderListBody(sortByDist) {
  drawListBody(sortByDist);
  const body = document.getElementById('sidebarBody');
  _listFirst = body ? body.firstElementChild : null;
  syncListTools();
}
function listShowing() {
  const body = document.getElementById('sidebarBody');
  return !!body && !!_listFirst && body.firstElementChild === _listFirst;
}
// Start-up can end after the splash has gone (slow phone data), when the person
// may already have opened a spot, a form, Add a spot or a panel. Its last steps
// leave those alone: only the list (or start-up's own skeleton) is redrawn.
function startupMayRedraw() {
  if (adding || tmpMarker || document.getElementById('addSpotForm')) return false;
  const body = document.getElementById('sidebarBody');
  return !!body && (listShowing() || !!body.querySelector('.sk-row, .sv-skel, .nodata-note'));
}
// ...and nothing else is going on either: no search, menu or card open.
function startupUntouched() {
  if (!startupMayRedraw() || document.getElementById('modal')) return false;
  if (document.documentElement.classList.contains('drawer-on')) return false;
  const sb = document.getElementById('sidebar');
  if (sb && sb.classList.contains('search-mode')) return false;
  const box = document.getElementById('searchBox');
  return !(box && (box.value || document.activeElement === box));
}
function syncListTools() {
  const sb = document.getElementById('sidebar');
  if (sb) sb.classList.toggle('not-list', !listShowing());
}
(function () {
  const body = document.getElementById('sidebarBody');
  if (body && window.MutationObserver)
    new MutationObserver(syncListTools).observe(body, { childList: true });
})();
// The list skeleton from index.html, put back if the list is drawn before the
// spots are in (a map link pasted at start-up, then cleared): never "No spots".
const LIST_SKELETON_HTML = (function () {
  const b = document.getElementById('sidebarBody');
  return b && b.querySelector('.sk-row') ? b.innerHTML : '';
})();
// The list's order: by distance from a picked place or from you (Near me),
// else by the sort chips; a search puts its best matches first, and Open now
// puts confirmed hours first. The panel's list and Search on the map share it.
function listOrder(list, origin, place) {
  const distTo = (s) => dist(origin[0], origin[1], s.lat, s.lng);
  let dividerAt = -1;
  let farDividerAt = -1;
  if (origin) {
    list = list.slice().sort((a, b) => distTo(a) - distTo(b));
    // Near me hides nothing; spots beyond its circle follow a label.
    if (!place) {
      const far = list.findIndex((s) => distTo(s) > nearRadius());
      if (far >= 0) farDividerAt = far;
    }
  } else {
    const rated = spots
      .filter((x) => x.status !== 'perm_closed' && isRanked(x))
      .map(rankingAvg);
    window._globalAvg = rated.length
      ? rated.reduce((a, x) => a + x.avg, 0) / rated.length
      : 4.0;
    const mode = window._sortMode || 'top';
    const wc = window._weekCounts || {};
    if (mode === 'new')
      list = list.slice().sort((a, b) => spotTime(b) - spotTime(a));
    else if (mode === 'week')
      list = list
        .slice()
        .sort(
          (a, b) =>
            (wc[b.id] || 0) - (wc[a.id] || 0) || adjRating(b) - adjRating(a),
        );
    else {
      const ranked = list
        .filter(isRanked)
        .sort((a, b) => adjRating(b) - adjRating(a) || rankingAvg(b).avg - rankingAvg(a).avg);
      const unranked = list
        .filter((s) => !isRanked(s))
        .sort((a, b) => spotTime(b) - spotTime(a));
      list = ranked.concat(unranked);
      if (unranked.length) dividerAt = ranked.length;
    }
  }
  // A search puts the best matches first; ties keep the order above. Closest
  // matches keep their own order (most words matched first).
  const srch = window._search;
  if (srch && srch.mode === 'closest') {
    const inList = new Set(list);
    list = srch.list.filter((s) => inList.has(s));
    dividerAt = farDividerAt = -1;
  } else if (srch && srch.mode === 'all') {
    const pos = new Map(list.map((s, i) => [s, i]));
    const t = (s) => (srch.tier.has(s) ? srch.tier.get(s) : 9);
    list = list.slice().sort((a, b) => t(a) - t(b) || pos.get(a) - pos.get(b));
    dividerAt = farDividerAt = -1;
  }
  // Open now: spots with confirmed hours first, then those without, labelled.
  let hoursDividerAt = -1;
  if (openNowOn()) {
    const known = list.filter((s) => !hoursUnconfirmed(s));
    const unknown = list.filter(hoursUnconfirmed);
    if (unknown.length) {
      list = known.concat(unknown);
      hoursDividerAt = known.length;
      dividerAt = farDividerAt = -1;
    }
  }
  return { list, dividerAt, farDividerAt, hoursDividerAt };
}
function drawListBody() {
  if (searchLinkPaint()) return;
  if (!spotsLoaded && LIST_SKELETON_HTML) {
    document.getElementById('sidebarBody').innerHTML = LIST_SKELETON_HTML;
    return;
  }
  let list = visibleSpots();
  const q = searchLinkQ() ? '' : (document.getElementById('searchBox').value || '').trim();
  const searching = !!q;
  // Distances count from a place picked in Search, else from you (Near me).
  const place = window._placeOrigin;
  const origin = place ? [place.lat, place.lng] : window._me || null;
  const distTo = (s) => dist(origin[0], origin[1], s.lat, s.lng);
  // A search, Near me, a picked place or the Where filter looks everywhere;
  // otherwise show what the map shows.
  const byArea = !searching && !origin && !_where;
  const beforeArea = list.length;
  if (byArea) {
    const bounds = map.getBounds();
    list = list.filter((s) => bounds.contains([s.lat, s.lng]));
  }
  const ord = listOrder(list, origin, place);
  list = ord.list;
  const { dividerAt, farDividerAt, hoursDividerAt } = ord;
  const srch = window._search;
  if (!window._weekLoaded) loadWeekPopular();
  const body = document.getElementById('sidebarBody');
  const filterNames = activeFilterNames();
  // Hidden until the list is drawn; see showResultBar below.
  showResultBar(0, 0);
  if (!spots.length) {
    body.innerHTML =
      '<div class="empty-note">' + ic('glass-full') + ' No spots yet.<br><br><b>Sign in</b>, then tap <b>+ Add spot</b> to put the first bia hơi on the map!</div>';
    return;
  }
  const someHidden =
    byArea &&
    spots.some((s) => s.status === 'active' && !map.getBounds().contains([s.lat, s.lng]));
  const showAllBtn = someHidden
    ? ' · <button class="vote" style="text-decoration:underline" onclick="plShowAll()">See all places</button>'
    : '';
  // Search tab: chips and recent searches on top, Places after the spots. When
  // no spot matches every word typed (closest matches, or none), Places go first.
  const sxMode = searchModeOn();
  const placesSec = sxMode && searching ? '<div id="placesSec">' + placesHTML() + '</div>' : '';
  const placesFirst = !!placesSec && (!list.length || !!(window._search && window._search.mode !== 'all'));
  const pre = whereChipHTML('list') + (sxMode ? searchExtrasHTML(q) : '') + (placesFirst ? placesSec : '');
  const post = placesFirst ? '' : placesSec;
  if (_where && !whereHasSpots()) {
    body.innerHTML = pre + whereEmptyHTML() + post;
    return;
  }
  if (!list.length && byArea && beforeArea) {
    body.innerHTML = pre + `<div id="areaLine" class="empty-note">No spots in this area.${showAllBtn}<br>Move the map to see more.</div>`;
    return;
  }
  if (!list.length) {
    // Name the filters that are on, so a forgotten one is easy to spot.
    const onTxt = filterNames.length
      ? esc(joinAnd(filterNames)) + (filterNames.length === 1 ? ' is on.' : ' are on.')
      : '';
    body.innerHTML = pre + (searching
      ? emptyStateHTML({
          icon: ic('search'),
          title: 'No spots found',
          text:
            'Know it? <a class="es-link" onclick="startAdd()">Add it to the map</a>' +
            (onTxt ? '<br>' + onTxt : ''),
          cta: filterNames.length ? 'Clear search and filters' : 'Clear search',
          onclick: filterNames.length ? 'clearAllFilters()' : 'clearSearch()',
        })
      : emptyStateHTML({
          icon: ic('filters'),
          title: 'No spots found',
          text: onTxt || 'Nothing matches right now.',
          cta: 'Clear filters',
          onclick: 'clearFilters()',
        })) + post;
    return;
  }
  const _wk = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const _new = spots.filter((s) => s.createdAt && s.createdAt > _wk);
  const _newSec = '';
  // What heads the list: where distances count from, the search count, or the sort chips.
  const listHead = place
    ? `<div class="place-head">${ic('pin-full')}<span>Nearest to <b>${esc(place.title)}</b></span><button type="button" class="place-head-x" onclick="placeClear()" aria-label="Back to all spots">${ic('close')}</button></div>`
    : origin
      ? `<div class="dist-note">${ic('nearme-full')} Sorted by distance from you</div>`
      : sxMode && searching
        ? `<div class="sx-sec"><span>${list.length} spot${list.length === 1 ? '' : 's'}</span></div>`
        : sortBarHTML(false);
  body.innerHTML =
    pre +
    listHead +
    (byArea
      ? `<div id="areaLine" style="font-size:12px;font-weight:600;color:var(--muted);padding:0 12px 8px">${list.length} spot${list.length === 1 ? '' : 's'} in this area${showAllBtn}</div>`
      : '') +
    (srch && srch.mode === 'closest'
      ? '<div class="search-note">No exact match. Closest matches:</div>'
      : '') +
    _newSec +
    list
      .map((s, _i) => {
        const _dividerStyle =
          'font-size:12px;font-weight:700;color:var(--muted);padding:14px 12px 8px;border-top:1px solid var(--line);margin-top:6px';
        const _divider =
          _i === dividerAt
            ? '<div style="' + _dividerStyle + '">Not enough reviews yet</div>'
            : _i === hoursDividerAt
              ? '<div style="' + _dividerStyle + '">Hours not confirmed: may be open</div>'
              : _i === farDividerAt
                ? '<div style="' + _dividerStyle + '">Further than ' + radiusLabel(nearRadius()) + '</div>'
                : '';
        const open = isOpen(s),
          closed = s.status !== 'active';
        const d = origin ? distTo(s) : null;
        const dtxt =
          d !== null
            ? `<span style="background:#e8f0fe;color:#185fa5;border-radius:20px;padding:1px 7px;font-size:11px;font-weight:700">${d < 1 ? (d * 1000).toFixed(0) + 'm' : d.toFixed(1) + 'km'}</span>`
            : '';
        const _wc = window._weekCounts || {};
        const hotTag =
          (_wc[s.id] || 0) >= 2
            ? '<span style="background:#fff1e0;color:#c2410c;border:1px solid #fed7aa;border-radius:20px;padding:1px 7px;font-size:10px;font-weight:800;white-space:nowrap">' + ic('popular') + ' Popular this week</span>'
            : '';
        const verBadge = s.verified || s.saved // the saved copy doesn't say
          ? ''
          : `<span class="chip unverified">Unverified</span> `;
        const reviewed = cur && s.reviews.some((r) => r.userId === cur.id);
        const rvBadge = reviewed
          ? '<span style="position:absolute;bottom:3px;right:3px;background:#4caf50;color:#fff;border-radius:50%;width:17px;height:17px;font-size:10px;font-weight:700;line-height:17px;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.25)">' + ic('confirm') + '</span>'
          : '';
        const bkBadge =
          cur && (cur.bookmarks || []).includes(s.id)
            ? '<span class="list-bk" aria-label="Saved">' + ic('save-full') + '</span>'
            : '';
        const thumb =
          s.photos && s.photos.length
            ? `<div style="position:relative;flex-shrink:0">${bkBadge}${rvBadge}<img class="list-thumb" ${photoSrc(s.photos[0].url, 62, 62)} alt=""></div>`
            : `<div class="list-thumb-ph" style="position:relative">${bkBadge}${rvBadge}${ic('glass')}</div>`;
        return `${_divider}<div class="list-item" onclick="showDetail('${s.id}')">
      ${thumb}
      <div class="list-text">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px">
          <h3 style="margin:0 0 3px;flex:1;min-width:0">${verBadge}${spotTitleHTML(s)}</h3>
          ${hetBiaActive(s) ? '<span class="chip closed" style="flex-shrink:0;white-space:nowrap;margin-top:1px">' + ic('hetbia') + ' Hết bia</span>' : ''}${closed ? '<span class="chip closed" style="flex-shrink:0;white-space:nowrap;margin-top:1px">' + (s.status === 'perm_closed' ? ic('candle') + ' Closed' : 'Temp closed') + '</span>' : open ? '<span class="chip open" style="flex-shrink:0;white-space:nowrap;margin-top:1px">' + ic('opennow') + ' Open</span>' : ''}
        </div>
        <div class="meta"><span>${(() => {
          const a = spotAvg(s);
          return a
            ? `<span class="rate-pill">${scoreGlass(a)}</span>`
            : '<i style="color:var(--muted)">new</i>';
        })()}&nbsp;${ratingCount(s) ? '(' + ratingCount(s) + ') ' : ''}${dtxt}${hotTag ? ' ' + hotTag : ''}</span>
        <span>${[spotWhere(s) ? esc(spotWhere(s)) : '', s.pricePerGlass ? esc(s.pricePerGlass) : '', s.openH != null && s.closeH != null && !closed ? fmtHr(s.openH) + '–' + fmtHr(s.closeH) : openNowOn() && hoursUnconfirmed(s) ? HOURS_UNCONFIRMED_TAG : ''].filter(Boolean).join(' · ')}</span></div>
      </div></div>`;
      })
      .join('') +
    post;
  staggerRows(body);
  // "Showing 24 of 51 spots · Clear filters" whenever a filter or the search is
  // narrowing the list. 24 counts every row drawn above (ranked, "Not enough
  // reviews yet" and "Hours not confirmed" alike); 51 is what the same area
  // shows with nothing on. An empty list says so itself, so no line then.
  if (filterNames.length || searching) {
    const inView = byArea ? map.getBounds() : null;
    const totalHere = spots.filter(
      (s) =>
        s.status !== 'perm_closed' &&
        whereMatches(s) &&
        (!inView || inView.contains([s.lat, s.lng])),
    ).length;
    showResultBar(body.querySelectorAll('.list-item').length, totalHere);
  }
}
function showResultBar(shown, total) {
  const rb = document.getElementById('resultBar');
  if (!rb) return;
  if (shown > 0 && shown < total) {
    rb.innerHTML =
      'Showing ' +
      shown +
      ' of ' +
      total +
      ' spots · <button type="button" class="rb-clear" onclick="clearAllFilters()">Clear filters</button>';
    rb.classList.add('show');
  } else {
    rb.textContent = '';
    rb.classList.remove('show');
  }
}

/* ============================================================
   DETAIL — spot detail panel
   ============================================================ */
function toggleMore(id) {
  const m = document.getElementById('txm_' + id);
  const e = document.getElementById('txe_' + id);
  const b = document.getElementById('txb_' + id);
  if (!m) return;
  const open = m.style.display !== 'none';
  m.style.display = open ? 'none' : 'inline';
  if (e) e.style.display = open ? 'inline' : 'none';
  b.textContent = open ? 'Read more' : 'Show less';
}
function sortedReviews(s, mode) {
  // Blocked people's reviews are hidden here only; they still count in scores.
  const rs = s.reviews.filter((r) => !isBlocked(r.userId));
  if (mode === 'top')
    rs.sort((a, b) => {
      const avg = (r) => {
        const v = Object.values(r.ratings || {}).filter((x) => x > 0);
        return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
      };
      return avg(b) - avg(a);
    });
  else if (mode === 'helpful')
    rs.sort((a, b) => (b.helpful || []).length - (a.helpful || []).length);
  else rs.sort((a, b) => (b.when || '').localeCompare(a.when || ''));
  return rs;
}
function sortReviews(sid, mode, btn) {
  const s = byId(sid);
  if (!s) return;
  document
    .querySelectorAll('#sortBtns .sort-btn')
    .forEach((b) => b.classList.remove('on'));
  btn.classList.add('on');
  document.getElementById('reviewList').innerHTML = sortedReviews(s, mode)
    .map((r) => reviewHTML(s, r))
    .join('');
}
/* ── DRAFTS: unsaved work survives re-renders, reloads and discarded pages ── */
const DRAFT_MAX_AGE = 30 * 24 * 60 * 60 * 1000;
const RESUME_MAX_AGE = 6 * 60 * 60 * 1000;
function draftGet(key) {
  try {
    const d = JSON.parse(localStorage.getItem(key));
    if (!d) return null;
    if (Date.now() - d.at > DRAFT_MAX_AGE) {
      localStorage.removeItem(key);
      return null;
    }
    return d;
  } catch (e) {
    return null;
  }
}
function draftSet(key, d) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...d, at: Date.now() }));
  } catch (e) {}
}
function draftClear(key) {
  try {
    localStorage.removeItem(key);
  } catch (e) {}
}
// Remembers what was being worked on, so a reloaded page can reopen it.
function setResume(kind, id) {
  if (cur) draftSet('bhResume', { kind, id, uid: cur.id });
}
function clearResume() {
  draftClear('bhResume');
}
function resumeWork() {
  const r = draftGet('bhResume');
  const mine = !!r && !!cur && r.uid === cur.id && Date.now() - r.at <= RESUME_MAX_AGE;
  if (cur) addMoreRetry(mine && r.kind === 'added' ? r.id : null);
  if (!mine) return;
  if (r.kind === 'added') return addMoreResume(r.id);
  if (r.kind === 'review' && byId(r.id))
    Promise.resolve(showDetail(r.id)).then(() => openRate(r.id));
  if (r.kind === 'add') {
    const d = draftGet(addDraftKey());
    if (d) restoreAddDraft(d);
  }
}
function reviewDraftKey(id) {
  return 'bhDraftReview:' + cur.id + ':' + id;
}
// A new rating keeps a draft on this device as it's tapped and typed (a change
// to a posted rating doesn't).
function saveReviewDraft() {
  const t = _rt;
  if (!cur || !t || t.rid) return;
  const ratings = {};
  RCATS.forEach((c) => {
    if (t.vals[c[0]] > 0) ratings[c[0]] = t.vals[c[0]];
  });
  const el = document.getElementById('rtTxt');
  const txt = el ? el.value : '';
  if (!txt.trim() && !Object.keys(ratings).length) {
    draftClear(reviewDraftKey(t.sid));
    clearResume();
    return;
  }
  draftSet(reviewDraftKey(t.sid), { ratings, txt });
  setResume('review', t.sid);
}
/* ── SPOT SHEET: PHOTOS AND MENU ──
   Two tabs, "Photos · n" and "Menu · n". Photos is the strip it always was.
   Menu: the newest menu photo large ("Added <date> · by <name>", and "May be
   out of date" after six months), the others as thumbnails under it, and
   "Add a menu photo", which shows a short tip first. In the photo viewer, the
   person who added a photo (or an admin) can move it between the two. The
   chosen tab stays while the sheet is open (_photoTab), and ?spot=ID&tab=menu
   opens on Menu. */
const _photoTab = {}; // spot id -> 'place' | 'menu'
const _menuSel = {}; // spot id -> which menu photo is large
// How many more photos you can add now (newcomers have a limit).
function photoAddLeft() {
  if (!cur) return 0;
  if (cur.role === 'active' || cur.role === 'admin') return Infinity;
  return Math.max(0, NEWCOMER_PHOTO_LIMIT - myPhotoCount(cur.id));
}
function photoSecHTML(s) {
  const tab = _photoTab[s.id] === 'menu' ? 'menu' : 'place';
  const left = photoAddLeft();
  const addPlace = left
    ? `<button type="button" class="btn-line btn-sm" id="phAddPlace" style="font-size:12px" onclick="uploadPhoto('${s.id}')" title="${
        left === Infinity ? 'Add a photo of this spot' : 'Add a photo (' + left + ' left as a newcomer)'
      }"${tab === 'menu' ? ' hidden' : ''}>${ic('photos')} Add photo</button>`
    : '';
  const tabBtn = (k, label, n) =>
    `<button type="button" role="tab" class="ph-tab" id="phTab-${k}" aria-selected="${tab === k}" aria-controls="phPanel-${k}" tabindex="${
      tab === k ? 0 : -1
    }" onclick="photoTab('${s.id}','${k}')" onkeydown="photoTabKey(event,'${s.id}')">${label} · ${n}</button>`;
  return (
    `<div class="sv-sec-row"><div class="ph-tabs" role="tablist" aria-label="Photos of this spot">` +
    tabBtn('place', 'Photos', (s.photos || []).length) +
    tabBtn('menu', 'Menu', (s.menuPhotos || []).length) +
    `</div>${addPlace}</div>` +
    `<div role="tabpanel" id="phPanel-place" aria-labelledby="phTab-place"${tab === 'place' ? '' : ' hidden'}><div class="photos" id="spotPhotos">${photoStripHTML(s)}</div></div>` +
    `<div role="tabpanel" id="phPanel-menu" aria-labelledby="phTab-menu"${tab === 'menu' ? '' : ' hidden'}>${menuPanelHTML(s)}</div>`
  );
}
function photoTab(sid, k) {
  _photoTab[sid] = k === 'menu' ? 'menu' : 'place';
  const sec = document.querySelector(`[data-spot="${sid}"] #spotPhotoSec`);
  if (!sec) return;
  ['place', 'menu'].forEach((t) => {
    const on = t === _photoTab[sid];
    const b = sec.querySelector('#phTab-' + t);
    const panel = sec.querySelector('#phPanel-' + t);
    if (b) {
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
    }
    if (panel) panel.hidden = !on;
  });
  const add = sec.querySelector('#phAddPlace');
  if (add) add.hidden = _photoTab[sid] === 'menu';
}
// Left and right arrows, Home and End move between the tabs.
function photoTabKey(e, sid) {
  const order = ['place', 'menu'];
  const now = _photoTab[sid] === 'menu' ? 1 : 0;
  const to = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  const k = order[(to + 2) % 2];
  photoTab(sid, k);
  const b = document.querySelector(`[data-spot="${sid}"] #phTab-${k}`);
  if (b) b.focus();
}
function menuPanelHTML(s) {
  const list = menuPhotosOf(s);
  const add =
    photoAddLeft() > 0
      ? `<button type="button" class="btn-line btn-sm menu-add" onclick="uploadMenuPhoto('${s.id}')">${ic('photos')} Add a menu photo</button>`
      : '';
  if (!list.length)
    return `<div class="menu-empty"><b>No menu photos yet</b><p>Next time you're here, snap the menu so others know what's on and what it costs.</p>${add}</div>`;
  const i = Math.min(Math.max(_menuSel[s.id] || 0, 0), list.length - 1);
  const p = list[i];
  const when = (q) => (q.created_at ? fmtVisitDate(Date.parse(q.created_at)) : '');
  const mine = cur && (p.uploaded_by === cur.id || cur.role === 'admin');
  const big =
    `<div class="menu-big"><button type="button" class="menu-big-btn" onclick="viewPhoto('${s.id}',${i},this,'menu')" aria-label="Open the menu photo${
      when(p) ? ' from ' + esc(when(p)) : ''
    }"><img ${photoSrc(p.url, 800, 600, true, true)} alt=""></button>` +
    (mine
      ? `<button type="button" class="menu-del" onclick="deletePhoto('${p.id}','${jsStr(p.path)}','${s.id}')" title="Delete photo" aria-label="Delete this menu photo">${ic('delete-full')}</button>`
      : '') +
    `</div>`;
  const meta =
    `<div class="menu-meta"><span>Added ${esc(when(p))} · by ${esc(memberName(p.uploaded_by) || 'A member')}</span>` +
    (menuIsOld(p) ? `<span class="menu-old">${ic('warning')} May be out of date</span>` : '') +
    `</div>`;
  const thumbs =
    list.length > 1
      ? `<div class="menu-thumbs">${list
          .map(
            (q, j) =>
              `<button type="button" class="menu-thumb${j === i ? ' on' : ''}" aria-pressed="${j === i}" aria-label="Menu photo from ${esc(when(q))}${
                menuIsOld(q) ? ', may be out of date' : ''
              }" onclick="menuPick('${s.id}',${j})"><img ${photoSrc(q.url, 72, 72)} alt="">${
                menuIsOld(q) ? '<span class="menu-thumb-old" aria-hidden="true">Old</span>' : ''
              }</button>`,
          )
          .join('')}</div>`
      : '';
  return big + meta + thumbs + add;
}
function menuPick(sid, j) {
  _menuSel[sid] = j;
  const s = byId(sid);
  const panel = document.querySelector(`[data-spot="${sid}"] #phPanel-menu`);
  if (!s || !panel) return;
  panel.innerHTML = menuPanelHTML(s);
  const b = panel.querySelectorAll('.menu-thumb')[j];
  if (b) b.focus();
}
// The photo section and the top photos again, after a photo is added, moved
// or deleted. Only these: rebuilding the sheet would wipe a review being written.
function refreshPhotoSec(sid) {
  const s = byId(sid);
  if (!s) return;
  const sec = document.querySelector(`#sidebarBody [data-spot="${sid}"] #spotPhotoSec`);
  if (sec) sec.innerHTML = photoSecHTML(s);
  svRefreshHero(s);
}
// Move a photo between Photos and Menu: the person who added it, or an admin
// (the database checks). A cover photo moved to Menu stops being the cover.
async function movePhoto(sid, photoId, to, canUndo) {
  const s = byId(sid);
  const p = allPhotos(s).find((x) => String(x.id) === String(photoId));
  if (!s || !p) return;
  const { data, error } = await db.rpc('set_photo_kind', { p_photo: photoId, p_kind: to });
  if (error) {
    const m = error.message || '';
    return showToast(esc(/^[A-Z].*\.$/.test(m) ? m : "Couldn't move that photo. Please try again."));
  }
  p.kind = to;
  const cleared = !!(data && data.cover_cleared);
  if (cleared) s.cover_photo_url = null;
  splitSpotPhotos(s, true);
  _photoTab[sid] = to;
  if (to === 'menu') _menuSel[sid] = Math.max(0, menuPhotosOf(s).indexOf(p));
  refreshPhotoSec(sid);
  const back = to === 'menu' ? 'place' : 'menu';
  showToast(
    esc((to === 'menu' ? 'Moved to Menu.' : 'Moved to Photos.') + (cleared ? " It's no longer the cover photo." : '')) +
      (canUndo
        ? ` <button type="button" class="toast-act" onclick="movePhoto('${sid}','${p.id}','${back}',false)">Undo</button>`
        : ''),
    canUndo ? 7000 : 0,
  );
}
function lbMove() {
  const p = _lbPhotos[_lbIdx];
  const sid = window._lbSpotId;
  if (!p || !p.id || !sid) return;
  closeLightbox();
  movePhoto(sid, p.id, isMenuPhoto(p) ? 'place' : 'menu', true);
}

function photoStripHTML(s) {
  const admin = cur && cur.role === 'admin';
  return s.photos && s.photos.length ? s.photos.map((p, i) => `<div style="position:relative"><img ${photoSrc(p.url, 120, 90)} onclick="viewPhoto('${s.id}',${i},this)" style="width:100%;height:90px;object-fit:cover;border-radius:6px;cursor:pointer">${cur && (p.uploaded_by === cur.id || cur.role === 'admin') ? `<button onclick="deletePhoto('${p.id}','${jsStr(p.path)}','${s.id}')" title="Delete photo" aria-label="Delete photo" style="position:absolute;top:3px;right:3px;background:rgba(0,0,0,.6);color:#fff;border:none;border-radius:50%;width:20px;height:20px;font-size:11px;padding:0;cursor:pointer;line-height:20px;text-align:center">${ic('delete-full')}</button>` : ''}${admin ? `<button onclick="adminSetCover('${s.id}','${jsStr(p.url)}')" style="position:absolute;bottom:3px;left:3px;background:${s.cover_photo_url === p.url ? 'var(--gold)' : 'rgba(0,0,0,.55)'};color:${s.cover_photo_url === p.url ? '#000' : '#fff'};border:none;border-radius:8px;font-size:10px;font-weight:700;padding:2px 5px;cursor:pointer;line-height:1.4">${s.cover_photo_url === p.url ? ic('cover-full') + ' Cover' : ic('cover') + ' Cover'}</button>` : ''}<button onclick="event.stopPropagation();likePhoto('${p.id}','${s.id}')" title="Like photo" style="position:absolute;bottom:3px;right:3px;background:rgba(0,0,0,.55);color:#fff;border:none;border-radius:12px;font-size:11px;font-weight:700;padding:2px 7px;cursor:pointer;line-height:1.4">${cur && p.likes && p.likes.includes(cur.id) ? ic('like-full') : ic('like')}${p.likes && p.likes.length ? ' ' + p.likes.length : ''}</button>  </div>`).join('') : '<div style="grid-column:1/4;color:var(--muted);font-size:13px;padding:6px 0">No photos yet. Be the first to add one!</div>';
}
async function showDetail(id) {
  clearEditPin();
  const _sd_sb = document.getElementById('sidebar');
  const body = document.getElementById('sidebarBody');
  // Expanding the peek of this same spot: keep its element so the sheet grows smoothly.
  const _sd_fromPeek =
    _sd_sb.classList.contains('peek') &&
    !!body.querySelector(`.sv[data-spot="${id}"]`);
  navPush('detail:' + id);
  const _sd_resume = draftGet('bhResume');
  if (_sd_resume && _sd_resume.kind === 'review' && _sd_resume.id !== id)
    clearResume();
  const s = byId(id);
  if (!s) return;
  window._peekSpotId = null;
  _sd_sb.classList.remove('peek');
  _sd_sb.classList.add('spot');
  if (cur && !localStorage.getItem('bhViewedSpot')) {
    localStorage.setItem('bhViewedSpot', '1');
    checkBadges();
  }
  if (isPhoneLayout()) {
    if (!svShown(_sd_sb)) svSlideOnly(_sd_sb);
    _sd_sb.classList.add('open');
    setSheetDim('full');
    const _sd_isl = document.getElementById('floatingIsland');
    if (_sd_isl) _sd_isl.style.display = 'none';
    if (!_sd_fromPeek) {
      map.setView([s.lat, s.lng], 16);
      setTimeout(() => {
        const _pt = map.latLngToContainerPoint([s.lat, s.lng]);
        const _ty = window.innerHeight * 0.14;
        if (_pt.y > _ty + 20)
          map.panBy([0, _pt.y - _ty], { animate: true, duration: 0.3 });
      }, 350);
    }
  } else {
    openSidebar();
    map.setView([s.lat, s.lng], 16);
  }
  highlightMarker(id);
  // Votes and new reviews re-render this view, so keep the scroll and photo
  // position then; a fresh open starts at the top.
  const _sd_old = body.querySelector(`.sv[data-spot="${id}"]`);
  const _sd_reopen = !!_sd_old && !_sd_fromPeek;
  if (!_sd_fromPeek) {
    const _oldSc = _sd_old && _sd_old.querySelector('.sv-scroll');
    const _oldGal = _sd_old && _sd_old.querySelector('.sv-gallery');
    const keepTop = _oldSc ? _oldSc.scrollTop : 0;
    const keepLeft = _oldGal ? _oldGal.scrollLeft : 0;
    body.innerHTML = spotViewHTML(s);
    const sc = svScroller();
    if (sc) sc.scrollTop = _sd_reopen ? keepTop : 0;
    const gal = body.querySelector('.sv-gallery');
    if (gal && _sd_reopen && keepLeft) {
      gal.scrollLeft = keepLeft;
      svGalScroll(gal);
    }
  } else {
    const sc = svScroller();
    if (sc) sc.scrollTop = 0;
  }
  _sd_sb.scrollTop = 0;
  // Async: fetch replies, then re-render review list
  if (s.reviews.length) {
    const rids = s.reviews.map((r) => r.id);
    const { data: rd } = await db
      .from('review_replies')
      .select('*')
      .in('review_id', rids);
    (rd || []).forEach((rep) => {
      if (!repliesCache[rep.review_id]) repliesCache[rep.review_id] = [];
      if (!repliesCache[rep.review_id].find((x) => x.id === rep.id))
        repliesCache[rep.review_id].push(rep);
    });
    const rUids = [
      ...new Set(
        (rd || [])
          .map((r) => r.user_id)
          .filter((id) => id && !profilesCache[id]),
      ),
    ];
    if (rUids.length) {
      const { data: rps } = await db
        .from('profiles')
        .select('*')
        .in('id', rUids);
      (rps || []).forEach((p) => {
        profilesCache[p.id] = p;
      });
    }
    const rl = document.getElementById('reviewList');
    if (rl) {
      const sb = document.querySelector('#sortBtns .sort-btn.on');
      rl.innerHTML = sortedReviews(s, sb ? sb.dataset.sort : 'newest')
        .map((r) => reviewHTML(s, r))
        .join('');
    }
  }
}

/* ============================================================
   VERIFY — spot verification
   ============================================================ */
function canVerifySpots() {
  return !!cur && (cur.role === 'active' || cur.role === 'admin');
}
// Nobody verifies their own spot by hand (the database refuses it for Active
// members). Active members' new spots are still verified when they add them, but
// Legit and Trusted Local only count spots someone else verified.
function canVerifySpot(s) {
  return canVerifySpots() && !!s && s.createdBy !== cur.id;
}
/* ── HOURS: add them (creator, admin) or suggest them (anyone else) ── */
function canSetHours(s) {
  return !!cur && !!s && (s.createdBy === cur.id || cur.role === 'admin');
}
function suggestHours(id) {
  if (offlineBlock()) return;
  const s = byId(id);
  if (!s) return;
  if (!cur) return authModal(false);
  const direct = canSetHours(s);
  modal(
    '<h2 style="margin:0 0 4px">' +
      (direct ? 'Add hours' : 'Suggest hours') +
      '</h2>' +
      '<p style="font-size:13px;color:var(--muted);margin:0 0 12px">' +
      esc(spotTitle(s)) +
      (direct
        ? ''
        : '. An admin checks suggestions before they go on the map.') +
      '</p>' +
      '<form class="hours-form" novalidate onsubmit="saveHours(\'' +
      id +
      '\');return false">' +
      '<div class="row2">' +
      '<div><label for="h_open">Opens (24h)</label><input id="h_open" type="number" inputmode="numeric" min="0" max="23" placeholder="e.g. 16"></div>' +
      '<div><label for="h_close">Closes (24h)</label><input id="h_close" type="number" inputmode="numeric" min="0" max="30" placeholder="e.g. 23"></div>' +
      '</div>' +
      '<div class="pw-hint" style="margin-bottom:10px">Use 24 or more for after midnight, e.g. 25 for 1am.</div>' +
      '<label for="h_note">Different on some days? (optional)</label>' +
      '<input id="h_note" maxlength="120" placeholder="e.g. Closed Mondays">' +
      '<div id="authErr" class="auth-err" role="alert"></div>' +
      '<button type="submit" class="btn-gold" style="width:100%;margin-top:10px">' +
      (direct ? 'Save hours' : 'Send suggestion') +
      '</button>' +
      '<button type="button" class="btn-line" style="width:100%;margin-top:8px" onclick="closeModal()">Cancel</button>' +
      '</form>',
  );
  setTimeout(() => (document.getElementById('h_open') || {}).focus?.(), 50);
}
async function saveHours(id) {
  const s = byId(id);
  if (!s || !cur) return;
  const o = val('h_open'),
    c = val('h_close');
  const note = val('h_note');
  const open = +o,
    close = +c;
  if (
    o === '' ||
    c === '' ||
    !Number.isInteger(open) ||
    !Number.isInteger(close) ||
    open < 0 ||
    open > 23 ||
    close < 0 ||
    close > 30 ||
    open === close
  )
    return showAuthError(
      'Add an opening hour (0 to 23) and a closing hour (0 to 30) that differ.',
    );
  if (note.length > 120) return showAuthError('Keep the note to 120 characters.');
  if (canSetHours(s)) {
    const { error } = await db
      .from('spots')
      .update({ open_h: open, close_h: close, hours_note: note || null })
      .eq('id', id);
    if (error) return showAuthError("Couldn't save the hours. Please try again.");
    Object.assign(s, { openH: open, closeH: close, hoursNote: note });
    closeModal();
    // From Help fill the map or the Bia crawl: it says "Done, thank you" there instead.
    if (!fillDid(id, 'hours', 'done') && !crawlHoursDid(id, 'done')) showDetail(id);
    drawMarkers();
    showToast(ic('hours-full') + ' Hours saved');
    return;
  }
  const { data, error } = await db.rpc('suggest_hours', {
    p_spot_id: id,
    p_open: open,
    p_close: close,
    p_note: note || null,
  });
  const msg = {
    ok: null,
    already: "You've already suggested hours for this spot. An admin will look at it soon.",
    'too many': "You've sent a lot of suggestions today. Please try again tomorrow.",
    closed: "This spot isn't open any more.",
    'own spot': 'This is your spot, so you can add the hours yourself.',
    'bad hours': 'Add an opening hour (0 to 23) and a closing hour (0 to 30) that differ.',
    'note too long': 'Keep the note to 120 characters.',
  };
  if (error || !(data in msg))
    return showAuthError("Couldn't send that. Please try again.");
  if (msg[data]) return showAuthError(msg[data]);
  closeModal();
  fillDid(id, 'hours', 'sent'); // from Help fill the map: "Sent, thank you"
  // The Bia crawl says "Sent, thank you" itself, so no toast over its buttons.
  if (!crawlHoursDid(id, 'sent')) showToast(ic('hours-full') + ' Thanks! An admin will check your suggestion.');
}
/* ── NICKNAMES: suggest, +1, withdraw ─────────────────────────────────
   The spot's creator and admins set the nickname in the edit form. Anyone else
   suggests one or +1s someone else's; an admin applies it in Admin → Reports.
   Suggestions show without who sent them. */
// The nón lá (conical hat) icon from the design kit, for nicknames.
function nonlaIcon() {
  return ic('nonla', 'ic-nonla');
}
function nicknameRowHTML(s) {
  if (s.status === 'perm_closed' || canSetHours(s)) return '';
  return (
    '<div class="nick-row">' +
    nonlaIcon() +
    '<span>Know what people call it?</span> <button type="button" class="btn-line btn-sm" onclick="' +
    (cur ? "suggestNickname('" + s.id + "')" : 'authModal(false)') +
    '">Suggest a nickname</button></div>'
  );
}
function suggestNickname(id) {
  if (offlineBlock()) return;
  const s = byId(id);
  if (!s) return;
  if (!cur) return authModal(false);
  modal(
    '<h2 class="nick-title">' +
      nonlaIcon() +
      'Nicknames</h2>' +
      '<p class="nick-lead">' +
      (s.nickname
        ? 'Regulars call <b>' +
          esc(s.name) +
          '</b> “' +
          esc(s.nickname) +
          '”. Know a better one?'
        : 'What do regulars call <b>' + esc(s.name) + '</b>?') +
      ' An admin checks suggestions before they go on the map.</p>' +
      '<div id="nickList" class="nick-list" aria-live="polite"><div class="txt-muted">Loading suggestions…</div></div>' +
      '<form id="nickForm" class="nick-form" novalidate onsubmit="sendNickname(\'' +
      id +
      '\');return false">' +
      '<label for="n_nick">Suggest a nickname</label>' +
      '<input id="n_nick" maxlength="30" autocomplete="off" placeholder="e.g. Flower Valley Hơi" oninput="checkNickInput(\'' +
      id +
      '\')">' +
      '<div id="n_nick_err" class="field-err" hidden></div>' +
      '<div id="authErr" class="auth-err" role="alert"></div>' +
      '<button type="submit" class="btn-gold" style="width:100%;margin-top:10px">Send suggestion</button>' +
      '</form>' +
      '<div id="nickMineNote" class="field-note" hidden>You have a suggestion here already. Withdraw it to suggest a different one.</div>' +
      '<button type="button" class="btn-line" style="width:100%;margin-top:8px" onclick="closeModal()">Close</button>',
  );
  loadNickSuggestions(id);
}
async function loadNickSuggestions(id) {
  const { data, error } = await db.rpc('get_nickname_suggestions', {
    p_spot_id: id,
  });
  const box = document.getElementById('nickList');
  if (!box) return; // the sheet was closed
  if (error) {
    box.innerHTML =
      '<div class="txt-muted">Couldn\'t load suggestions. Please try again.</div>';
    return;
  }
  const list = data || [];
  const mine = list.some((x) => x.is_mine);
  const form = document.getElementById('nickForm');
  const note = document.getElementById('nickMineNote');
  if (form) form.hidden = mine;
  if (note) note.hidden = !mine;
  if (!list.length) {
    box.innerHTML = '<div class="txt-muted nick-empty">No suggestions yet.</div>';
    return;
  }
  box.innerHTML = list
    .map((x) => {
      const n = x.votes || 0;
      const btn = x.is_mine
        ? '<button type="button" class="btn-line btn-sm" onclick="withdrawNickname(' +
          x.id +
          ",'" +
          id +
          '\')">Withdraw</button>'
        : x.voted_by_me
          ? '<button type="button" class="btn-gold btn-sm" aria-pressed="true" onclick="voteNickname(' +
            x.id +
            ",'" +
            id +
            '\',false)">+1 given</button>'
          : '<button type="button" class="btn-line btn-sm" aria-pressed="false" onclick="voteNickname(' +
            x.id +
            ",'" +
            id +
            '\',true)">+1</button>';
      return (
        '<div class="nick-sug"><div class="nick-sug-text"><b>' +
        esc(x.nickname) +
        '</b><span class="nick-votes">' +
        n +
        (n === 1 ? ' vote' : ' votes') +
        (x.is_mine ? ' · your suggestion' : '') +
        '</span></div>' +
        btn +
        '</div>'
      );
    })
    .join('');
}
function checkNickInput(id) {
  const s = byId(id);
  const el = document.getElementById('n_nick');
  const err = document.getElementById('n_nick_err');
  if (!s || !el || !err) return '';
  let issue = el.value.trim()
    ? nameRuleIssue(el.value, 'nickname', id, s.name)
    : '';
  if (!issue && s.nickname && nameKey(el.value) === nameKey(s.nickname))
    issue = NAME_RULE_MESSAGES.current;
  err.textContent = issue;
  err.hidden = !issue;
  el.classList.toggle('field-bad', !!issue);
  return issue;
}
async function sendNickname(id) {
  if (!cur) return authModal(false);
  const nick = nameTidy(val('n_nick'));
  showAuthError('');
  if (!nick) return showAuthError('Type a nickname first.');
  if (checkNickInput(id)) return;
  const { data, error } = await db.rpc('suggest_nickname', {
    p_spot_id: id,
    p_nickname: nick,
  });
  const msg = {
    ok: null,
    voted: null,
    already: 'You have a suggestion here already. Withdraw it to suggest a different one.',
    'already voted': "You've already given that one a +1.",
    'too many': "You've sent a lot of suggestions today. Please try again tomorrow.",
    closed: "This spot isn't open any more.",
    'own spot': 'This is your spot, so you can set the nickname yourself in Edit.',
    'not signed in': 'Please sign in first.',
    'no such spot': "This spot isn't on the map any more.",
    ...NAME_RULE_MESSAGES,
  };
  if (error || !(data in msg))
    return showAuthError("Couldn't send that. Please try again.");
  if (msg[data]) return showAuthError(msg[data]);
  if (data === 'voted') {
    const el = document.getElementById('n_nick');
    if (el) el.value = '';
    showToast('Someone suggested that already, so it got your +1.');
    loadNickSuggestions(id);
    return;
  }
  closeModal();
  showToast('Thanks! An admin will check your suggestion.');
}
async function voteNickname(sid, spotId, on) {
  if (!cur) return authModal(false);
  const { data, error } = await db.rpc(on ? 'vote_nickname' : 'unvote_nickname', {
    p_id: sid,
  });
  if (error || data !== 'ok')
    showToast(
      data === 'not pending'
        ? 'That suggestion has already been decided.'
        : "Couldn't save that. Please try again.",
    );
  loadNickSuggestions(spotId);
}
async function withdrawNickname(sid, spotId) {
  const { data, error } = await db.rpc('withdraw_nickname_suggestion', {
    p_id: sid,
  });
  if (error || data !== 'ok')
    showToast(
      data === 'not pending'
        ? 'That suggestion has already been decided.'
        : "Couldn't withdraw it. Please try again.",
    );
  else showToast('Suggestion withdrawn.');
  loadNickSuggestions(spotId);
}
async function verifySpot(id) {
  if (offlineBlock()) return;
  const s = byId(id);
  if (!canVerifySpot(s)) return;
  const verifiedAt = new Date().toISOString().slice(0, 10);
  const { error } = await db
    .from('spots')
    .update({ verified: true, verified_by: cur.id, verified_at: verifiedAt })
    .eq('id', id);
  if (error) return alert('Error verifying: ' + error.message);
  s.verified = true;
  s.verifiedBy = cur.id;
  s.verifiedAt = verifiedAt;
  showDetail(id);
  renderList();
}

/* ============================================================
   REVIEWS — review rendering, submission, voting
   ============================================================ */
function reviewHTML(s, r) {
  const admin = cur && cur.role === 'admin';
  const helped = r.helpful ? r.helpful.length : 0;
  const didI = cur && r.helpful && r.helpful.includes(cur.id);
  const isAnon = !isPerson(r.userId);
  const whoLink = isAnon
    ? `<span class="who-link" style="color:var(--muted)">${avatarHTML(null, 'av-rv')}${isFormer(r.userId) ? FORMER_MEMBER : 'Anonymous'}</span>`
    : `<a class="who-link" style="color:inherit;cursor:pointer" onclick="showProfile('${r.userId}')">${avatarHTML(r.userId, 'av-rv')}${crownFor(r.userId)}${esc(r.who)}</a>${inlineBadges(r.userId)}`;
  const avg = revAvg(r);
  const avgBadge = avg
    ? `<span class="rate-pill">${scoreGlass(avg)}</span>`
    : '';
  const _reps = (repliesCache[r.id] || []).filter((rep) => !isBlocked(rep.user_id));
  const repliesHtml = _reps.length
    ? `<div class="reply-list">${_reps
        .map((rep) => {
          const rn = rep.user_id
            ? esc((profilesCache[rep.user_id] || {}).name || 'User')
            : FORMER_MEMBER;
          const own = cur && cur.id === rep.user_id;
          return `<div class="reply-item"><span class="reply-who">${avatarHTML(rep.user_id || null, 'av-rp')}${rn}:</span> ${esc(rep.body)}${own ? ` <button class="vote" style="color:var(--red)" onclick="deleteReply('${rep.id}','${r.id}','${s.id}')">delete</button>` : ''}${!own && cur ? ` <button class="vote vote-more" aria-label="More options for this reply" onclick="contentMenu('reply','${rep.id}','${jsStr(rep.user_id || '')}')">${ic('more')}</button>` : ''}</div>`;
        })
        .join('')}</div>`
    : '';
  const canReply = cur && (cur.role === 'active' || cur.role === 'admin');
  const replyBtn = canReply
    ? ` · <button class="vote" onclick="toggleReplyForm('${r.id}')">${ic('reply-full')} Reply</button>`
    : '';
  const replyFormHtml = canReply
    ? `<div id="rf_${r.id}" style="display:none;margin-top:6px"><textarea class="reply-textarea" id="rt_${r.id}" placeholder="Write a reply…"></textarea><div style="display:flex;gap:6px;margin-top:4px"><button class="btn-gold btn-sm" style="font-size:12px" onclick="submitReply('${r.id}','${s.id}')">Post</button><button class="btn-line btn-sm" style="font-size:12px" onclick="toggleReplyForm('${r.id}')">Cancel</button></div></div>`
    : '';
  const reportBtn = cur && r.userId !== cur.id
    ? ` · <button class="vote vote-more" aria-label="More options for this review" onclick="contentMenu('review','${r.id}','${jsStr(r.userId)}','${jsStr(r.who)}')">${ic('more')}</button>`
    : '';
  return `<div class="review" id="rv-${r.id}">
    <div class="who"><span>${whoLink}${avgBadge}${countedReviews(s).includes(r) ? '' : ' <small style="color:var(--muted);font-weight:400">Earlier review, not counted</small>'}</span>
      <span>${cur && r.userId === cur.id ? `<button class="vote" onclick="openRate('${s.id}','${r.id}')">edit</button> · ` : ''}${admin || (cur && r.userId === cur.id) ? `<button class="vote" style="color:var(--red)" onclick="delReview('${s.id}','${r.id}')">delete</button>` : ''}</span></div>
    <div class="rgrid">${RCATS.filter((c) => r.ratings[c[0]] > 0)
      .map(
        (c) =>
          `<span><b style="font-size:13px">${r.ratings[c[0]]}${ic(c[0] === 'food' ? 'bowl' : 'glass-full')}</b> <span style="color:var(--muted)">${c[1]}</span></span>`,
      )
      .join('')}</div>
    ${r.txt ? (r.txt.length > 200 ? `<div class="txt">${esc(r.txt.slice(0, 200))}<span id="txe_${r.id}">… </span><span id="txm_${r.id}" style="display:none">${esc(r.txt.slice(200))} </span><button class="vote" id="txb_${r.id}" onclick="toggleMore('${r.id}')">Read more</button></div>` : `<div class="txt">${esc(r.txt)}</div>`) : ''}
    <div class="when">${whenHTML(r.when)} · <button class="vote" onclick="voteHelpful('${s.id}','${r.id}')">${didI ? ic('helpful-full') + ' Helpful' : ic('helpful') + ' Helpful'}${helped ? ' (' + helped + ')' : ''}</button>${replyBtn}${reportBtn}</div>
    ${repliesHtml}${replyFormHtml}
  </div>`;
}

function toggleReplyForm(rid) {
  const el = document.getElementById('rf_' + rid);
  if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
}
async function submitReply(rid, sid) {
  if (!cur) return;
  const el = document.getElementById('rt_' + rid);
  const body = ((el && el.value) || '').trim();
  if (!body) return showToast('Write something first.');
  el.disabled = true;
  const { data, error } = await db
    .from('review_replies')
    .insert({ review_id: rid, user_id: cur.id, body })
    .select()
    .single();
  if (error) {
    el.disabled = false;
    return showToast(
      blockedError(error) ? 'You can’t reply to this review.' : 'Error: ' + error.message,
    );
  }
  if (!repliesCache[rid]) repliesCache[rid] = [];
  repliesCache[rid].push(data);
  showDetail(sid);
}
async function deleteReply(replyId, rid, sid) {
  if (!confirm('Delete this reply?')) return;
  const { error } = await db.from('review_replies').delete().eq('id', replyId);
  if (error) return showToast('Error: ' + error.message);
  if (repliesCache[rid])
    repliesCache[rid] = repliesCache[rid].filter((r) => r.id !== replyId);
  showDetail(sid);
}
/* ── THE RATING SCREEN ──
   "How was it?": Beer and Food large, then Atmosphere, Cleanliness and Service,
   then a few words and a photo. One rating of any kind is enough to post, for a
   new rating and for a change. Tapping the same glass again clears that row.
   It's its own layer over the app, not the pop-up, so the photo upload or a
   message can open over it without losing what was tapped. Back closes it.
   Opening it saves nothing: a rating is only made by Post rating. */
let _rt = null; // { sid, rid, vals: { beer: 4, ... }, opener }
const RATE_ICON = { beer: 'glass-full', food: 'bowl' };
// back: called once the rating is posted, instead of opening the spot (a rating
// started from the Bia crawl or Help fill the map goes back there).
function openRate(sid, rid, back) {
  if (offlineBlock()) return;
  const s = byId(sid);
  if (!s) return;
  if (!cur) return joinPrompt('rate', sid);
  const r = rid ? s.reviews.find((x) => x.id === rid) : myLatestReview(s);
  if (rid && !r) return;
  if (r && r.userId !== cur.id && cur.role !== 'admin') return;
  if (!r && !canRateSpot(s)) return;
  if (_rt) closeRateUI(true);
  const vals = {};
  let txt = '';
  const from = r ? r.ratings : (draftGet(reviewDraftKey(sid)) || {}).ratings;
  RCATS.forEach((c) => {
    const v = Math.round(+((from || {})[c[0]] || 0));
    if (v >= 1 && v <= 5) vals[c[0]] = v;
  });
  if (r) txt = r.txt || '';
  else {
    const d = draftGet(reviewDraftKey(sid));
    if (d && typeof d.txt === 'string') txt = d.txt;
  }
  _rt = { sid, rid: r ? r.id : null, vals, opener: document.activeElement, back: typeof back === 'function' ? back : null };
  navPush('rate:' + sid);
  // A draft brought back: a reload from here reopens it (the draft reminder).
  if (!r && (Object.keys(vals).length || txt.trim())) setResume('review', sid);
  momentsStepAside();
  const big = (c) =>
    `<div class="rt-box" role="group" aria-labelledby="rtl_${c[0]}">
      <div class="rt-box-head"><span class="rt-lbl" id="rtl_${c[0]}">${c[1]}</span><span class="rt-state" id="rts_${c[0]}"></span></div>
      <div class="rt-icons">${rateBtnsHTML(c)}</div>
    </div>`;
  const small = (c) =>
    `<div class="rt-row" role="group" aria-labelledby="rtl_${c[0]}">
      <span class="rt-lbl" id="rtl_${c[0]}">${c[1]}</span>
      <div class="rt-icons">${rateBtnsHTML(c)}</div>
    </div>`;
  const el = document.createElement('div');
  el.id = 'rateScreen';
  el.className = 'rt';
  el.innerHTML = `<div class="rt-panel" role="dialog" aria-modal="true" aria-labelledby="rtTitle">
    <div class="rt-head">
      <div class="rt-titles"><h2 id="rtTitle">How was it?</h2><div class="rt-spot">${esc(spotTitle(s))}</div></div>
      <button type="button" class="rt-x" onclick="closeRate()" aria-label="Close">${ic('close')}</button>
    </div>
    <div class="rt-body">
      ${big(RCATS[0])}${big(RCATS[1])}
      <p class="rt-else">Anything else? Skip what you like.</p>
      ${RCATS.slice(2).map(small).join('')}
      <div class="rt-extras">
        <button type="button" class="rt-extra" id="rtWordsBtn" onclick="rateWords()">${ic('edit')} Add a few words</button>
        <button type="button" class="rt-extra" onclick="ratePhoto()">${ic('photos')} Add a photo</button>
      </div>
      <div class="rt-words" id="rtWords" hidden>
        <label class="rt-words-lbl" for="rtTxt">A few words</label>
        <textarea id="rtTxt" class="rv-text" placeholder="What's the crowd like? Best snacks? What makes it special…" oninput="rateTxt()"></textarea>
        <div class="char-count" id="rtCount" aria-live="polite" hidden></div>
      </div>
    </div>
    <div class="rt-foot">
      <div class="rt-err" id="rtErr" role="alert" hidden></div>
      <button type="button" class="btn-gold rt-post" id="rtPost" onclick="ratePost()"></button>
    </div>
  </div>`;
  el.addEventListener('keydown', rateKey);
  document.body.appendChild(el);
  const ta = document.getElementById('rtTxt');
  ta.value = txt;
  if (txt) rateWords(true);
  RCATS.forEach((c) => ratePaint(c[0]));
  rateTxt(true);
  rateFit();
  if (window.visualViewport) {
    visualViewport.addEventListener('resize', rateFit);
    visualViewport.addEventListener('scroll', rateFit);
  }
  requestAnimationFrame(() => el.classList.add('show'));
  const head = document.getElementById('rtTitle');
  head.tabIndex = -1;
  head.focus({ preventScroll: true });
}
function rateBtnsHTML(c) {
  return [1, 2, 3, 4, 5]
    .map(
      (i) =>
        `<button type="button" class="rt-g" data-v="${i}" aria-label="${i} out of 5" aria-pressed="false" onclick="rateTap('${c[0]}',${i})">${ic(RATE_ICON[c[0]] || 'glass-full')}</button>`,
    )
    .join('');
}
// The screen follows the visible part of the page, so the post button stays
// in view above a phone's keyboard.
function rateFit() {
  const el = document.getElementById('rateScreen');
  const vv = window.visualViewport;
  if (!el || !vv) return;
  el.style.height = vv.height + 'px';
  el.style.top = vv.offsetTop + 'px';
}
function rateTap(k, v) {
  const t = _rt;
  if (!t) return;
  if (t.vals[k] === v) delete t.vals[k];
  else t.vals[k] = v;
  ratePaint(k);
  if (k === 'beer') ratePaint('food');
  if (k === 'food') ratePaint('beer');
  rateTxt(true);
  saveReviewDraft();
}
function ratePaint(k) {
  const t = _rt;
  const box = document.querySelector('#rateScreen [aria-labelledby="rtl_' + k + '"]');
  if (!t || !box) return;
  const v = t.vals[k] || 0;
  box.classList.toggle('rated', v > 0);
  box.querySelectorAll('.rt-g').forEach((b, i) => {
    b.classList.toggle('on', i < v);
    b.setAttribute('aria-pressed', i + 1 === v ? 'true' : 'false');
  });
  const st = document.getElementById('rts_' + k);
  if (!st) return;
  const other = k === 'beer' ? 'food' : 'beer';
  st.textContent = v
    ? v + ' / 5'
    : t.vals[other]
      ? k === 'food'
        ? 'Did you eat too?'
        : 'Had a beer too?'
      : 'Tap to rate';
}
function rateWords(quiet) {
  const w = document.getElementById('rtWords');
  const b = document.getElementById('rtWordsBtn');
  if (!w) return;
  w.hidden = false;
  if (b) b.hidden = true;
  if (!quiet) document.getElementById('rtTxt').focus();
}
// The words, the newcomers' counter (only near or past the limit) and the post
// button, which says what's missing until it can post.
function rateTxt(quiet) {
  const t = _rt;
  const ta = document.getElementById('rtTxt');
  const btn = document.getElementById('rtPost');
  if (!t || !ta || !btn) return;
  const len = ta.value.trim().length;
  const limited = cur && cur.role === 'newcomer';
  const over = limited && len > NEWCOMER_CHAR_LIMIT;
  const cnt = document.getElementById('rtCount');
  if (cnt) {
    cnt.hidden = !(limited && len >= NEWCOMER_CHAR_LIMIT - 50);
    cnt.textContent = len + ' / ' + NEWCOMER_CHAR_LIMIT;
    cnt.className = 'char-count' + (over ? ' over' : '');
  }
  const rated = RCATS.some((c) => t.vals[c[0]] > 0);
  btn.disabled = !rated || over;
  btn.textContent = !rated
    ? 'Rate the beer, the food or both'
    : over
      ? 'Too long to post'
      : t.rid
        ? 'Save changes'
        : 'Post rating';
  const err = document.getElementById('rtErr');
  if (err) err.hidden = true;
  if (!quiet) saveReviewDraft();
}
// A photo of the spot, with the upload the spot page uses. The screen stays
// open with everything tapped so far.
function ratePhoto() {
  const t = _rt;
  if (!t || !cur) return;
  if (photoAddLeft() <= 0)
    return showToast(
      `You've used all ${NEWCOMER_PHOTO_LIMIT} photo uploads available as a newcomer. Write ${QUEST_A_REVIEWS} reviews to become an Active member and upload unlimited photos!`,
      6000,
    );
  window._pendingUploadSpotId = t.sid;
  window._pendingUploadKind = 'place';
  proceedUpload();
}
// Escape closes; Tab stays inside the screen.
function rateKey(e) {
  if (document.getElementById('modal')) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    return closeRate();
  }
  if (e.key !== 'Tab') return;
  const f = [...e.currentTarget.querySelectorAll('button:not([disabled]):not([hidden]), textarea')].filter(
    (x) => x.offsetParent !== null,
  );
  if (!f.length) return;
  const first = f[0],
    last = f[f.length - 1];
  if (e.shiftKey && (document.activeElement === first || !e.currentTarget.contains(document.activeElement))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}
// Closed with its own X: also drops its Back entry. Back itself uses closeRateUI().
function closeRate() {
  const sig = _rt ? 'rate:' + _rt.sid : '';
  closeRateUI();
  if (sig && _navSig === sig) navTrim(1);
}
function closeRateUI(swap) {
  const el = document.getElementById('rateScreen');
  const t = _rt;
  _rt = null;
  if (window.visualViewport) {
    visualViewport.removeEventListener('resize', rateFit);
    visualViewport.removeEventListener('scroll', rateFit);
  }
  if (el) el.remove();
  if (swap) return;
  clearResume(); // the draft stays for next time
  if (t && t.opener && t.opener.isConnected && t.opener.focus) {
    try {
      t.opener.focus({ preventScroll: true });
    } catch (e) {}
  }
}
// The database said no: say why, and keep everything tapped so it can be tried again.
function rateError(msg) {
  rateTxt(true);
  const btn = document.getElementById('rtPost');
  if (btn) btn.removeAttribute('aria-busy');
  const err = document.getElementById('rtErr');
  if (err) {
    err.textContent = msg;
    err.hidden = false;
  } else showToast(esc(msg), 5000);
}
async function ratePost() {
  const t = _rt;
  const s = t && byId(t.sid);
  if (!t || !s || !cur) return;
  const ratings = {};
  RCATS.forEach((c) => (ratings[c[0]] = t.vals[c[0]] || 0));
  if (!RCATS.some((c) => ratings[c[0]] > 0)) return;
  const ta = document.getElementById('rtTxt');
  const txt = ta ? ta.value.trim() : '';
  if (cur.role === 'newcomer' && txt.length > NEWCOMER_CHAR_LIMIT) return;
  const btn = document.getElementById('rtPost');
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  btn.textContent = t.rid ? 'Saving…' : 'Posting…';
  const id = t.sid;
  if (t.rid) {
    const r = s.reviews.find((x) => x.id === t.rid);
    if (!r) return rateError("Couldn't find that rating. Please close this and try again.");
    const { error } = await db.from('reviews').update({ ratings, txt }).eq('id', t.rid);
    if (error) {
      if (_rt === t) rateError("Couldn't save your changes: " + error.message);
      else showToast(esc("Couldn't save your changes: " + error.message), 5000);
      return;
    }
    r.ratings = ratings;
    r.txt = txt;
    if (_rt === t) closeRate();
    if (t.back) t.back('updated');
    else showDetail(id);
    showToast(ic('success-full') + ' Rating updated.');
    return;
  }
  const reviewData = {
    id: 'r' + Date.now(),
    spot_id: id,
    user_id: cur.id,
    who: cur.name,
    ratings,
    txt,
    review_date: new Date().toISOString().slice(0, 10),
    helpful: [],
  };
  // The places you'd been to before, for the New place stamp.
  await ensureMyVisits();
  const beenBefore = myBeenSet();
  const { error } = await db.from('reviews').insert([reviewData]);
  if (error && (error.message || '').includes('review_exists')) {
    // Rated on another device: load that rating so the page offers it to change.
    const { data: rows } = await db
      .from('reviews')
      .select('*')
      .eq('spot_id', id)
      .eq('user_id', cur.id);
    (rows || []).forEach((row) => {
      if (!s.reviews.some((x) => x.id === row.id)) s.reviews.unshift(dbToReview(row));
    });
    if (_rt === t) closeRate();
    showToast("You've already rated this spot. You can change your rating instead.", 5000);
    if (t.back) t.back('had');
    else showDetail(id);
    return;
  }
  if (error) {
    if (_rt === t) rateError("Couldn't post your rating: " + error.message);
    else showToast(esc("Couldn't post your rating: " + error.message), 5000);
    return;
  }
  s.reviews.unshift({
    id: reviewData.id,
    userId: cur.id,
    who: reviewData.who,
    ratings,
    txt,
    when: reviewData.review_date,
    createdAt: new Date().toISOString(),
    helpful: [],
  });
  draftClear(reviewDraftKey(id));
  if (_rt === t) closeRate();
  clearResume();
  if (t.back) t.back('rated');
  else showDetail(id);
  districtStampIfNew(s, beenBefore, 'review');
  await checkAndUpgrade();
  await checkBadges();
  // New badges show beside your name in Reviews: redraw, but only if this
  // spot is still open in full and nothing else has been opened since.
  const sb = document.getElementById('sidebar');
  if (!_rt && !sb.classList.contains('peek') && document.querySelector(`#sidebarBody .sv[data-spot="${id}"]`))
    showDetail(id);
}
// Reward moments (badge cards, New place stamps, the install offer) wait while
// the rating screen, the check-in sheet or the hours form is open, so they
// never cover something being filled in. anyModal: also wait for any pop-up.
function momentsBlocked(anyModal) {
  return (
    _ciPending ||
    !!document.getElementById('rateScreen') ||
    !!document.getElementById('ciSheet') ||
    !!document.querySelector('#sidebarBody > .add-panel') || // Add a spot, either step
    !!document.querySelector(anyModal ? '#modal' : '#modal .hours-form')
  );
}
function momentsWait(anyModal) {
  return new Promise((res) => {
    const tick = () => (momentsBlocked(anyModal) ? setTimeout(tick, 250) : res());
    tick();
  });
}
// The rating screen opening: a reward already on screen goes, rather than
// sitting on top of it.
function momentsStepAside() {
  const bc = document.getElementById('badgeCard');
  if (bc && bc._done) bc._done();
  const st = document.getElementById('stampCard');
  if (st) st.classList.remove('show');
}

async function voteHelpful(sid, rid) {
  if (offlineBlock()) return;
  if (!cur) return alert('Sign in to vote helpful.');
  const r = byId(sid).reviews.find((x) => x.id === rid);
  r.helpful = r.helpful || [];
  const i = r.helpful.indexOf(cur.id);
  i >= 0 ? r.helpful.splice(i, 1) : r.helpful.push(cur.id);
  const shown = showDetail(sid);
  // A new vote only; taking a vote back is quiet.
  if (i < 0)
    Promise.resolve(shown).then(() =>
      rewardWhen(
        () => document.querySelector('button.vote[onclick="voteHelpful(\'' + sid + "','" + rid + '\')"] svg.ic'),
        'helpful',
      ),
    );
  const { error } = await db.rpc('toggle_helpful', { p_review_id: rid });
  if (error) {
    if (i >= 0) r.helpful.push(cur.id);
    else {
      const j = r.helpful.indexOf(cur.id);
      if (j >= 0) r.helpful.splice(j, 1);
    }
    showToast(
      blockedError(error) ? 'You can’t vote on this review.' : 'Vote failed: ' + error.message,
    );
    showDetail(sid);
  }
}

async function delReview(sid, rid) {
  if (!confirm('Delete this review?')) return;
  const { error } = await db.from('reviews').delete().eq('id', rid);
  if (error) {
    alert('Error: ' + error.message);
    return;
  }
  const s = byId(sid);
  s.reviews = s.reviews.filter((x) => x.id !== rid);
  showDetail(sid);
}

/* ── PHOTOS: upload, lightbox, likes ── */
async function uploadPhoto(spotId) {
  if (offlineBlock()) return;
  if (!cur) return joinPrompt('photo', spotId);
  if (cur.role !== 'active' && cur.role !== 'admin') {
    if (myPhotoCount(cur.id) >= NEWCOMER_PHOTO_LIMIT)
      return alert(
        `You've used all ${NEWCOMER_PHOTO_LIMIT} photo uploads available as a newcomer. Write ${QUEST_A_REVIEWS} reviews to become an Active member and upload unlimited photos!`,
      );
  }
  window._pendingUploadSpotId = spotId;
  window._pendingUploadKind = 'place';
  modal(
    '<h2>' + ic('photos-full') + ' Add a Photo</h2>' +
      '<p style="font-size:13px;color:var(--muted);margin:0 0 14px">Photos are shrunk before upload, so they load fast.</p>' +
      '<button class="btn-gold" style="width:100%" onclick="proceedUpload()">Choose Photo & Upload</button>' +
      '<button class="btn-line" style="width:100%;margin-top:8px" onclick="closeModal()">Cancel</button>',
  );
}

// "Add a menu photo" in the Menu tab: the same upload, saved as a menu photo,
// after a short tip on taking one that can be read.
function uploadMenuPhoto(spotId) {
  if (offlineBlock()) return;
  if (!cur) {
    joinPrompt('photo', spotId);
    window._joinNext.kind = 'menuphoto'; // same card; back to the Menu upload after
    return;
  }
  if (photoAddLeft() <= 0)
    return alert(
      `You've used all ${NEWCOMER_PHOTO_LIMIT} photo uploads available as a newcomer. Write ${QUEST_A_REVIEWS} reviews to become an Active member and upload unlimited photos!`,
    );
  window._pendingUploadSpotId = spotId;
  window._pendingUploadKind = 'menu';
  modal(
    '<h2>' + ic('photos-full') + ' Add a menu photo</h2>' +
      '<p class="menu-tip">Hold the phone straight over the menu, with the whole page in the frame and no flash glare.</p>' +
      '<button class="btn-gold" style="width:100%" onclick="proceedUpload()">Choose Photo & Upload</button>' +
      '<button class="btn-line" style="width:100%;margin-top:8px" onclick="closeModal()">Cancel</button>',
  );
}

/* ── PHOTO SIZES ──
   Each spot photo is stored in three sizes, in folders next to the large one:
     s123/abc.jpg          large, about 1280px: the full-screen viewer only
     s123/medium/abc.jpg   about 800px (~80 KB): the spot sheet's top photos
     s123/thumbs/abc.jpg   about 400px (~30 KB): everywhere else
   A size that's missing (a photo added by an older version of the app) falls
   back to the next one that's there: medium to thumbnail to large. Profile
   pictures are already small (about 400px) and have one size. New files are
   cached for a year: they never change, a new photo gets a new name. */
const PHOTO_PUBLIC = '/storage/v1/object/public/spot-photos/';
const PHOTO_CACHE = '31536000';
const PHOTO_DIRS = ['thumbs/', 'medium/'];
// "s123/abc.jpg" in a size's folder: "s123/thumbs/abc.jpg".
function sizedPath(path, dir) {
  const i = path.lastIndexOf('/');
  return path.slice(0, i + 1) + dir + path.slice(i + 1);
}
function thumbPath(path) {
  return sizedPath(path, 'thumbs/');
}
// A photo's link in another size; anything else (a profile picture, a size
// already) comes back as it is.
function sizedUrl(url, dir) {
  if (typeof url !== 'string' || !url) return '';
  const k = url.indexOf(PHOTO_PUBLIC);
  if (k < 0) return url;
  const rest = url.slice(k + PHOTO_PUBLIC.length);
  if (/^avatars\//.test(rest) || /(^|\/)(thumbs|medium)\//.test(rest)) return url;
  return url.slice(0, k + PHOTO_PUBLIC.length) + sizedPath(rest, dir);
}
function thumbUrl(url) {
  return sizedUrl(url, 'thumbs/');
}
// <img> attributes for a photo: the thumbnail (or with medium, the middle
// size), the sizes to fall back on, its size on screen, and lazy loading
// unless it's on screen straight away.
function photoSrc(url, w, h, eager, medium) {
  const t = thumbUrl(url);
  const m = medium ? sizedUrl(url, 'medium/') : t;
  return (
    'src="' +
    esc(m) +
    '"' +
    (m !== t ? ' data-alt="' + esc(t) + '"' : '') +
    (t !== url ? ' data-full="' + esc(url) + '"' : '') +
    ' width="' +
    w +
    '" height="' +
    h +
    '"' +
    (eager ? '' : ' loading="lazy"') +
    ' decoding="async"'
  );
}
// A size that isn't there: the next one down the list, each tried once.
document.addEventListener(
  'error',
  (e) => {
    const img = e.target;
    if (!img || img.tagName !== 'IMG' || !img.dataset) return;
    const next = img.dataset.alt || img.dataset.full;
    if (!next) return;
    if (img.dataset.alt) delete img.dataset.alt;
    else delete img.dataset.full;
    img.src = next;
  },
  true,
);
// The storage paths of a photo: the large one and its other sizes.
function photoPaths(path) {
  if (!path) return [];
  if (/^avatars\//.test(path) || /(^|\/)(thumbs|medium)\//.test(path)) return [path];
  return [path, ...PHOTO_DIRS.map((d) => sizedPath(path, d))];
}

function compressImage(file, maxPx = 1280, startQ = 0.75, targetKB = 900) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let w = img.width,
        h = img.height;
      if (w > maxPx || h > maxPx) {
        const r = Math.min(maxPx / w, maxPx / h);
        w = Math.round(w * r);
        h = Math.round(h * r);
      }
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const name = file.name.replace(/\.[^.]+$/, '.jpg');
      const tryQ = (q) => {
        c.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('compress failed'));
              return;
            }
            if (blob.size > targetKB * 1024 && q > 0.45) {
              tryQ(Math.max(0.45, q - 0.12));
              return;
            }
            resolve(new File([blob], name, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          q,
        );
      };
      tryQ(startQ);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('load failed'));
    };
    img.src = url;
  });
}
// One photo of a spot: shrunk to its three sizes (see PHOTO SIZES), uploaded,
// and saved with the spot. say(stage) hears 'shrink' and then 'upload'.
// Returns { row } or { error } (words to show).
async function uploadSpotPhoto(spotId, file, kind, say) {
  if (!cur) return { error: 'Sign in to add photos.' };
  const tell = say || (() => {});
  tell('shrink');
  let upload, medium, thumb;
  try {
    upload = await compressImage(file, 1280, 0.75, 900);
    medium = await compressImage(file, 800, 0.72, 100);
    thumb = await compressImage(file, 400, 0.7, 60);
  } catch (err) {
    return { error: 'Could not process that image. Please try another.' };
  }
  const path = spotId + '/' + cur.id + '_' + Date.now() + '.jpg';
  tell('upload');
  const opts = { contentType: 'image/jpeg', upsert: false, cacheControl: PHOTO_CACHE };
  const bucket = db.storage.from('spot-photos');
  try {
    const { error: upErr } = await bucket.upload(path, upload, opts);
    if (upErr) return { error: 'Upload failed: ' + upErr.message };
    // Without its other sizes the photo still works: it falls back to the large one.
    await bucket.upload(sizedPath(path, 'medium/'), medium, opts);
    await bucket.upload(thumbPath(path), thumb, opts);
  } catch (e) {
    return { error: 'Upload failed. Check your connection and try again.' };
  }
  const {
    data: { publicUrl },
  } = bucket.getPublicUrl(path);
  let row = null,
    dbErr = null;
  try {
    ({ data: row, error: dbErr } = await db
      .from('photos')
      .insert({
        spot_id: spotId,
        uploaded_by: cur.id,
        url: publicUrl,
        path,
        // Only a menu photo says so; any other is a place photo (the default).
        ...(kind === 'menu' ? { kind: 'menu' } : {}),
      })
      .select()
      .single());
  } catch (e) {
    dbErr = { message: 'no connection' };
  }
  if (dbErr || !row) {
    await bucket.remove(photoPaths(path)).catch(() => {});
    return { error: 'Save failed: ' + ((dbErr && dbErr.message) || 'no answer') };
  }
  const spot = byId(spotId);
  if (spot) {
    if (isMenuPhoto(row)) {
      spot.menuPhotos = [...(spot.menuPhotos || []), row];
      _menuSel[spotId] = 0; // the newest, so the one just added
      _photoTab[spotId] = 'menu';
    } else spot.photos = [...(spot.photos || []), row];
  }
  return { row };
}

async function proceedUpload() {
  const spotId = window._pendingUploadSpotId;
  // "Add a menu photo" sets this; every other way in is a place photo.
  const kind = window._pendingUploadKind === 'menu' ? 'menu' : 'place';
  window._pendingUploadKind = 'place';
  if (!spotId || !cur) return;
  closeModal();
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/jpeg,image/png,image/webp,image/gif';
  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/'))
      return showToast('Please choose an image file.');
    if (file.size > 25 * 1024 * 1024)
      return showToast(
        'That image is very large (max 25 MB). Please pick a smaller one.',
      );
    const r = await uploadSpotPhoto(spotId, file, kind, (stage) =>
      stage === 'shrink'
        ? showToast(ic('wait', 'ic-spin') + ' Optimising photo…', 8000)
        : showToast(ic('wait', 'ic-spin') + ' Uploading photo…', 10000),
    );
    if (r.error) return showToast(esc(r.error));
    const row = r.row;
    fillDid(spotId, isMenuPhoto(row) ? 'menu' : 'photo', 'done'); // from Help fill the map
    const done = () => showToast(ic('success-full') + (isMenuPhoto(row) ? ' Menu photo added.' : ' Photo added.'));
    // Over Add a spot's step 2, badges wait until it closes: say so now.
    if (_am) {
      done();
      checkBadges();
      return;
    }
    await checkBadges();
    refreshPhotoSec(spotId);
    done();
  };
  input.click();
}

async function deletePhoto(photoId, path, spotId) {
  if (!confirm('Delete this photo?')) return;
  const { error: stErr } = await db.storage.from('spot-photos').remove(photoPaths(path));
  const { error: dbErr } = await db.from('photos').delete().eq('id', photoId);
  if (dbErr) return alert('Error: ' + dbErr.message);
  const spot = byId(spotId);
  if (spot) {
    spot.photos = (spot.photos || []).filter((p) => p.id !== photoId);
    spot.menuPhotos = (spot.menuPhotos || []).filter((p) => p.id !== photoId);
  }
  showDetail(spotId);
}

let _lbPhotos = [],
  _lbIdx = 0;
async function likePhoto(photoId, spotId) {
  if (offlineBlock()) return;
  if (!cur) {
    authModal(false);
    return;
  }
  const spot = byId(spotId);
  if (!spot) return;
  const p = allPhotos(spot).find((x) => x.id === photoId);
  if (!p) return;
  p.likes = p.likes || [];
  const i = p.likes.indexOf(cur.id);
  if (i >= 0) {
    p.likes.splice(i, 1);
    await db
      .from('photo_likes')
      .delete()
      .eq('photo_id', photoId)
      .eq('user_id', cur.id);
  } else {
    p.likes.push(cur.id);
    const { error } = await db.from('photo_likes').insert({ photo_id: photoId, user_id: cur.id });
    if (error) {
      p.likes = p.likes.filter((x) => x !== cur.id);
      showDetail(spotId);
      return showToast(blockedError(error) ? 'You can’t like this photo.' : 'Couldn’t like this photo.');
    }
  }
  const shown = showDetail(spotId);
  if (i < 0)
    Promise.resolve(shown).then(() =>
      rewardWhen(
        () => document.querySelector('button[onclick*="likePhoto(\'' + photoId + '\'"] svg.ic'),
        'like',
      ),
    );
}
// kind 'menu': the spot's menu photos, newest first (as in the Menu tab).
function viewPhoto(spotId, i, origin, kind) {
  const s = byId(spotId);
  const list = kind === 'menu' ? menuPhotosOf(s) : (s && s.photos) || [];
  if (!s || !list.length) return;
  lbStopMotion();
  _lbPhotos = list;
  _lbIdx = i || 0;
  window._lbSpotId = spotId;
  window._lbKind = kind === 'menu' ? 'menu' : 'place';
  _lbOrigin = { el: origin || null, idx: _lbIdx };
  renderLightbox();
  document.getElementById('photoLightbox').classList.add('open');
  document.addEventListener('keydown', lbKey);
  lbAnimateOpen(origin);
}

/* Lightbox motion: the photo grows out of the thumbnail that was tapped and
   shrinks back into it on close (FLIP with a crop that matches the
   thumbnail's cover crop and corners). Uses the --t-enter/--t-state and
   --ease tokens; with motion off it opens and closes at once. */
let _lbOrigin = null;
let _lbAnims = [];
let _lbGen = 0;
function cssToken(name) {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}
function cssMs(name, fallback) {
  const v = cssToken(name);
  const n = parseFloat(v);
  if (!isFinite(n)) return fallback;
  return /ms$/.test(v) ? n : n * 1000;
}
function lbStopMotion() {
  _lbGen++;
  _lbAnims.forEach((a) => a.cancel());
  _lbAnims = [];
  const box = document.getElementById('photoLightbox');
  const img = document.getElementById('lbImg');
  if (box) box.style.pointerEvents = '';
  if (img) img.style.visibility = '';
}
// Shown on screen and not clipped away (a carousel slide scrolled out of view).
function lbOnScreen(el) {
  if (!el || !el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) return false;
  for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
    const cs = getComputedStyle(a);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
      const ar = a.getBoundingClientRect();
      if (cx < ar.left || cx > ar.right || cy < ar.top || cy > ar.bottom)
        return false;
    }
  }
  return true;
}
// The on-screen thumbnail for the photo now showing, if there is one.
function lbOriginNow() {
  const o = _lbOrigin && _lbOrigin.idx === _lbIdx ? _lbOrigin.el : null;
  const pick = (el) => (el && el.tagName !== 'IMG' && el.querySelector('img')) || el;
  if (o && lbOnScreen(pick(o))) return pick(o);
  const sid = window._lbSpotId;
  if (!sid) return null;
  const box = document.getElementById('photoLightbox');
  const list = document.querySelectorAll(
    '[onclick*="viewPhoto(\'' + sid + '\',' + _lbIdx + ',"]',
  );
  for (const el of list) {
    if (box.contains(el)) continue;
    const menuEl = /,'menu'\)/.test(el.getAttribute('onclick') || '');
    if (menuEl !== (window._lbKind === 'menu')) continue;
    if (lbOnScreen(pick(el))) return pick(el);
  }
  return null;
}
// Transform + crop that make the full photo sit exactly over the thumbnail.
function lbFlip(thumb, img) {
  if (!thumb) return null;
  const T = thumb.getBoundingClientRect();
  const F = img.getBoundingClientRect();
  if (!T.width || !T.height || !F.width || !F.height) return null;
  const s = Math.max(T.width / F.width, T.height / F.height);
  const ix = Math.max(0, (F.width - T.width / s) / 2);
  const iy = Math.max(0, (F.height - T.height / s) / 2);
  const rad = (parseFloat(getComputedStyle(thumb).borderTopLeftRadius) || 0) / s;
  const dx = T.left + T.width / 2 - (F.left + F.width / 2);
  const dy = T.top + T.height / 2 - (F.top + F.height / 2);
  return {
    transform: `translate(${dx}px,${dy}px) scale(${s})`,
    clipPath: `inset(${iy}px ${ix}px round ${rad}px)`,
  };
}
const LB_SHUT = { transform: 'none', clipPath: 'inset(0px 0px round 8px)' };
function lbAnimateOpen(origin) {
  if (motionReduced()) return;
  const gen = _lbGen;
  const box = document.getElementById('photoLightbox');
  const img = document.getElementById('lbImg');
  const dur = cssMs('--t-enter', 320);
  const ease = cssToken('--ease') || 'ease-out';
  const opt = { duration: dur, easing: ease };
  _lbAnims.push(
    box.animate(
      [{ backgroundColor: 'rgba(0,0,0,0)' }, { backgroundColor: 'rgba(0,0,0,0.92)' }],
      opt,
    ),
  );
  [...box.children]
    .filter((c) => c !== img)
    .forEach((c) =>
      _lbAnims.push(
        c.animate([{ opacity: 0 }, { opacity: 1 }], {
          ...opt,
          delay: dur * 0.35,
          fill: 'backwards',
        }),
      ),
    );
  const thumb =
    origin && lbOnScreen((origin.tagName !== 'IMG' && origin.querySelector('img')) || origin)
      ? (origin.tagName !== 'IMG' && origin.querySelector('img')) || origin
      : null;
  const grow = () => {
    if (gen !== _lbGen) return;
    img.style.visibility = '';
    const from = lbFlip(thumb, img);
    _lbAnims.push(
      from
        ? img.animate([from, LB_SHUT], opt)
        : img.animate(
            [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }],
            opt,
          ),
    );
  };
  // The photo's size is only known once it has loaded (usually at once: the
  // viewer starts with the thumbnail that was tapped, see renderLightbox).
  if (img.complete && img.naturalWidth) grow();
  else {
    img.style.visibility = 'hidden';
    let fired = false;
    const once = () => {
      if (fired) return;
      fired = true;
      grow();
    };
    img.decode().then(once, once);
    setTimeout(once, 400);
  }
}
function lbAnimateClose(done) {
  if (motionReduced()) {
    done();
    return;
  }
  const gen = _lbGen;
  const box = document.getElementById('photoLightbox');
  const img = document.getElementById('lbImg');
  const opt = {
    duration: cssMs('--t-state', 200),
    easing: cssToken('--ease') || 'ease-out',
    fill: 'forwards',
  };
  box.style.pointerEvents = 'none';
  const to = img.naturalWidth ? lbFlip(lbOriginNow(), img) : null;
  const main = to
    ? img.animate([LB_SHUT, to], opt)
    : img.animate(
        [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }],
        opt,
      );
  _lbAnims.push(main);
  _lbAnims.push(
    box.animate(
      [{ backgroundColor: 'rgba(0,0,0,0.92)' }, { backgroundColor: 'rgba(0,0,0,0)' }],
      opt,
    ),
  );
  [...box.children]
    .filter((c) => c !== img)
    .forEach((c) =>
      _lbAnims.push(
        c.animate([{ opacity: 1 }, { opacity: 0 }], { ...opt, duration: opt.duration * 0.6 }),
      ),
    );
  main.finished.then(
    () => {
      if (gen !== _lbGen) return;
      done();
      lbStopMotion();
    },
    () => {},
  );
}
function renderLightbox() {
  const p = _lbPhotos[_lbIdx];
  // The size that was tapped first (already loaded, so it shows at once:
  // medium from the top photo, else the thumbnail), then the large photo as
  // soon as it has arrived. The viewer is the only place it loads.
  const img = document.getElementById('lbImg');
  const full = p.url || p;
  const o = _lbOrigin && _lbOrigin.idx === _lbIdx && _lbOrigin.el;
  const oi = o && (o.tagName === 'IMG' ? o : o.querySelector('img'));
  const shown = oi && oi.complete && oi.naturalWidth ? oi.currentSrc || oi.src : '';
  const t = shown || thumbUrl(full);
  if (t !== full) {
    img.dataset.full = full; // no thumbnail yet: straight to the large one
    img.src = t;
    const big = new Image();
    big.onload = () => {
      if (_lbPhotos[_lbIdx] !== p) return;
      delete img.dataset.full;
      if (img.getAttribute('src') !== full) img.src = full;
    };
    big.src = full;
  } else {
    delete img.dataset.full;
    img.src = full;
  }
  document.getElementById('lbCounter').textContent =
    `${_lbIdx + 1} / ${_lbPhotos.length}`;
  document.getElementById('lbCaption').textContent = isMenuPhoto(p)
    ? 'Menu · Added ' +
      (p.created_at ? fmtVisitDate(Date.parse(p.created_at)) : '') +
      (menuIsOld(p) ? ' · May be out of date' : '')
    : p.caption || '';
  const mv = document.getElementById('lbMove');
  if (mv) {
    mv.hidden = !(cur && p.id && (p.uploaded_by === cur.id || cur.role === 'admin'));
    mv.textContent = isMenuPhoto(p) ? 'Move to Photos' : 'Move to Menu';
  }
  document.getElementById('lbPrev').style.display =
    _lbPhotos.length < 2 ? 'none' : 'flex';
  document.getElementById('lbNext').style.display =
    _lbPhotos.length < 2 ? 'none' : 'flex';
  const dots = document.getElementById('lbDots');
  dots.innerHTML =
    _lbPhotos.length > 1
      ? _lbPhotos
          .map(
            (_, i) =>
              `<div class="lb-dot${i === _lbIdx ? ' on' : ''}" onclick="lbGo(${i})"></div>`,
          )
          .join('')
      : '';
  const lb = document.getElementById('lbLike');
  if (lb) {
    const liked = cur && p.likes && p.likes.includes(cur.id);
    lb.innerHTML =
      (liked ? ic('like-full') + ' Liked photo' : ic('like') + ' Like photo') +
      (p.likes && p.likes.length ? ' · ' + p.likes.length : '');
    lb.style.background = liked ? '#ffd9d9' : 'var(--gold)';
  }
}
function lbStep(dir) {
  _lbIdx = (_lbIdx + dir + _lbPhotos.length) % _lbPhotos.length;
  renderLightbox();
}
function lbGo(i) {
  _lbIdx = i;
  renderLightbox();
}
async function lbLike() {
  if (!cur) {
    authModal(false);
    return;
  }
  const p = _lbPhotos[_lbIdx];
  if (!p) return;
  p.likes = p.likes || [];
  const i = p.likes.indexOf(cur.id);
  if (i >= 0) {
    p.likes.splice(i, 1);
    await db
      .from('photo_likes')
      .delete()
      .eq('photo_id', p.id)
      .eq('user_id', cur.id);
  } else {
    p.likes.push(cur.id);
    await db.from('photo_likes').insert({ photo_id: p.id, user_id: cur.id });
  }
  renderLightbox();
  if (i < 0) playReward(document.querySelector('#lbLike svg.ic'), 'like');
}
function lbReport() {
  const p = _lbPhotos[_lbIdx];
  if (!p || !p.id) return;
  if (!cur) { authModal(false); return; }
  reportContent('photo', p.id, 'photo');
}
function closeLightbox() {
  const box = document.getElementById('photoLightbox');
  document.removeEventListener('keydown', lbKey);
  if (!box.classList.contains('open') || box.style.pointerEvents === 'none')
    return;
  lbStopMotion();
  lbAnimateClose(() => box.classList.remove('open'));
}
function lbKey(e) {
  if (e.key === 'ArrowLeft') lbStep(-1);
  else if (e.key === 'ArrowRight') lbStep(1);
  else if (e.key === 'Escape') closeLightbox();
}
function lbBgClick(e) {
  if (e.target === document.getElementById('photoLightbox')) closeLightbox();
}

/* ── SOCIAL: bookmarks ── */
function bkBtnClass(on) {
  return 'sv-btn sv-btn-2 btn-bk' + (on ? ' on' : '');
}
async function toggleBookmark(id) {
  if (offlineBlock()) return;
  if (!cur) {
    joinPrompt('save', id);
    return;
  }
  const bk = cur.bookmarks || [];
  const idx = bk.indexOf(id);
  const next = idx > -1 ? bk.filter((x) => x !== id) : [...bk, id];
  const added = next.length > bk.length;
  cur.bookmarks = next;
  if (profilesCache[cur.id]) profilesCache[cur.id].bookmarks = next;
  await db.from('profiles').update({ bookmarks: next }).eq('id', cur.id);
  const btn = document.getElementById('bk-btn-' + id);
  if (btn) {
    btn.className = bkBtnClass(added);
    btn.innerHTML = added ? ic('save-full') + ' Saved' : ic('save') + ' Save';
    if (added) {
      saveFly(btn);
      playReward(btn.querySelector('svg.ic'), 'save');
    }
  }
  // Saving from a spot's page stays on that page; elsewhere the list is rebuilt.
  if (btn) drawMarkers();
  else renderList();
  if (added) {
    checkBadges();
    window.offerInstall();
  }
  showToast(added ? 'Spot saved!' : 'Removed from saved');
}
/* ── SPOTS: menu, report, share ── */
function spotMoreMenu(id) {
  const s = byId(id);
  if (!s) return;
  const admin = cur && cur.role === 'admin';
  const canEdit = cur && (s.createdBy === cur.id || admin);
  let btns = '';
  if (cur)
    btns +=
      '<button class="btn-line" style="width:100%;margin-bottom:8px" onclick="closeModal();addToList(\'' +
      id +
      '\')">' + ic('addtolist') + ' Add to list</button>';
  btns +=
    '<button class="btn-line" style="width:100%;margin-bottom:8px" onclick="closeModal();reportSpot(\'' +
    id +
    '\')">' + ic('report-full') + ' Report</button>';
  if (canEdit)
    btns +=
      '<button class="btn-line" style="width:100%;margin-bottom:8px" onclick="closeModal();startAdd(\'' +
      id +
      '\')">' + ic('edit') + ' Edit</button>';
  if (admin)
    btns +=
      '<button class="btn-line" style="width:100%;margin-bottom:8px" onclick="closeModal();setStatus(\'' +
      id +
      '\')">' + ic('settings-full') + ' Status</button>' +
      '<button class="btn-delete-forever" style="width:100%;margin-bottom:8px" onclick="closeModal();delSpot(\'' +
      id +
      '\')">Delete forever</button>';
  modal(
    '<h2 style="margin:0 0 12px;font-size:18px">Options</h2>' +
      btns +
      '<button class="btn-gold" style="width:100%;margin-top:2px" onclick="closeModal()">Close</button>',
  );
}
// pick: a reason already chosen ('Closed down' from the Bia crawl's It's closed).
function reportSpot(id, pick) {
  if (offlineBlock()) return;
  if (!cur) {
    authModal(false);
    return;
  }
  window._reportReason = '';
  const s = byId(id);
  const reasons = [
    ['Closed down', 'candle-full'],
    ['Might be closing', 'closing-full'],
    ['Wrong location', 'wrongloc'],
    ['Duplicate listing', 'duplicate-full'],
    ['Inappropriate content', 'inapprop'],
    ['Other', 'other-full'],
  ];
  modal(`
    <div style="display:flex;align-items:center;gap:8px;margin:0 0 2px">
      <span style="font-size:20px;display:inline-flex">${ic('report-full')}</span><h2 style="margin:0;font-size:18px">Report this spot</h2>
    </div>
    <p style="font-size:13px;color:var(--muted);margin:2px 0 14px">${s ? '“' + esc(spotTitle(s) || 'this spot') + '”: ' : ''}help keep the map accurate. What's wrong?</p>
    <div id="reportReasons" style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px">
      ${reasons.map(([r, e]) => `<button type="button" class="report-reason" data-r="${r}" onclick="pickReportReason(this)" style="display:flex;align-items:center;gap:10px;text-align:left;padding:11px 13px;border:1.5px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font-size:14px;font-weight:600;cursor:pointer;font-family:inherit;transition:all .12s"><span style="font-size:16px;display:inline-flex">${ic(e)}</span>${r}</button>`).join('')}
    </div>
    <textarea id="reportDetails" placeholder="Add any details (optional)…" style="width:100%;box-sizing:border-box;min-height:66px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;font-family:inherit;font-size:14px;background:var(--card);color:var(--ink);resize:vertical"></textarea>
    <button id="reportSubmitBtn" class="btn-gold" style="width:100%;margin-top:14px;padding:11px;font-weight:800;border-radius:10px" onclick="submitReport('${id}')">Submit report</button>
    <button class="btn-line" style="width:100%;margin-top:7px;padding:10px;border-radius:10px" onclick="closeModal()">Cancel</button>`);
  const chosen = pick && document.querySelector('#reportReasons .report-reason[data-r="' + pick + '"]');
  if (chosen) pickReportReason(chosen);
}
function pickReportReason(btn) {
  window._reportReason = btn.getAttribute('data-r');
  document.querySelectorAll('#reportReasons .report-reason').forEach((b) => {
    b.style.borderColor = 'var(--line)';
    b.style.background = 'var(--card)';
  });
  btn.style.borderColor = 'var(--gold)';
  btn.style.background = 'rgba(245,179,1,.13)';
}
async function submitReport(id) {
  if (!cur) {
    authModal(false);
    return;
  }
  const reason = window._reportReason;
  if (!reason) {
    showToast('Please pick a reason first.');
    return;
  }
  const details = (
    document.getElementById('reportDetails')?.value || ''
  ).trim();
  const btn = document.getElementById('reportSubmitBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Sending…';
  }
  const { error } = await db.rpc('add_report', {
    p_spot_id: id,
    p_reason: reason,
    p_details: details,
  });
  if (error) {
    showToast('Could not send report: ' + error.message);
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Submit report';
    }
    return;
  }
  const s = byId(id);
  if (s)
    s.reports = [
      ...(s.reports || []),
      {
        by: cur.name,
        user_id: cur.id,
        reason,
        why: details ? reason + ': ' + details : reason,
        when: new Date().toISOString().slice(0, 10),
      },
    ];
  closeModal();
  // From the Bia crawl's It's closed: "Sent, thank you" there instead.
  if (!crawlReportDid(id)) showToast(ic('success-full') + ' Report sent. Thanks, an admin will review it.');
}
/* ============================================================
   LISTS — curated, shareable collections of spots
   ============================================================ */
// Someone's ordinary lists: never their Bia crawls (a list with kind 'crawl').
async function fetchListsFor(uid, includePrivate) {
  fetchListsFor.down = false; // set when the database couldn't be reached
  try {
    const { data, error } = await db
      .from('lists')
      .select('*')
      .eq('owner_id', uid)
      .order('created_at', { ascending: false });
    if (error && dbDown(error)) fetchListsFor.down = true;
    let lists = (data || []).filter((l) => l.kind !== 'crawl');
    if (!includePrivate) lists = lists.filter((l) => l.is_public);
    return lists;
  } catch (e) {
    return [];
  }
}
async function fetchList(listId) {
  fetchList.down = false; // set when the database couldn't be reached
  try {
    const { data, error } = await db
      .from('lists')
      .select('*')
      .eq('id', listId)
      .single();
    if (error && dbDown(error)) fetchList.down = true;
    return data || null;
  } catch (e) {
    fetchList.down = true;
    return null;
  }
}
async function fetchListItems(listId) {
  try {
    const { data } = await db
      .from('list_items')
      .select('*')
      .eq('list_id', listId)
      .order('position', { ascending: true });
    return data || [];
  } catch (e) {
    return [];
  }
}
function listCardHTML(l) {
  return (
    '<div class="list-item" onclick="showListDetail(\'' +
    l.id +
    '\')"><div class="list-thumb-ph">' + ic('lists') + '</div><div class="list-text"><h3>' +
    esc(l.name) +
    (l.is_featured
      ? ' <span class="chip verified" style="font-size:10px">' + ic('featured-full') + ' Featured</span>'
      : '') +
    '</h3><div class="meta"><span>' +
    (l.is_public ? 'Public' : 'Private') +
    '</span></div></div></div>'
  );
}
async function showLists(uid) {
  navPush('lists:' + uid);
  openSidebar();
  {
    var _tb = document.querySelector('.toolbar');
    if (_tb) _tb.style.display = 'none';
  }
  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel"><span class="back" onclick="bhBack()">' + ic('back') + ' All spots</span><div style="text-align:center;padding:30px;color:var(--muted)">Loading…</div></div>';
  const isOwn = cur && cur.id === uid;
  const lists = await fetchListsFor(uid, isOwn);
  const u = userById(uid) || {};
  const head =
    '<span class="back" onclick="bhBack()">' + ic('back') + ' All spots</span><h2 style="margin:4px 0 10px">' + ic('lists') + ' ' +
    (isOwn ? 'My Lists' : esc(u.name || 'Their') + '’s Lists') +
    '</h2>';
  const createBtn = isOwn
    ? '<button class="btn-gold" style="width:100%;margin-bottom:14px" onclick="createList()">+ New list</button>'
    : '';
  const body = lists.length
    ? lists.map(listCardHTML).join('')
    : '<div class="txt-muted" style="padding:12px 2px">' +
      (isOwn
        ? 'No lists yet. Create one to start curating your favourite spots.'
        : 'No public lists yet.') +
      '</div>';
  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel">' + head + createBtn + body + '</div>';
  document.getElementById('sidebar').scrollTop = 0;
}
async function showListDetail(listId) {
  navPush('list:' + listId);
  openSidebar();
  {
    var _tb = document.querySelector('.toolbar');
    if (_tb) _tb.style.display = 'none';
  }
  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel"><span class="back" onclick="bhBack()">' + ic('back') + ' All spots</span><div style="text-align:center;padding:30px;color:var(--muted)">Loading…</div></div>';
  const l = await fetchList(listId);
  // Can't reach the database: say so (not "not found"), with Try again.
  if (!l && (liveDown() || fetchList.down)) {
    document.getElementById('sidebarBody').innerHTML =
      '<div class="panel"><span class="back" onclick="bhBack()">' + ic('back') + ' All spots</span><div class="load-fail" role="alert">' + ic('warning') + "<p>Couldn't load this list.</p><button type=\"button\" class=\"btn-gold btn-sm\" onclick=\"showListDetail('" + jsStr(listId) + "')\">Try again</button></div></div>";
    return;
  }
  if (!l) {
    document.getElementById('sidebarBody').innerHTML =
      '<div class="panel"><span class="back" onclick="bhBack()">' + ic('back') + ' All spots</span><div style="text-align:center;padding:40px 20px"><div style="font-size:36px;margin-bottom:8px">' + ic('lists') + '</div><h2 style="margin:0 0 8px">List not found</h2><p style="color:var(--muted);font-size:14px">It may be private or have been deleted.</p></div></div>';
    return;
  }
  // An old ?list= link to a Bia crawl: the crawl's own page, in this one's place.
  if (l.kind === 'crawl') {
    if (_navSig === 'list:' + listId) _navStack[_navStack.length - 1] = _navSig = 'crawl';
    return crawlOpenSaved(listId);
  }
  const isOwner = cur && cur.id === l.owner_id;
  if (!l.is_public && !l.is_featured && !isOwner) {
    document.getElementById('sidebarBody').innerHTML =
      '<div class="panel"><span class="back" onclick="bhBack()">' + ic('back') + ' All spots</span><div style="text-align:center;padding:40px 20px"><div style="font-size:36px;margin-bottom:8px">' + ic('private-full') + '</div><h2 style="margin:0 0 8px">Private list</h2></div></div>';
    return;
  }
  const items = await fetchListItems(listId);
  const listSpots = items
    .map((it) => ({ spot: byId(it.spot_id) }))
    .filter((x) => x.spot);
  const owner = userById(l.owner_id) || {};
  const head =
    '<span class="back" onclick="bhBack()">' + ic('back') + ' All spots</span>' +
    '<h2 style="margin:4px 0 2px">' + ic('lists') + ' ' +
    esc(l.name) +
    (l.is_featured ? ' <span style="font-size:13px">' + ic('featured-full') + '</span>' : '') +
    '</h2>' +
    (l.description
      ? '<div style="font-size:13px;color:var(--muted);margin-bottom:6px">' +
        esc(l.description) +
        '</div>'
      : '') +
    '<div style="font-size:12px;color:var(--muted);margin-bottom:10px">by <a onclick="showProfile(\'' +
    l.owner_id +
    '\')" style="color:var(--gold-dark);cursor:pointer;font-weight:700">' +
    esc(owner.name || 'someone') +
    '</a> · ' +
    (l.is_public ? 'Public' : 'Private') +
    ' · ' +
    listSpots.length +
    ' spot' +
    (listSpots.length === 1 ? '' : 's') +
    '</div>';
  const ownerControls = isOwner
    ? '<div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">' +
      '<button class="btn-line btn-sm" onclick="toggleListPublic(\'' +
      listId +
      '\')">' +
      (l.is_public ? ic('private-full') + ' Make private' : ic('public-full') + ' Make public') +
      '</button>' +
      '<button class="btn-line btn-sm" onclick="editListInfo(\'' +
      listId +
      '\')">' + ic('edit') + ' Edit</button>' +
      '<button class="btn-line btn-sm" style="color:var(--red)" onclick="deleteListConfirm(\'' +
      listId +
      '\')">' + ic('delete-full') + ' Delete</button>' +
      '</div>'
    : '';
  const adminControls =
    cur && cur.role === 'admin'
      ? '<button class="btn-line btn-sm" style="margin-bottom:12px" onclick="adminToggleFeatured(\'' +
        listId +
        '\',' +
        !l.is_featured +
        ')">' +
        (l.is_featured ? ic('featured-full') + ' Unfeature' : ic('featured-full') + ' Feature this list') +
        '</button>'
      : '';
  const shareBtn =
    l.is_public || l.is_featured
      ? '<button class="btn-gold btn-sm" style="margin-bottom:12px;width:100%" onclick="shareList(\'' +
        listId +
        '\')">' + ic('share-full') + ' Share this list</button>'
      : '';
  const itemsHTML = listSpots.length
    ? listSpots
        .map(({ spot: s }, i) => {
          const th =
            s.photos && s.photos.length
              ? '<img class="list-thumb" ' +
                photoSrc(s.photos[0].url, 62, 62) +
                ' alt="">'
              : '<div class="list-thumb-ph">' + ic('glass-full') + '</div>';
          const av = spotAvg(s);
          const avHtml = av
            ? '<span class="rate-pill">' + scoreGlass(av) + '</span>'
            : '';
          const ownerBtns = isOwner
            ? '<div style="display:flex;flex-direction:column;gap:2px" onclick="event.stopPropagation()">' +
              '<button class="vote" style="padding:1px 6px;font-size:11px"' +
              (i === 0 ? ' disabled' : '') +
              ' onclick="reorderListItem(\'' +
              listId +
              "','" +
              s.id +
              '\',-1)" aria-label="Move up">' + ic('up') + '</button>' +
              '<button class="vote" style="padding:1px 6px;font-size:11px"' +
              (i === listSpots.length - 1 ? ' disabled' : '') +
              ' onclick="reorderListItem(\'' +
              listId +
              "','" +
              s.id +
              '\',1)" aria-label="Move down">' + ic('down') + '</button>' +
              '</div>'
            : '';
          const removeBtn = isOwner
            ? '<button class="vote" aria-label="Remove from list" style="font-size:11px" onclick="event.stopPropagation();removeFromList(\'' +
              listId +
              "','" +
              s.id +
              '\')">' + ic('close') + '</button>'
            : '';
          return (
            '<div class="list-item" style="align-items:center" onclick="showDetail(\'' +
            s.id +
            '\')">' +
            ownerBtns +
            th +
            '<div class="list-text"><h3>' +
            spotTitleHTML(s) +
            '</h3><div class="meta"><span>' +
            avHtml +
            '</span><span>' +
            esc(spotWhere(s)) +
            '</span></div></div>' +
            removeBtn +
            '</div>'
          );
        })
        .join('')
    : '<div class="txt-muted" style="padding:12px 2px">No spots in this list yet.' +
      (isOwner ? ' Add spots via a spot’s ' + ic('more') + ' More menu.' : '') +
      '</div>';
  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel">' +
    head +
    ownerControls +
    adminControls +
    shareBtn +
    itemsHTML +
    '</div>';
  document.getElementById('sidebar').scrollTop = 0;
}
function createList() {
  if (!cur) return authModal(false);
  modal(
    '<h2 style="margin:0 0 12px">New list</h2>' +
      '<input id="nl_name" type="text" placeholder="List name" maxlength="60" style="width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid var(--line);border-radius:10px;font-family:inherit;font-size:14px;background:var(--card);color:var(--ink);margin-bottom:8px">' +
      '<textarea id="nl_desc" placeholder="Description (optional)" maxlength="200" style="width:100%;box-sizing:border-box;min-height:60px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;font-family:inherit;font-size:14px;background:var(--card);color:var(--ink);resize:vertical;margin-bottom:8px"></textarea>' +
      '<label style="display:flex;align-items:center;gap:8px;font-size:13px;margin-bottom:14px"><input type="checkbox" id="nl_public"> Make this list public</label>' +
      '<button class="btn-gold" style="width:100%" onclick="submitCreateList()">Create list</button>' +
      '<button class="btn-line" style="width:100%;margin-top:7px" onclick="closeModal()">Cancel</button>',
  );
}
async function submitCreateList() {
  if (!cur) return authModal(false);
  const name = (val('nl_name') || '').trim();
  if (!name) return alert('Please give your list a name.');
  const description = (val('nl_desc') || '').trim();
  const is_public = !!document.getElementById('nl_public')?.checked;
  const { data, error } = await db
    .from('lists')
    .insert({ owner_id: cur.id, name, description, is_public })
    .select()
    .single();
  if (error) return alert('Error creating list: ' + error.message);
  closeModal();
  const pending = window._pendingAddToListSpot;
  window._pendingAddToListSpot = null;
  if (pending) {
    await db
      .from('list_items')
      .insert({ list_id: data.id, spot_id: pending, position: 0 });
    showToast(ic('success-full') + ' List created and spot added.');
  } else {
    showToast(ic('success-full') + ' List created.');
  }
  checkBadges();
  showListDetail(data.id);
}
async function editListInfo(listId) {
  const l = await fetchList(listId);
  if (!l) return;
  modal(
    '<h2 style="margin:0 0 12px">Edit list</h2>' +
      '<input id="el_name" type="text" value="' +
      esc(l.name) +
      '" maxlength="60" style="width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid var(--line);border-radius:10px;font-family:inherit;font-size:14px;background:var(--card);color:var(--ink);margin-bottom:8px">' +
      '<textarea id="el_desc" maxlength="200" style="width:100%;box-sizing:border-box;min-height:60px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;font-family:inherit;font-size:14px;background:var(--card);color:var(--ink);resize:vertical;margin-bottom:14px">' +
      esc(l.description || '') +
      '</textarea>' +
      '<button class="btn-gold" style="width:100%" onclick="submitEditList(\'' +
      listId +
      '\')">Save</button>' +
      '<button class="btn-line" style="width:100%;margin-top:7px" onclick="closeModal()">Cancel</button>',
  );
}
async function submitEditList(listId) {
  const name = (val('el_name') || '').trim();
  if (!name) return alert('Please give your list a name.');
  const description = (val('el_desc') || '').trim();
  const { error } = await db
    .from('lists')
    .update({ name, description })
    .eq('id', listId);
  if (error) return alert('Error: ' + error.message);
  closeModal();
  showToast(ic('success-full') + ' List updated.');
  showListDetail(listId);
}
async function toggleListPublic(listId) {
  const l = await fetchList(listId);
  if (!l) return;
  const { error } = await db
    .from('lists')
    .update({ is_public: !l.is_public })
    .eq('id', listId);
  if (error) return alert('Error: ' + error.message);
  showListDetail(listId);
}
async function deleteListConfirm(listId) {
  if (!confirm('Delete this list? This cannot be undone.')) return;
  const { error } = await db.from('lists').delete().eq('id', listId);
  if (error) return alert('Error: ' + error.message);
  showToast(ic('delete-full') + ' List deleted.');
  showLists(cur.id);
}
async function removeFromList(listId, spotId) {
  const { error } = await db
    .from('list_items')
    .delete()
    .eq('list_id', listId)
    .eq('spot_id', spotId);
  if (error) return alert('Error: ' + error.message);
  showListDetail(listId);
}
async function reorderListItem(listId, spotId, dir) {
  const items = await fetchListItems(listId);
  const idx = items.findIndex((it) => it.spot_id === spotId);
  const swapIdx = idx + dir;
  if (idx < 0 || swapIdx < 0 || swapIdx >= items.length) return;
  const a = items[idx],
    b = items[swapIdx];
  await Promise.all([
    db
      .from('list_items')
      .update({ position: b.position })
      .eq('list_id', listId)
      .eq('spot_id', a.spot_id),
    db
      .from('list_items')
      .update({ position: a.position })
      .eq('list_id', listId)
      .eq('spot_id', b.spot_id),
  ]);
  showListDetail(listId);
}
async function shareList(listId) {
  const l = await fetchList(listId);
  if (!l) return;
  const url =
    'https://bachoi.app/?list=' +
    encodeURIComponent(listId);
  if (navigator.share) {
    try {
      await navigator.share({
        title: l.name || 'Bác Hơi',
        text: 'Check out “' + (l.name || 'this list') + '” on Bác Hơi 🍺',
        url,
      });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    showToast(ic('link') + ' Link copied to clipboard!');
  } catch (e) {
    prompt('Copy this link:', url);
  }
}
async function showFeaturedLists() {
  navPush('featured-lists');
  openSidebar();
  {
    var _tb = document.querySelector('.toolbar');
    if (_tb) _tb.style.display = 'none';
  }
  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel"><span class="back" onclick="bhBack()">' + ic('back') + ' ' + backLbl('All spots') + '</span><div style="text-align:center;padding:30px;color:var(--muted)">Loading…</div></div>';
  let lists = [];
  try {
    const { data } = await db
      .from('lists')
      .select('*')
      .eq('is_featured', true)
      .order('created_at', { ascending: false });
    lists = (data || []).filter((l) => l.kind !== 'crawl');
  } catch (e) {}
  const head =
    '<span class="back" onclick="bhBack()">' + ic('back') + ' ' + backLbl('All spots') + '</span><h2 style="margin:4px 0 10px">' + ic('featured-full') + ' Featured Lists</h2>';
  const body = lists.length
    ? lists.map(listCardHTML).join('')
    : '<div class="txt-muted" style="padding:12px 2px">No featured lists yet. Check back soon!</div>';
  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel">' + head + body + '</div>';
  document.getElementById('sidebar').scrollTop = 0;
}
async function adminToggleFeatured(listId, newVal) {
  const { error } = await db
    .from('lists')
    .update({ is_featured: newVal })
    .eq('id', listId);
  if (error) return alert('Error: ' + error.message);
  showToast(newVal ? ic('featured-full') + ' List featured.' : 'List unfeatured.');
  showListDetail(listId);
}
async function addToList(spotId) {
  if (offlineBlock()) return;
  if (!cur) return authModal(false);
  const lists = await fetchListsFor(cur.id, true);
  const s = byId(spotId);
  let itemsHTML;
  if (!lists.length) {
    itemsHTML =
      '<div class="txt-muted" style="padding:8px 0 14px">You don’t have any lists yet.</div>';
  } else {
    const checks = await Promise.all(
      lists.map((l) =>
        db
          .from('list_items')
          .select('spot_id')
          .eq('list_id', l.id)
          .eq('spot_id', spotId)
          .maybeSingle()
          .then((r) => !!r.data)
          .catch(() => false),
      ),
    );
    itemsHTML =
      '<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px">' +
      lists
        .map(
          (l, i) =>
            '<label style="display:flex;align-items:center;gap:9px;padding:9px 11px;border:1.5px solid var(--line);border-radius:10px;cursor:pointer"><input type="checkbox" data-list-id="' +
            l.id +
            '"' +
            (checks[i] ? ' checked' : '') +
            ' onchange="toggleSpotInList(this,\'' +
            spotId +
            '\')"><span style="font-weight:600">' +
            esc(l.name) +
            '</span></label>',
        )
        .join('') +
      '</div>';
  }
  modal(
    '<h2 style="margin:0 0 4px">Add to list</h2>' +
      (s
        ? '<p style="font-size:13px;color:var(--muted);margin:0 0 12px">' +
          esc(spotTitle(s)) +
          '</p>'
        : '') +
      itemsHTML +
      '<button class="btn-line" style="width:100%" onclick="closeModal();createListThenAdd(\'' +
      spotId +
      '\')">+ New list</button>',
  );
}
async function toggleSpotInList(checkbox, spotId) {
  const listId = checkbox.getAttribute('data-list-id');
  if (checkbox.checked) {
    const { count } = await db
      .from('list_items')
      .select('*', { count: 'exact', head: true })
      .eq('list_id', listId);
    const { error } = await db
      .from('list_items')
      .insert({ list_id: listId, spot_id: spotId, position: count || 0 });
    if (error) {
      checkbox.checked = false;
      return alert('Error: ' + error.message);
    }
    showToast(ic('success-full') + ' Added to list.');
  } else {
    const { error } = await db
      .from('list_items')
      .delete()
      .eq('list_id', listId)
      .eq('spot_id', spotId);
    if (error) {
      checkbox.checked = true;
      return alert('Error: ' + error.message);
    }
    showToast('Removed from list.');
  }
}
function createListThenAdd(spotId) {
  window._pendingAddToListSpot = spotId;
  createList();
}
/* ── Generic content reporting (reviews, photos, replies) ── */
const REPORT_REASONS = [
  ['Spam or advertising', 'spam-full'],
  ['Offensive or abusive', 'inapprop'],
  ['Off-topic or wrong info', 'info-full'],
  ['Inappropriate photo', 'inapprop'],
  ['Duplicate', 'duplicate-full'],
  ['Other', 'other-full'],
];
function reportContent(type, id, label) {
  if (offlineBlock()) return;
  if (!cur) {
    authModal(false);
    return;
  }
  window._reportReason = '';
  window._reportCtx = { type, id };
  const titles = { review: 'review', photo: 'photo', reply: 'reply', crawl: 'crawl' };
  // photos don't need the "wrong info" style reasons but the shared list is fine
  const reasons = REPORT_REASONS.filter(
    ([r]) => type === 'photo' || r !== 'Inappropriate photo',
  );
  modal(`
    <div style="display:flex;align-items:center;gap:8px;margin:0 0 2px">
      <span style="font-size:20px">${ic('report-full')}</span><h2 style="margin:0;font-size:18px">Report this ${titles[type] || 'content'}</h2>
    </div>
    <p style="font-size:13px;color:var(--muted);margin:2px 0 14px">${label ? '“' + esc(label) + '”: ' : ''}thanks for helping keep Bác Hơi friendly. What's wrong?</p>
    <div id="reportReasons" style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px">
      ${reasons.map(([r, e]) => `<button type="button" class="report-reason" data-r="${r}" onclick="pickReportReason(this)" style="display:flex;align-items:center;gap:10px;text-align:left;padding:11px 13px;border:1.5px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font-size:14px;font-weight:600;cursor:pointer;font-family:inherit;transition:all .12s"><span style="font-size:16px;display:inline-flex">${ic(e)}</span>${r}</button>`).join('')}
    </div>
    <textarea id="reportDetails" placeholder="Add any details (optional)…" style="width:100%;box-sizing:border-box;min-height:66px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;font-family:inherit;font-size:14px;background:var(--card);color:var(--ink);resize:vertical"></textarea>
    <button id="reportSubmitBtn" class="btn-gold" style="width:100%;margin-top:14px;padding:11px;font-weight:800;border-radius:10px" onclick="submitContentReport()">Submit report</button>
    <button class="btn-line" style="width:100%;margin-top:7px;padding:10px;border-radius:10px" onclick="closeModal()">Cancel</button>`);
}
async function submitContentReport() {
  if (!cur) {
    authModal(false);
    return;
  }
  const ctx = window._reportCtx || {};
  const reason = window._reportReason;
  if (!reason) {
    showToast('Please pick a reason first.');
    return;
  }
  const details = (
    document.getElementById('reportDetails')?.value || ''
  ).trim();
  const btn = document.getElementById('reportSubmitBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Sending…';
  }
  const { error } = await db.rpc('add_content_report', {
    p_type: ctx.type,
    p_id: String(ctx.id),
    p_reason: reason,
    p_details: details,
  });
  if (error) {
    // A Bia crawl that's private now, or deleted: nothing left to report.
    if (ctx.type === 'crawl' && /can.?t be found/i.test(error.message || '')) {
      closeModal();
      crawlReported(String(ctx.id), true);
      return showToast(esc('This crawl isn’t shared any more, so there’s nothing to report.'), 4500);
    }
    showToast('Could not send report: ' + esc(dbDown(error) ? OFFLINE_MSG : error.message || 'please try again.'));
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Submit report';
    }
    return;
  }
  closeModal();
  if (ctx.type === 'crawl') crawlReported(String(ctx.id));
  showToast(ic('success-full') + ' Report sent. Thanks, an admin will review it.');
}

// Each spot's own page (bachoi.app/spot/<slug>/), from data/slugs.json, which the
// nightly page build keeps. It's read once in the background, so Share can open
// the share sheet straight away. A spot added since the last build has no page
// yet: its link is the app's ?spot=ID, which always works.
let _spotSlugs = null;
function loadSpotSlugs() {
  if (_spotSlugs) return;
  _spotSlugs = {};
  fetch('/data/slugs.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (j && j.spots) _spotSlugs = j.spots;
    })
    .catch(() => {});
}
function spotShareUrl(id) {
  const slug = _spotSlugs && _spotSlugs[id];
  return slug && /^[a-z0-9-]+$/.test(slug)
    ? 'https://bachoi.app/spot/' + slug + '/'
    : `https://bachoi.app/?spot=${encodeURIComponent(id)}`;
}
async function shareSpot(id) {
  const s = byId(id);
  const url = spotShareUrl(id);
  if (navigator.share) {
    try {
      await navigator.share({
        title: spotFullName(s) || 'Bác Hơi',
        text: `Check out ${spotFullName(s) || 'this bia hơi spot'} on Bác Hơi 🍺`,
        url,
      });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    showToast(ic('link') + ' Link copied to clipboard!');
  } catch (e) {
    prompt('Copy this link:', url);
  }
}

/* ── ADMIN: spot status / deletion ── */
async function setStatus(id) {
  const s = byId(id);
  modal(`<h2>Set status</h2><p>Current: ${s.status}${s.atRisk ? ' · ' + ic('warning-full') + ' at-risk' : ''}</p>
    <div class="seg"><button onclick="applyStatus('${id}','active')" class="${s.status === 'active' ? 'on' : ''}">Active</button>
    <button onclick="applyStatus('${id}','temp_closed')" class="${s.status === 'temp_closed' ? 'on' : ''}">Temp closed</button>
    <button onclick="applyStatus('${id}','perm_closed')" class="${s.status === 'perm_closed' ? 'on' : ''}">Closed</button></div>
    <button class="btn-line btn-sm" style="margin-top:12px;width:100%" onclick="applyAtRisk('${id}',${s.atRisk ? 'false' : 'true'})">${s.atRisk ? ic('confirm') + ' At-risk (tap to clear)' : ic('warning-full') + ' Mark as at-risk'}</button>`);
}

async function applyStatus(id, st) {
  if (st === 'perm_closed') {
    if (!(await closeSpot(id, false))) return;
    closeModal();
    showDetail(id);
    return;
  }
  const { error } = await db.from('spots').update({ status: st }).eq('id', id);
  if (error) {
    alert('Error: ' + error.message);
    return;
  }
  byId(id).status = st;
  closeModal();
  showDetail(id);
}
// Closing keeps the spot, its reviews and photos; it moves to Lost spots. Used by
// ⚙ Status → Closed and by Mark closed in Admin → Reports (which also clears the
// reports). Returns true when the spot was closed.
async function closeSpot(id, clearReports) {
  const local = byId(id);
  const adm =
    typeof adminData !== 'undefined' && adminData && adminData.spots
      ? adminData.spots.find((x) => x.id === id)
      : null;
  const reports = (adm && adm.reports) || (local && local.reports) || [];
  const upd = {
    status: 'perm_closed',
    closed_at: new Date().toISOString().slice(0, 10),
    at_risk: false,
  };
  if (clearReports) upd.reports = [];
  const { error } = await db.from('spots').update(upd).eq('id', id);
  if (error) {
    alert('Error: ' + error.message);
    return false;
  }
  await creditClosureReporters(id, reports);
  [local, adm].forEach((s) => {
    if (!s) return;
    s.status = 'perm_closed';
    s.at_risk = false;
    if (clearReports) s.reports = [];
  });
  if (local) {
    local.closedAt = upd.closed_at;
    local.atRisk = false;
  }
  return true;
}
// Everyone who reported the spot as "Closed down" gets credit toward Keeper of the
// Candle. Older reports only carry a name, so those are matched to a profile by name.
async function creditClosureReporters(spotId, reports) {
  const users = (typeof adminData !== 'undefined' && adminData && adminData.users) || [];
  const ids = new Set();
  (reports || []).forEach((r) => {
    const reason = r.reason || String(r.why || '').split(/ — |: /)[0];
    if (reason !== 'Closed down') return;
    let uid = r.user_id;
    if (!uid && r.by) {
      const u =
        users.find((x) => x.name === r.by) ||
        Object.values(profilesCache).find((x) => x && x.name === r.by);
      uid = u && u.id;
    }
    if (uid) ids.add(uid);
  });
  if (!ids.size) return;
  const rows = [...ids].map((user_id) => ({ spot_id: spotId, user_id }));
  const { error } = await db
    .from('closure_credits')
    .upsert(rows, { onConflict: 'spot_id,user_id', ignoreDuplicates: true });
  if (error) {
    console.error('closure_credits', error);
    showToast(ic('warning-full') + ' Spot closed, but the reporters could not be credited.');
  }
}
async function applyAtRisk(id, val) {
  const { error } = await db
    .from('spots')
    .update({ at_risk: val })
    .eq('id', id);
  if (error) {
    alert('Error: ' + error.message);
    return;
  }
  byId(id).atRisk = val;
  closeModal();
  showDetail(id);
}

const DELETE_FOREVER_CONFIRM =
  "Delete this spot forever? Its reviews and photos go too, and this can't be undone.\n\nIf it has shut down, use Closed instead: it moves to Lost spots and keeps its reviews and photos.";
async function delSpot(id) {
  if (!confirm(DELETE_FOREVER_CONFIRM)) return;
  const { error } = await db.from('spots').delete().eq('id', id);
  if (error) {
    alert('Error deleting: ' + error.message);
    return;
  }
  spots = spots.filter((s) => s.id !== id);
  renderList();
}

/* ============================================================
   ADD / EDIT SPOT — spot creation and editing form
   ============================================================ */
// Edit spot: one form with every field. A new spot starts on Add a spot's
// first step (renderAddStep1).
function renderAddForm(editId, lat, lng) {
  if (!editId) return renderAddStep1(lat, lng);
  const s = byId(editId);
  if (!s) return;
  // The form fills the sheet on phones, so the tab bar steps aside (closeSidebar
  // and cancelEdit bring it back).
  const _afi = document.getElementById('floatingIsland');
  if (_afi && isPhoneLayout()) _afi.style.display = 'none';
  const body = document.getElementById('sidebarBody');
  body.innerHTML = `<div class="panel spot-form" style="padding-bottom:28px"><form onsubmit="return false">
    <div class="sf-head">
    <span class="back" onclick="cancelEdit()">${ic('back')} Cancel</span>
    <h2 style="font-size:20px;margin:4px 0 2px;font-weight:800">Edit spot</h2>
    <p style="font-size:13px;color:var(--muted);margin:0 0 4px">Update the details below.</p>
    </div>

    <div class="form-sec-title">Basic info</div>
    <div class="form-section">
      <div><label for="f_name">Name on the sign *</label><input id="f_name" value="${esc(s.name)}" placeholder="e.g. Bia Hơi Minh" oninput="checkNickField()"><div id="f_name_err" style="display:none;color:#c62828;font-size:12px;margin-top:4px;font-weight:600">${ic('warning-full')} Spot name is required</div></div>
      ${canSetHours(s) ? `<div><label for="f_nick">Nickname (optional)</label><input id="f_nick" maxlength="30" autocomplete="off" value="${esc(s.nickname || '')}" placeholder="e.g. Flower Valley Hơi" oninput="checkNickField()" data-spot="${s.id}"><div class="field-note">What regulars call it, e.g. Flower Valley Hơi. Leave blank if it hasn't got one.</div><div id="f_nick_err" class="field-err" role="alert" hidden></div></div>` : ''}
      ${placeFieldHTML(s)}
      <div><label>Price per glass</label>
        <div class="price-chips" id="f_price_chips">${PRICE_CHIPS.map((p) => `<button type="button" class="lsort" data-price="${p[1]}" aria-pressed="false" onclick="pickPrice('${p[1]}')">${p[0]}</button>`).join('')}<button type="button" class="lsort" data-price="other" aria-pressed="false" onclick="pickPrice('other')">Other</button></div>
        <select id="f_price" onchange="syncPriceChips(true)" aria-label="Other price" style="display:none;width:100%;margin-top:8px;padding:9px 11px;border:1.5px solid var(--line);border-radius:9px;font-size:14px;font-family:inherit;background:#fff;color:var(--ink)">${priceOptionsHTML(s.pricePerGlass)}</select>
      </div>
    </div>

    <div class="form-sec-title">Hours &amp; details</div>
    <div class="form-section">
      <div class="row2">
        <div><label>Opens (24h)</label><input id="f_open" type="number" min="0" max="23" placeholder="e.g. 16" value="${s.openH != null ? s.openH : ''}"></div>
        <div><label>Closes (24h)</label><input id="f_close" type="number" min="0" max="30" placeholder="e.g. 23" value="${s.closeH != null ? s.closeH : ''}"></div>
      </div>
      <label class="form-unsure"><input type="checkbox" id="f_hours_unsure" onchange="applyHoursUnsure()"> I'm not sure</label>
      <div id="f_hours_err" style="display:none;color:#c62828;font-size:12px;font-weight:600">${ic('warning-full')} Add both hours, or tick "I'm not sure"</div>
      <div><label for="f_hours_note">Different on some days? (optional)</label><input id="f_hours_note" maxlength="120" placeholder="e.g. Closed Mondays" value="${esc(s.hoursNote || '')}"></div>
      <div><label>Payment</label><input id="f_pay" value="${esc(s.payment)}"></div>
    </div>

    <div class="form-sec-title">Vibe</div>
    <div class="tagpick" id="f_vibes" style="margin:0 0 4px">${VIBES.map((v) => `<label class="${(s.vibes || []).includes(v) ? 'on' : ''}"><input type="checkbox" value="${v}" ${(s.vibes || []).includes(v) ? 'checked' : ''} onchange="this.parentElement.classList.toggle('on',this.checked)">${vibeHTML(v)}</label>`).join('')}</div>

    <div class="form-sec-title">Description</div>
    <textarea id="f_desc" placeholder="Atmosphere, crowd, what makes it special…">${esc(s.desc)}</textarea>

    <div class="form-sec-title" style="display:flex;justify-content:space-between;align-items:center">${ic('pin-full')} Pin location
    </div>
    <div class="form-section">
      <div><label>Address</label><input id="f_addr" value="${esc(s.address)}" placeholder="Street or nearby landmark"></div>
      ${!isPhoneLayout() ? '<div class="hint" style="margin:0">' + ic('droppin') + ' Drag the pin on the map to move this spot.</div>' : '<button type="button" class="btn-line btn-sm" onclick="editPinOnMap()">' + ic('pin-full') + ' Move pin on map</button>'}
      <div id="f_pin_moved" class="pin-moved" style="display:none"><b>${ic('pin-full')} Pin moved</b><button type="button" onclick="undoEditPin()">Undo</button><button type="button" onclick="updateAddressFromPin()">Update address from pin</button></div>
      <div id="f_vn_box"></div>
      <div id="f_pin_err" style="display:none;color:#c62828;font-size:12px;font-weight:600">${ic('warning-full')} Pin required</div>
      <details id="f_coords" class="form-coords">
        <summary>Enter coordinates</summary>
        <div class="row2">
          <div><label>Latitude *</label><input id="f_lat" inputmode="decimal" value="${s.lat}" placeholder="21.0345" onchange="addCoordsTyped()"></div>
          <div><label>Longitude *</label><input id="f_lng" inputmode="decimal" value="${s.lng}" placeholder="105.8525" onchange="addCoordsTyped()"></div>
        </div>
      </details>
    </div>

    <div id="addSpotErr" style="display:none;color:#c62828;font-size:13px;font-weight:600;margin-top:12px;padding:8px 10px;background:#fdecea;border-radius:7px"></div>
    <button id="f_save" class="btn-gold" style="width:100%;margin-top:10px;padding:12px;font-size:15px;border-radius:10px" onclick="saveSpot('${editId}')">Save changes</button>
    </form></div>`;
  placeFieldPaint();
  {
    const la = parseFloat(val('f_lat')),
      ln = parseFloat(val('f_lng'));
    if (!isNaN(la) && !isNaN(ln)) formVnCheck(la, ln);
  }
  syncPriceChips();
  document.getElementById('sidebar').scrollTop = 0;
}
// The prices behind "Other": 5,000₫ to 30,000₫ and Ask. An older price that
// isn't in the list is kept, so saving doesn't erase it.
function priceOptionsHTML(chosen) {
  const now = chosen || '';
  let found = !now;
  let opts = '<option value="">Select…</option>';
  for (let v = 5000; v <= 30000; v += 1000) {
    const lbl = v.toLocaleString('en-US') + '₫';
    if (now === lbl) found = true;
    opts += `<option value="${lbl}" ${now === lbl ? 'selected' : ''}>${lbl}</option>`;
  }
  if (now === 'Ask') found = true;
  opts += `<option value="Ask" ${now === 'Ask' ? 'selected' : ''}>Ask</option>`;
  if (!found) opts += `<option value="${esc(now)}" selected>${esc(now)}</option>`;
  return opts;
}

/* ── ADD SPOT: price chips, saved in the same format as the Other list ── */
const PRICE_CHIPS = [
  ['10k', '10,000₫'],
  ['12k', '12,000₫'],
  ['14k', '14,000₫'],
  ['15k', '15,000₫'],
];
function pickPrice(v) {
  const sel = document.getElementById('f_price');
  if (!sel) return;
  if (v === 'other') {
    if (PRICE_CHIPS.some((p) => p[1] === sel.value)) sel.value = '';
    syncPriceChips(true);
    sel.focus();
  } else {
    sel.value = sel.value === v ? '' : v; // tapping the chosen chip clears it
    syncPriceChips();
  }
  saveAddDraft();
}
function syncPriceChips(keepOther) {
  const sel = document.getElementById('f_price');
  if (!sel) return;
  const isChip = PRICE_CHIPS.some((p) => p[1] === sel.value);
  const other = !!keepOther || (!!sel.value && !isChip);
  sel.style.display = other ? '' : 'none';
  document.querySelectorAll('#f_price_chips button').forEach((b) => {
    const on =
      b.dataset.price === 'other' ? other : !other && b.dataset.price === sel.value;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

/* ── ADD A SPOT, step 1 ──
   Where it is, the name on the sign and, if there is one, a photo; "Save to the
   map" saves the spot, and step 2 ("It's on the map!", renderAddMore) asks the
   rest. On phones step 1 is a sheet with the map and the pin above it: drag the
   pin, tap the map, or "Move the pin" lowers the sheet. The draft (name, pin,
   place) survives closing and reloads. A photo can't go in the draft, so it is
   kept only until the page is reloaded, and the form says so when it's gone. */
function addDraftKey() {
  return 'bhDraftAdd:' + cur.id;
}
// The "Where is it?" box and the address fill themselves from the pin, but
// never over what someone typed or picked (see reverseGeocode).
let _autoWhere = '',
  _wherePicked = false,
  _wherePicking = false;
function collectAddFields() {
  const where = val('f_where'),
    addr = val('f_addr');
  return {
    name: val('f_name'),
    where,
    whereAuto: !!where && where === _autoWhere,
    addr,
    addrAuto: !!addr && addr === _autoAddr,
    fp: _fp ? { ..._fp, looking: false } : null,
    photo: !!window._addPhoto,
  };
}
function applyAddFields(fd) {
  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el && v !== undefined) el.value = v;
  };
  set('f_name', fd.name);
  set('f_where', fd.where);
  set('f_addr', fd.addr);
  if (fd.whereAuto) _autoWhere = fd.where;
  if (fd.addrAuto) _autoAddr = fd.addr;
}
// Edit spot: "I'm not sure" empties and locks the two hours.
function applyHoursUnsure() {
  const on = !!(document.getElementById('f_hours_unsure') || {}).checked;
  ['f_open', 'f_close'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (on) el.value = '';
    el.disabled = on;
  });
  const err = document.getElementById('f_hours_err');
  if (err && on) err.style.display = 'none';
}
function saveAddDraft() {
  if (!cur || !document.getElementById('addSpotForm')) return;
  const fields = collectAddFields();
  const lat = parseFloat(val('f_lat')),
    lng = parseFloat(val('f_lng'));
  const pin = isNaN(lat) || isNaN(lng) ? null : { lat, lng };
  const typed =
    fields.name ||
    (fields.where && !fields.whereAuto) ||
    (fields.addr && !fields.addrAuto) ||
    (fields.fp && !fields.fp.auto) ||
    fields.photo;
  // A pin that dropped by itself isn't work worth resuming; a moved one is.
  if (!(pin && window._pinChecked) && !typed) return;
  const c = map.getCenter();
  draftSet(addDraftKey(), {
    stage: 'form',
    fields,
    pin,
    pinChecked: !!window._pinChecked,
    view: { lat: c.lat, lng: c.lng, zoom: map.getZoom() },
  });
  setResume('add');
}
function restoreAddDraft(d) {
  window._addFormData = { ...(d.fields || {}), restored: true };
  if (d.view) map.setView([d.view.lat, d.view.lng], d.view.zoom, { animate: false });
  // Drafts from before the pin dropped by itself always had a pin someone placed.
  window._pinChecked = d.pinChecked !== false;
  addOpen(d.pin || null);
}

function startAdd(editId) {
  if (offlineBlock()) return;
  clearEditPin();
  const _pc = document.getElementById('placesCard');
  if (_pc) _pc.hidden = true; // the places card steps aside while adding
  if (!editId && !cur) {
    joinPrompt('add');
    return;
  }
  if (!editId) {
    const d = draftGet(addDraftKey());
    if (d) return restoreAddDraft(d);
    window._pinChecked = false;
    return addOpen(null);
  }
  adding = false;
  navPush('add');
  openSidebar();
  renderAddForm(editId, null, null);
  startEditPin(editId);
}
// Opens step 1 with the pin at pin, or in the middle of the map that shows.
function addOpen(pin) {
  npClear(); // a "Not on Bác Hơi yet" card: Add a spot takes over its pin
  adding = true;
  navPush('add');
  openSidebar();
  setSheetDim(null); // the map stays usable above the sheet
  const isl = document.getElementById('floatingIsland');
  if (isl && isPhoneLayout()) isl.style.display = 'none';
  renderAddStep1();
  const p = pin || addVisibleCenter();
  placeAddPin(p.lat, p.lng);
  document.getElementById('f_lat').value = (+p.lat).toFixed(5);
  document.getElementById('f_lng').value = (+p.lng).toFixed(5);
  if (pin) addFocus(p.lat, p.lng);
  formVnCheck(p.lat, p.lng);
  setTimeout(() => reverseGeocode(p.lat, p.lng), 100);
}
function renderAddStep1() {
  const fd = window._addFormData || {};
  _autoWhere = '';
  _wherePicked = false;
  const body = document.getElementById('sidebarBody');
  body.innerHTML = `<div class="panel spot-form add-panel add1">
    <form id="addSpotForm" class="add-scroll" oninput="saveAddDraft()" onchange="saveAddDraft()" onsubmit="return false">
      <div class="sf-head add-head">
        <h2 class="add-title" id="addTitle">Add a bia hơi</h2>
        <button type="button" class="add-x" onclick="closeAdd()" aria-label="Close">${ic('close')}</button>
      </div>
      ${fd.restored ? `<div class="add-kept">We kept what you started. <button type="button" class="add-link" onclick="addStartOver()">Start over</button></div>` : ''}
      ${whereSearchHTML()}
      <div class="rt-extras add-pinbtns">
        <button type="button" class="rt-extra form-use-loc" onclick="useMyLocationForPin()">${ic('locate')} I'm here now</button>
        <button type="button" class="rt-extra" onclick="addMovePin()">${ic('movepin')} Move the pin</button>
      </div>
      <div id="f_vn_box"></div>
      <div id="f_pin_err" class="field-err" role="alert" hidden>${ic('warning-full')} Put the pin on the map first.</div>
      ${placeFieldHTML(null, fd, true)}
      <div class="add-field"><label for="f_name">Name on the sign</label><input id="f_name" autocomplete="off" placeholder="e.g. Bia Hơi Minh" oninput="addNameOk()"><div id="f_name_err" class="field-err" role="alert" hidden>${ic('warning-full')} Add the name on the sign.</div></div>
      <div id="addPhotoBox" class="add-photo-box">${addPhotoHTML()}</div>
      <input type="hidden" id="f_addr"><input type="hidden" id="f_lat"><input type="hidden" id="f_lng">
    </form>
    <div class="add-foot">
      <div id="addSpotErr" class="add-err" role="alert" hidden></div>
      <button type="button" id="f_save" class="btn-gold add-save" onclick="saveNewSpot()">Save to the map</button>
    </div>
  </div>`;
  applyAddFields(fd);
  placeFieldPaint();
  document.getElementById('sidebar').scrollTop = 0;
}
function addNameOk() {
  const el = document.getElementById('f_name');
  if (el && el.value.trim()) {
    el.classList.remove('field-bad');
    const e = document.getElementById('f_name_err');
    if (e) e.hidden = true;
  }
}
// Close (X, Back, a swipe down): the draft stays for next time.
function closeAdd() {
  saveAddDraft();
  addLeaveUI();
  if (_navSig === 'add') navTrim(1);
  if (isPhoneLayout()) closeSidebar();
  renderList();
}
function addLeaveUI() {
  adding = false;
  const bar = document.getElementById('pinConfirmBar');
  if (bar) bar.remove();
  if (tmpMarker) {
    map.removeLayer(tmpMarker);
    tmpMarker = null;
  }
  const isl = document.getElementById('floatingIsland');
  if (isl) isl.style.display = '';
}
// "We kept what you started": Start over throws the draft away.
function addStartOver() {
  cancelAdd();
  startAdd();
}
// Phones: the sheet covers the bottom of the map, so the pin goes in the
// middle of the part that shows. addMapOffset is how far below the map's
// centre that middle is.
function addMapOffset() {
  if (!isPhoneLayout()) return 0;
  const sb = document.getElementById('sidebar');
  if (!sb || !sb.classList.contains('open')) return 0;
  return Math.min(sb.offsetHeight, map.getSize().y) / 2;
}
function addVisibleCenter() {
  const sz = map.getSize();
  return map.containerPointToLatLng([sz.x / 2, sz.y / 2 - addMapOffset()]);
}
// Moves the map so the pin shows above the sheet. fly: an animated move,
// unless the Animations setting says no.
function addFocus(lat, lng, zoom, fly) {
  const z = zoom || map.getZoom();
  const c = map.unproject(map.project([lat, lng], z).add([0, addMapOffset()]), z);
  const h = document.documentElement.classList;
  const calm =
    h.contains('motion-off') ||
    (!h.contains('motion-on') && matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (fly && !calm) map.flyTo(c, z, { duration: 0.8 });
  else map.setView(c, z, { animate: false });
}
// "Move the pin": on phones the sheet steps down so the whole map shows, with
// Done to bring it back; on a computer the map is already beside the form.
function addMovePin() {
  if (!tmpMarker) return;
  const p = tmpMarker.getLatLng();
  if (!isPhoneLayout()) {
    map.setView(p, Math.max(map.getZoom(), 17));
    pinDragHint();
    return;
  }
  editPinOnMap();
}
/* The photo chosen in step 1. It goes up only once the spot is saved (step 2). */
function addPhotoHTML() {
  const p = window._addPhoto;
  if (p)
    return `<div class="add-photo-on"><img src="${esc(p.url)}" alt="" width="56" height="56"><span>Photo ready. It goes up once the spot is saved.</span><button type="button" class="add-link" onclick="addPhotoClear()">Remove</button></div>`;
  const lost = (window._addFormData || {}).photo;
  return (
    `<button type="button" class="add-photo" onclick="addPhotoPick()">${ic('photos-full')} Add a photo if you have one</button>` +
    (lost ? '<div class="field-note">Your photo couldn’t be kept with the draft. Add it again if you like.</div>' : '')
  );
}
function addPhotoPaint() {
  const box = document.getElementById('addPhotoBox');
  if (box) box.innerHTML = addPhotoHTML();
}
function addPhotoPick() {
  if (photoAddLeft() <= 0)
    return showToast(
      `You've used all ${NEWCOMER_PHOTO_LIMIT} photo uploads available as a newcomer. Write ${QUEST_A_REVIEWS} reviews to become an Active member and add more.`,
      5000,
    );
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/jpeg,image/png,image/webp,image/gif';
  input.onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return showToast('Please choose an image file.');
    if (file.size > 25 * 1024 * 1024)
      return showToast('That image is very large (max 25 MB). Please pick a smaller one.');
    addPhotoClear(true);
    window._addPhoto = { file, url: URL.createObjectURL(file) };
    if (window._addFormData) window._addFormData.photo = false;
    addPhotoPaint();
    saveAddDraft();
  };
  input.click();
}
function addPhotoClear(quiet) {
  const p = window._addPhoto;
  if (p && p.url) URL.revokeObjectURL(p.url);
  window._addPhoto = null;
  if (quiet) return;
  if (window._addFormData) window._addFormData.photo = false;
  addPhotoPaint();
  saveAddDraft();
}
// The add-a-spot pin. It can be dragged, as well as moved by tapping the map.
function placeAddPin(lat, lng) {
  if (tmpMarker) map.removeLayer(tmpMarker);
  tmpMarker = L.marker([lat, lng], {
    icon: L.divIcon({
      className: '',
      html: '<div class="bia-pin add-pin">' + ic('addspot-full') + '</div>',
      iconSize: [44, 44],
      iconAnchor: [22, 44],
    }),
    draggable: true,
    title: 'Drag to move the pin',
    zIndexOffset: 1000,
  }).addTo(map);
  tmpMarker.on('dragend', () => {
    const p = tmpMarker.getLatLng();
    addPinMoved(p.lat, p.lng);
  });
}
// "Drag me to the door": when a map link or search only found the area, the
// pin bounces once and a label sits over it until the pin is moved. Moving it
// by tapping the map makes a new pin, which has no label. The bounce follows
// the Animations setting (the global motion guard).
function pinDragHint() {
  const m = tmpMarker;
  if (!m) return;
  let moved = false;
  m.once('dragstart', () => {
    moved = true;
    const el = m.getElement && m.getElement();
    const tip = el && el.querySelector('.pin-hint');
    if (tip) tip.remove();
  });
  const h = document.documentElement.classList;
  const calm =
    h.contains('motion-off') ||
    (!h.contains('motion-on') && matchMedia('(prefers-reduced-motion: reduce)').matches);
  // After the map has flown there (wherePickPoint flies for 0.8s).
  setTimeout(
    () => {
      if (moved || tmpMarker !== m) return;
      const el = m.getElement && m.getElement();
      const pin = el && el.querySelector('.add-pin');
      if (!pin || el.querySelector('.pin-hint')) return;
      const tip = document.createElement('div');
      tip.className = 'pin-hint';
      tip.setAttribute('role', 'status');
      tip.textContent = 'Drag me to the door';
      el.appendChild(tip);
      pin.classList.remove('pin-bounce');
      void pin.offsetWidth; // restart the bounce
      pin.classList.add('pin-bounce');
    },
    calm ? 0 : 900,
  );
}
function addPinMoved(lat, lng) {
  window._pinChecked = true;
  const fl = document.getElementById('f_lat'),
    fn = document.getElementById('f_lng');
  if (fl) fl.value = lat.toFixed(5);
  if (fn) fn.value = lng.toFixed(5);
  formVnCheck(lat, lng);
  if (window._editPin) {
    updateEditPinUI();
    return;
  }
  // Moved by hand after picking a search result: the result's name no longer
  // applies, so the box takes the new address.
  if (!_wherePicking && _wherePicked) {
    _autoWhere = val('f_where');
    _wherePicked = false;
  }
  const pe = document.getElementById('f_pin_err');
  if (pe) pe.hidden = true;
  saveAddDraft();
  reverseGeocode(lat, lng);
}
/* ── EDIT SPOT: move the pin. Nothing is saved until Save changes. ── */
function startEditPin(id) {
  const s = byId(id);
  if (!s) return;
  window._editPin = { lat: s.lat, lng: s.lng };
  placeAddPin(s.lat, s.lng);
  if (!isPhoneLayout()) map.setView([s.lat, s.lng], Math.max(map.getZoom(), 16));
}
function clearEditPin() {
  if (!window._editPin) return;
  window._editPin = null;
  if (tmpMarker) {
    map.removeLayer(tmpMarker);
    tmpMarker = null;
  }
  const bar = document.getElementById('pinConfirmBar');
  if (bar) {
    bar.remove();
    const isl = document.getElementById('floatingIsland');
    if (isl) isl.style.display = '';
  }
}
function editPinHasMoved() {
  const p = window._editPin;
  if (!p) return false;
  return (
    Math.abs(parseFloat(val('f_lat')) - p.lat) >= 0.00001 ||
    Math.abs(parseFloat(val('f_lng')) - p.lng) >= 0.00001
  );
}
function updateEditPinUI() {
  const el = document.getElementById('f_pin_moved');
  if (el) el.style.display = editPinHasMoved() ? 'flex' : 'none';
}
function undoEditPin() {
  const p = window._editPin;
  if (!p) return;
  document.getElementById('f_lat').value = p.lat;
  document.getElementById('f_lng').value = p.lng;
  placeAddPin(p.lat, p.lng);
  map.panTo([p.lat, p.lng]);
  if (p.before) {
    document.getElementById('f_addr').value = p.before.addr;
    _fp = p.before.fp;
    placeFieldPaint();
    p.before = null;
  }
  updateEditPinUI();
}
function updateAddressFromPin() {
  const p = window._editPin;
  if (!p) return;
  if (!p.before) p.before = { addr: val('f_addr'), fp: _fp ? { ..._fp } : null };
  reverseGeocode(parseFloat(val('f_lat')), parseFloat(val('f_lng')), true);
}
// On phones the sheet covers the map, so it steps down while the pin is
// dragged (Edit spot's "Move pin on map" and Add a spot's "Move the pin").
// The form stays in place underneath.
function editPinOnMap() {
  if (!tmpMarker) return;
  closeSidebar();
  const isl = document.getElementById('floatingIsland');
  if (isl) isl.style.display = 'none';
  map.setView(tmpMarker.getLatLng(), Math.max(map.getZoom(), 16));
  const bar = document.createElement('div');
  bar.id = 'pinConfirmBar';
  // Add a spot moves its pin with a tap too; Edit spot only by dragging.
  bar.innerHTML = `<div class="pcb-label">${ic('droppin')} ${adding ? 'Drag the pin or tap the map' : 'Drag the pin to the right place'}</div>
    <div class="pcb-btns"><button class="pcb-confirm" onclick="editPinDone()">${ic('confirm')} Done</button></div>`;
  document.body.appendChild(bar);
  const p = tmpMarker.getLatLng();
  formVnCheck(p.lat, p.lng);
}
function editPinDone() {
  const bar = document.getElementById('pinConfirmBar');
  if (bar) bar.remove();
  openSidebar();
  if (document.getElementById('addSpotForm')) {
    setSheetDim(null);
    const isl = document.getElementById('floatingIsland');
    if (isl) isl.style.display = 'none';
    if (tmpMarker) {
      const p = tmpMarker.getLatLng();
      addFocus(p.lat, p.lng, null, true);
    }
  }
}
function askEditPinSave(id) {
  modal(
    '<h2 style="margin:0 0 8px">You moved this spot. Save the new location?</h2>' +
      '<p style="font-size:14px;color:var(--muted);margin:0 0 14px">Everyone will see the pin in its new place.</p>' +
      '<button class="btn-gold" style="width:100%" onclick="editPinSaveYes(\'' +
      id +
      '\')">Yes, save</button>' +
      '<button class="btn-line" style="width:100%;margin-top:8px" onclick="closeModal()">Keep editing</button>',
  );
}
function editPinSaveYes(id) {
  if (window._editPin) window._editPin.confirmed = true;
  closeModal();
  saveSpot(id);
}
// Leaves any add-a-spot draft alone; that belongs to cancelAdd().
function cancelEdit() {
  clearEditPin();
  const isl = document.getElementById('floatingIsland');
  if (isl) isl.style.display = '';
  renderList();
}
// Throws the add-a-spot draft away (Start over, a shared place replacing it).
function cancelAdd() {
  adding = false;
  window._roughPin = null;
  window._pinChecked = false;
  window._addFormData = null;
  window._addId = null;
  addPhotoClear(true);
  if (cur) draftClear(addDraftKey());
  clearResume();
  addLeaveUI();
  renderList();
}
function useMyLocationForPin() {
  const btn = document.querySelector('.form-use-loc');
  const label = ic('locate') + " I'm here now";
  if (btn) btn.innerHTML = ic('wait', 'ic-spin') + ' Locating…';
  const put = (lat, lng) => {
    if (!document.getElementById('addSpotForm')) return; // closed meanwhile
    placeAddPin(lat, lng);
    addFocus(lat, lng, 17);
    addPinMoved(lat, lng);
    whereNote('Pin moved to where you are. Drag it if it needs adjusting.');
  };
  if (window._me) {
    put(window._me[0], window._me[1]);
    if (btn) btn.innerHTML = label;
    return;
  }
  if (!navigator.geolocation) {
    if (btn) btn.innerHTML = label;
    showToast('Location not available');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (p) => {
      const lat = p.coords.latitude,
        lng = p.coords.longitude;
      window._me = [lat, lng];
      if (!window._meMarker)
        window._meMarker = L.circleMarker([lat, lng], {
          radius: 10,
          color: '#185fa5',
          fillColor: '#4a9fe8',
          fillOpacity: 0.92,
          weight: 2.5,
        }).addTo(map);
      put(lat, lng);
      if (btn) btn.innerHTML = label;
    },
    () => {
      showToast('Could not get your location. Please allow location access.');
      if (btn) btn.innerHTML = label;
    },
    { enableHighAccuracy: true, timeout: 8000 },
  );
}
function addCoordsTyped() {
  const lat = parseFloat(val('f_lat')),
    lng = parseFloat(val('f_lng'));
  if (isNaN(lat) || isNaN(lng)) return;
  placeAddPin(lat, lng);
  map.panTo([lat, lng]);
  addPinMoved(lat, lng);
}
/* ── ADD A SPOT: "Where is it?" search ──
   Suggestions come from Photon (photon.komoot.io) as you type: 300 ms after typing
   stops, from 3 characters, older requests cancelled, results cached. If Photon
   finds nothing, Enter runs one Nominatim search (never as you type: its rules).
   A pasted Google Maps link is read for its coordinates. Picking a result moves
   the pin; the address and area then fill in as they do when the pin is dragged. */
const VN_BBOX = '102.1,8.1,109.6,23.4'; // west,south,east,north
const _whereCache = new Map();
let _whereTimer = null,
  _whereCtl = null,
  _whereItems = [],
  _whereActive = -1,
  _whereQuery = '',
  _whereEmpty = false,
  _whereLink = false; // the results are a link's street in several areas: "Which street?"
function whereSearchHTML() {
  return `<div class="where">
    <label for="f_where">Where is it?</label>
    <div class="where-box">
      <input id="f_where" type="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="whereList" aria-describedby="whereNote" autocomplete="off" spellcheck="false" placeholder="Street, place or Google Maps link" oninput="whereInput()" onkeydown="whereKey(event)" onfocus="whereFocus()">
      <ul id="whereList" class="where-list" role="listbox" aria-label="Places" hidden></ul>
    </div>
    <div id="whereNote" class="where-note" aria-live="polite"></div>
  </div>`;
}
function whereNote(msg) {
  const el = document.getElementById('whereNote');
  if (el) el.textContent = msg || '';
  if (msg === ROUGH_NOTE) pinDragHint();
}
function whereClose() {
  const list = document.getElementById('whereList'),
    inp = document.getElementById('f_where');
  if (list) {
    list.hidden = true;
    list.innerHTML = '';
  }
  if (inp) {
    inp.setAttribute('aria-expanded', 'false');
    inp.removeAttribute('aria-activedescendant');
  }
  _whereItems = [];
  _whereActive = -1;
}
// Coordinates from a map link or shared text, or null. In this order: the place
// itself in a Google link (!3d!4d); a lat,lng query value (Google q/ll/query,
// Apple ll/q/coordinate); OpenStreetMap's mlat/mlon and #map=zoom/lat/lng; the
// Google view centre (@lat,lng); a geo: link; then plain "21.03, 105.85" or
// 21°02'10"N 105°51'00"E anywhere in the text.
function coordsFromLink(t) {
  let s = String(t || '');
  try {
    s = decodeURIComponent(s.replace(/\+/g, ' '));
  } catch (e) {} // a stray % in shared text
  const ok = (lat, lng) =>
    isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
      ? { lat, lng }
      : null;
  const pats = [
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /[?&](?:q|ll|sll|query|center|destination|daddr|coordinate)=(?:loc:)?\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/,
    /#map=\d+(?:\.\d+)?\/(-?\d+\.\d+)\/(-?\d+\.\d+)/,
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /\bgeo:(-?\d+\.\d+),(-?\d+\.\d+)/,
  ];
  // OpenStreetMap's marker (mlat/mlon) beats its view (#map=)
  const la = s.match(/[?&]mlat=(-?\d+\.\d+)/),
    lo = s.match(/[?&]mlon=(-?\d+\.\d+)/);
  if (la && lo && !/!3d/.test(s)) return ok(+la[1], +lo[1]);
  for (const p of pats) {
    const m = s.match(p);
    if (m) return ok(+m[1], +m[2]);
  }
  // Two decimals only count inside Vietnam, so "12.50, 15.00" isn't a place.
  const plain = s.match(/(?:^|[^\w.\/-])(-?\d{1,2}\.(\d{2,}))\s*,\s*(-?\d{1,3}\.(\d{2,}))(?![\d.])/);
  if (plain && ((plain[2].length > 2 && plain[4].length > 2) || inVietnam(+plain[1], +plain[3])))
    return ok(+plain[1], +plain[3]);
  const dms = s.match(
    /(\d{1,2})°\s*(\d{1,2})['′]\s*(\d{1,2}(?:\.\d+)?)["″]?\s*([NS])[\s,]*(\d{1,3})°\s*(\d{1,2})['′]\s*(\d{1,2}(?:\.\d+)?)["″]?\s*([EW])/i,
  );
  if (dms) {
    const deg = (d, m2, s2, h) => (+d + m2 / 60 + s2 / 3600) * (/[SW]/i.test(h) ? -1 : 1);
    return ok(deg(dms[1], dms[2], dms[3], dms[4]), deg(dms[5], dms[6], dms[7], dms[8]));
  }
  return null;
}
// Google's short links (what the Google Maps app shares) hide the place until
// they're opened. Our server opens them (only these two hosts) and returns the
// full link; nothing is stored. Null when it can't.
function isShortMapLink(u) {
  return /^https?:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/i.test(String(u || '').trim());
}
// { url } with the full link, or { fail }: 'net' when it couldn't be reached (no
// connection, a timeout or a server hiccup), 'refused' when our server turned
// the link down or found nothing behind it. One retry after 'net', none after
// a refusal.
async function unwrapMapLink(u) {
  let r = {};
  for (let attempt = 0; attempt < 2; attempt++) {
    r = await unwrapMapLinkOnce(u);
    if (r.url) return { url: r.url };
    if (!r.retry) return { fail: 'refused' };
  }
  return { fail: 'net' };
}
async function unwrapMapLinkOnce(u) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(SUPABASE_URL + '/functions/v1/unwrap-map-link', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_KEY,
      },
      body: JSON.stringify({ url: String(u).trim() }),
      signal: ctl.signal,
    });
    if (!r.ok) return { retry: r.status >= 500 || r.status === 429 || r.status === 401 };
    const j = await r.json();
    return { url: typeof j.url === 'string' && /^https:\/\//.test(j.url) ? j.url : null };
  } catch (e) {
    return { retry: true };
  } finally {
    clearTimeout(timer);
  }
}
// What a share or a pasted link says about a place: coordinates if it has them,
// the short link to open if not, and a name and address from the text.
// Links from Google Maps (full or short), Apple Maps and OpenStreetMap.
const MAP_LINK_RE =
  /^https?:\/\/([a-z.]*google\.[a-z.]+\/maps|maps\.google\.|maps\.apple\.com|[a-z.]*openstreetmap\.org|maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/i;
// True when the text holds a map link (or a geo: link) anywhere in it.
function hasMapLink(t) {
  const s = String(t || '');
  return (s.match(/https?:\/\/[^\s<>"']+/g) || []).some((l) => MAP_LINK_RE.test(l)) || /\bgeo:-?\d/i.test(s);
}
function placeFromShare(title, text, url) {
  const all = [title, text, url].filter(Boolean).join('\n');
  const links = all.match(/https?:\/\/[^\s<>"']+/g) || [];
  const out = { coords: null, shortLink: '', name: '', addr: '', query: '', mapLink: false };
  out.coords = coordsFromLink(all);
  out.shortLink = links.find(isShortMapLink) || '';
  const dec = (x) => {
    try {
      return decodeURIComponent(x.replace(/\+/g, ' ')).trim();
    } catch (e) {
      return x.trim();
    }
  };
  let slug = ''; // the name in a Google place link, often without accents
  for (const l of links) {
    if (MAP_LINK_RE.test(l)) out.mapLink = true;
    const place = l.match(/\/maps\/place\/([^/@?#]+)/);
    if (place && !slug) slug = dec(place[1]);
    const q = l.match(/[?&](?:q|query|address|name)=([^&#]+)/);
    if (q && !out.query && !coordsFromLink(dec(q[1]))) out.query = dec(q[1]);
  }
  // Lines of text, without links, ratings, "Dropped pin" and bare coordinates
  const lines = [title, text]
    .filter(Boolean)
    .join('\n')
    .replace(/https?:\/\/[^\s<>"']+/g, '\n')
    .split(/\n+/)
    .map((x) => x.trim().replace(/^[\s,·•-]+|[\s,·•-]+$/g, ''))
    .filter(
      (x) =>
        x &&
        !/★|☆|^\d(?:[.,]\d)?\s*\(|^\(\d/.test(x) &&
        !/^(dropped pin|ghim đã thả|vị trí đã ghim|shared location|google maps)$/i.test(x) &&
        !coordsFromLink(x),
    )
    .filter((x, i, a) => a.indexOf(x) === i);
  const streety = /^(\d|số\s|phố\s|đường\s|ngõ\s|ngách\s|hẻm\s|kiệt\s)/i;
  if (lines.length >= 2) {
    if (streety.test(lines[0])) out.addr = lines[0];
    else {
      out.name = out.name || lines[0];
      out.addr = lines[1];
    }
  } else if (lines.length === 1) {
    const parts = lines[0].split(',').map((x) => x.trim());
    if (streety.test(parts[0]) || parts.length === 1) {
      if (parts.length === 1 && !streety.test(parts[0])) out.name = out.name || parts[0];
      else out.addr = lines[0];
    } else {
      out.name = out.name || parts[0];
      out.addr = parts.slice(1).join(', ');
    }
  }
  // A Google place link without coordinates still names the place:
  // /maps/place/<Name>,<Address>/. The name is before the first comma.
  const comma = slug.indexOf(',');
  if (comma > 0) {
    if (!out.name) out.name = slug.slice(0, comma).trim();
    if (!out.addr) out.addr = slug.slice(comma + 1).trim();
  } else if (!out.name) out.name = slug;
  out.placeLink = !!slug;
  // "…, Hà Nội 100000, Vietnam" reads better without the postcode and country;
  // addrFull keeps the postcode, for the first search.
  out.addrFull = out.addr.replace(/,?\s*(Vietnam|Việt Nam|Viet Nam)\s*$/i, '').trim().slice(0, 200);
  out.addr = out.addrFull.replace(/\s+\d{5,6}\s*$/, '').trim();
  out.name = out.name.slice(0, 80);
  if (!out.query) out.query = [out.name, out.addr].filter(Boolean).join(', ');
  return out;
}
/* ── A MAP LINK'S PLACE ──
   One reader for every place a link can be pasted or shared: Search, Share to
   Bác Hơi and Add a spot's "Where is it?", so the same link gives the same place
   everywhere. sh is { title, text, url } (a paste is all text). still() says if
   the answer is still wanted; null when it isn't. Otherwise it returns one of:
     { at: { lat, lng }, name, addr, info }  the place (it may be outside Vietnam)
     { noPos: true, info, openFail }         a name and address, no position:
                                             see spotMatches and addrPlace
     { fail: 'net' }                         couldn't be opened: worth trying again
     { fail: 'none' }                        no place in it, or our server refused it
   Most links the Google Maps app shares have no position, only the name and
   address. */
const LINK_OPENING = 'Opening the link…';
const LINK_NET_MSG = "We couldn't open that link. Check your connection and try again.";
const LINK_NONE_MSG = "We couldn't find a place in that link. Try typing the name or address.";
const LINK_PIN_NOTE = 'Pin placed from the link. Drag it if it needs adjusting.';
const ROUGH_NOTE = 'We found the street, not the exact door. Drag the pin to the right place.';
async function linkPlace(sh, still) {
  const info = placeFromShare(sh.title, sh.text, sh.url);
  let c = info.coords;
  let fail = '';
  if (!c && info.shortLink) {
    const r = await unwrapMapLink(info.shortLink);
    if (!still()) return null;
    if (r.url) {
      const more = placeFromShare('', '', r.url);
      c = more.coords;
      if (!info.name) info.name = more.name;
      if (!info.addr) [info.addr, info.addrFull] = [more.addr, more.addrFull];
      info.mapLink = true;
    } else fail = r.fail === 'net' ? 'net' : 'none';
  }
  if (c) return { at: c, name: info.name, addr: info.addr, info };
  // No position: the name and address are still worth a look, but only for a
  // link from a map or text with an address ("Check this out" is not a place).
  if (info.addr || (info.name && info.mapLink && !fail))
    return { noPos: true, info: { name: info.name, addr: info.addr, addrFull: info.addrFull }, openFail: fail };
  return { fail: fail || 'none' };
}

// "Where is it?": the link's place, or for a link with no
// position, where its address is (addrPlace). info comes along for the form.
async function linkPin(sh, still, say) {
  const r = await linkPlace(sh, still);
  if (!r || !r.noPos) return r;
  const a = await addrPlace(r.info, still, say);
  if (!a) return null;
  if (a.fail) return { fail: a.fail === 'net' || r.openFail === 'net' ? 'net' : 'none', info: r.info };
  return { ...a, info: r.info };
}

/* ── A LINK WITH NO POSITION ──
   Words are compared with searchFold: accents, đ and capitals don't count. */
// The words of a place name that tell it apart: without "nhà hàng", "quán",
// "bia hơi", "Hà Nội" and the like, which so many names share.
const NAME_NOISE = new RegExp(
  '(^| )(' +
    ['nha hang', 'quan an', 'quan nhau', 'quan', 'bia hoi', 'bia tuoi', 'bia', 'ha noi', 'hanoi', 'hn', 'beer', 'bar', 'pub', 'restaurant', 'cafe', 'ca phe', 'tiem', 'nha', 'the'].join('|') +
    ')(?= |$)',
  'g',
);
function nameCore(t) {
  return searchFold(t).replace(NAME_NOISE, ' ').replace(NAME_NOISE, ' ').split(' ').filter(Boolean);
}
// "Đường Lạc Long Quân", "P. Lạc Long Quân" and "Lạc Long Quân Road" all give "lac long quan".
function streetKey(t) {
  return searchFold(t)
    .replace(/^(duong|pho|dai lo|d|p)\s+/, '')
    .replace(/\s+(street|road|avenue|st|rd)$/, '')
    .trim();
}
// "Quận Tây Hồ", "Tây Hồ District" and "Tây Hồ" all give "tay ho".
function areaCore(t) {
  return searchFold(t)
    .replace(/^(quan|huyen|phuong|xa|thi xa|thi tran|thanh pho|tp|q|p)\s+/, '')
    .replace(/\s+(ward|district|commune|town)$/, '')
    .trim();
}
// "451 Đ. Lạc Long Quân, Tây Hồ, Hà Nội 100000": the house number (451), the
// street (Lạc Long Quân) and the areas after it (Tây Hồ; the city is last).
function addrParts(addr) {
  const parts = String(addr || '')
    .replace(/,?\s*(Vietnam|Việt Nam|Viet Nam)\s*$/i, '')
    .replace(/\s+\d{5,6}\s*$/, '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (!parts.length) return null;
  const m = parts[0].replace(/^(số|so)\s+/i, '').match(/^(\d+[a-z]?(?:[/-]\d+[a-z]?)*)\s+(.+)$/i);
  const raw = (m ? m[2] : parts[0]).trim();
  const street = raw.replace(/^(đ\.|p\.|đường|phố|đại lộ)\s*/i, '').trim();
  const rest = parts.slice(1);
  const areas = rest.slice(0, -1);
  return {
    num: m ? m[1] : '',
    street,
    // For searching: "Đ." and "P." written out, as the map data has them.
    streetQ: raw.replace(/^đ\.\s*/i, 'Đường ').replace(/^p\.\s*/i, 'Phố '),
    key: streetKey(street),
    areas,
    areaKeys: areas.map(areaCore).filter(Boolean),
    city: rest.length ? rest[rest.length - 1] : '',
  };
}
function areasMeet(keys, list) {
  return list.some((x) => keys.includes(areaCore(x)));
}
// Spots that may be the link's place, best first (at most 4). The names have to
// agree (one name's telling words all in the other's); with a single word in
// common the street or area must agree too. A name of only general words
// ("Bia Hơi Hà Nội") is matched on the street and house number instead.
// Many places share names, so these are only ever offered, never opened.
function spotMatches(info) {
  const core = nameCore(info.name);
  const a = addrParts(info.addrFull || info.addr) || { num: '', key: '', areaKeys: [] };
  const out = [];
  spots.forEach((s) => {
    if (s.status === 'perm_closed') return;
    const addr = ' ' + searchFold(s.address || '') + ' ';
    const streetHit = !!a.key && addr.includes(' ' + a.key + ' ');
    const areaHit =
      !!a.areaKeys.length &&
      (a.areaKeys.includes(areaCore(s.district)) || a.areaKeys.some((k) => addr.includes(' ' + k + ' ')));
    let score = 0;
    if (core.length) {
      [s.name, s.nickname].filter(Boolean).forEach((n) => {
        const sc = nameCore(n);
        const shared = core.filter((w) => sc.includes(w)).length;
        if (!sc.length || (shared < core.length && shared < sc.length)) return;
        const same = shared === core.length && shared === sc.length;
        if (same || shared >= 2 || streetHit || areaHit) score = Math.max(score, same ? 2 : 1);
      });
      if (!score) return;
      score += (streetHit ? 4 : 0) + (areaHit ? 2 : 0);
    } else {
      if (!(streetHit && a.num && addr.includes(' ' + searchFold(a.num) + ' '))) return;
      score = 5;
    }
    out.push({ s, score });
  });
  return out
    .sort((x, y) => y.score - x.score)
    .slice(0, 4)
    .map((x) => x.s);
}
// Where a link's address is, from Photon. Only a house with that number on that
// street, or the street itself, counts: never a bus stop, crossing or shop that
// happens to be near. Returns null when no longer wanted (still()), else one of:
//   { at, exact: true }   the house number on the street
//   { at, rough: true }   the street in the right area, at the nearest number
//                         found on it (streetPick)
//   { streets: [...] }    the street in several areas, and the link can't say which
//   { fail: 'none' | 'net' }
async function addrPlace(info, still, say) {
  const a = addrParts(info.addrFull || info.addr);
  if (!a || !a.key) return { fail: 'none' };
  if (!navigator.onLine) return { fail: 'net' };
  if (say) say('Looking up the address…');
  const tail = a.areas.concat(a.city ? [a.city] : []).join(', ');
  const qs = [
    a.num ? a.num + ' ' + a.streetQ + (tail ? ', ' + tail : '') : '',
    a.streetQ + (tail ? ', ' + tail : ''),
    a.city ? a.streetQ + ', ' + a.city : '',
  ].filter((q, i, arr) => q && arr.indexOf(q) === i);
  const c = placesBias();
  const hn = searchFold(a.num).replace(/ /g, '');
  const inArea = (it) => !a.areaKeys.length || !it.areas.length || areasMeet(a.areaKeys, it.areas);
  const items = [];
  let failed = false,
    answered = false;
  for (const q of qs) {
    // The street already found in the link's area: no need to look city-wide.
    if (q === qs[2] && streetSpots(items, a).some((it) => a.areaKeys.length && areasMeet(a.areaKeys, it.areas))) break;
    try {
      const got = await photonPlaces(q, c, null, true);
      answered = true;
      got.forEach((it) => {
        if (!items.some((x) => x.lat === it.lat && x.lng === it.lng)) items.push(it);
      });
    } catch (e) {
      failed = true;
    }
    if (!still()) return null;
    const door =
      hn &&
      items.find(
        (it) => it.hn && searchFold(it.hn).replace(/ /g, '') === hn && streetKey(it.road) === a.key && inArea(it),
      );
    if (door) return { at: { lat: door.lat, lng: door.lng }, exact: true };
  }
  const onStreet = streetSpots(items, a);
  if (!onStreet.length) return { fail: failed && !answered ? 'net' : 'none' };
  let pool = a.areaKeys.length ? onStreet.filter((it) => areasMeet(a.areaKeys, it.areas)) : [];
  if (!pool.length) {
    // The link's area doesn't settle it: one street per area, and a question
    // when there is more than one.
    const groups = new Map();
    onStreet.forEach((it) => {
      const k = areaCore(it.area) || '?';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    });
    if (groups.size > 1)
      return {
        streets: [...groups.values()].map((g) => {
          const p = streetPick(g, a.num);
          const named = g.find((it) => it.kind === 'street') || g[0];
          return {
            lat: p.lat,
            lng: p.lng,
            title: named.nm && named.kind === 'street' ? named.nm : a.streetQ,
            sub: [named.area, named.city].filter(Boolean).join(', '),
          };
        }),
      };
    pool = onStreet;
  }
  const p = streetPick(pool, a.num);
  return { at: { lat: p.lat, lng: p.lng }, rough: true };
}
// What Photon found on the link's street: the street itself, houses with a
// number on it, and its lanes, which are named after the number where they
// leave it ("Ngõ 447 Đường Lạc Long Quân" starts at no. 447). Each has num (the
// house or lane number, NaN for the street) and side (true for a lane off a lane).
function streetSpots(items, a) {
  const out = [];
  items.forEach((it) => {
    if (it.street && streetKey(it.nm) === a.key) return out.push({ ...it, num: NaN, kind: 'street' });
    if (it.hn && streetKey(it.road) === a.key) return out.push({ ...it, num: parseInt(it.hn, 10), kind: 'house' });
    const lane = it.street && searchFold(it.nm).match(/^(ngo|ngach|hem|kiet) (\d+)[a-z]?((?: \d+[a-z]?)*) (\D.*)$/);
    if (lane && streetKey(lane[4]) === a.key)
      out.push({ ...it, num: parseInt(lane[2], 10), kind: 'lane', side: !!lane[3] });
  });
  return out;
}
// The best guess on the street for house number num. Odd and even numbers are
// on opposite sides and can drift far apart, so the same side comes first; then
// the nearest number (a house before a lane, a lane before a lane off it). With
// no number to go by, the result nearest the middle of them all.
function streetPick(list, num) {
  const n = parseInt(num, 10);
  let numbered = list.filter((it) => !isNaN(it.num));
  if (!isNaN(n) && numbered.length) {
    const side = numbered.filter((it) => it.num % 2 === n % 2);
    if (side.length) numbered = side;
    const cost = (it) => Math.abs(it.num - n) + (it.kind === 'lane' ? 0.25 : 0) + (it.side ? 0.25 : 0);
    return numbered.reduce((b, it) => (cost(it) < cost(b) ? it : b));
  }
  const lat = list.reduce((t, it) => t + it.lat, 0) / list.length,
    lng = list.reduce((t, it) => t + it.lng, 0) / list.length;
  return list.reduce((b, it) => (dist(lat, lng, it.lat, it.lng) < dist(lat, lng, b.lat, b.lng) ? it : b));
}
// A pin on the street only: the first Confirm or Submit without moving it asks
// "Is the pin at the door?" first.
function roughPinSet(lat, lng) {
  window._roughPin = { lat, lng };
}
function roughPinHere(lat, lng) {
  const r = window._roughPin;
  return !!r && Math.abs(r.lat - lat) < 2e-5 && Math.abs(r.lng - lng) < 2e-5;
}
function roughPinAsk(then) {
  window._roughThen = then;
  modal(
    '<h2 style="margin:0 0 8px">Is the pin at the door?</h2>' +
      '<p style="font-size:14px;line-height:1.5;margin:0 0 14px">We only found the street, so the pin may be some way from the place. Drag it to the door if it isn’t there.</p>' +
      '<button class="btn-gold" style="width:100%" onclick="roughPinMove()">Move the pin</button>' +
      '<button class="btn-line" style="width:100%;margin-top:8px" onclick="roughPinYes()">Yes, it’s right</button>',
  );
}
function roughPinYes() {
  window._roughPin = null;
  closeModal();
  const then = window._roughThen;
  window._roughThen = null;
  if (then) then();
}
function roughPinMove() {
  window._roughThen = null;
  closeModal();
  if (!tmpMarker) return;
  if (isPhoneLayout() && document.getElementById('addSpotForm')) return addMovePin();
  map.setView(tmpMarker.getLatLng(), Math.max(map.getZoom(), 17));
  pinDragHint();
}
// A note with "Try again" after it, for a link that couldn't be opened.
function linkNote(el, msg, retry) {
  if (!el) return;
  el.textContent = msg || '';
  if (!retry) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'link-retry';
  b.textContent = 'Try again';
  b.addEventListener('click', retry);
  el.append(' ', b);
}
function inVietnam(lat, lng) {
  return lat > 8 && lat < 23.5 && lng > 102 && lng < 110;
}
function whereInput() {
  const inp = document.getElementById('f_where');
  const q = (inp.value || '').trim();
  clearTimeout(_whereTimer);
  if (_whereCtl) _whereCtl.abort();
  _whereEmpty = false;
  _whereLink = false;
  _wherePicked = false;
  whereNote('');
  if (hasMapLink(q) || /^https?:\/\//i.test(q)) {
    whereClose();
    whereLink(q);
    return;
  }
  const c = coordsFromLink(q);
  if (c) {
    whereClose();
    if (!inVietnam(c.lat, c.lng)) {
      whereNote(VN_ONLY_MSG);
      return;
    }
    wherePickPoint(c.lat, c.lng, '');
    whereNote(LINK_PIN_NOTE);
    return;
  }
  if (q.length < 3) {
    whereClose();
    return;
  }
  _whereTimer = setTimeout(() => wherePhoton(q), 300);
}
// A pasted link (linkPin): the pin at its place, its house number or its street
// ("Which street?" when that's in several areas). The name and address go in
// when those fields are still empty.
async function whereLink(q) {
  const still = () => (document.getElementById('f_where') || {}).value?.trim() === q;
  whereNote(LINK_OPENING);
  const r = await linkPin({ text: q }, still, whereNote);
  if (!r) return;
  if (r.at && !inVietnam(r.at.lat, r.at.lng)) return whereNote(VN_ONLY_MSG);
  if (r.info) whereFillFromLink(r.info);
  if (r.fail === 'net') return linkNote(document.getElementById('whereNote'), LINK_NET_MSG, whereInput);
  if (r.fail) return whereNote(LINK_NONE_MSG);
  if (r.streets) {
    _whereQuery = '';
    _whereLink = true;
    return whereShow(r.streets);
  }
  if (r.rough) roughPinSet(r.at.lat, r.at.lng);
  wherePickPoint(r.at.lat, r.at.lng);
  _wherePicked = true;
  whereNote(r.rough ? ROUGH_NOTE : LINK_PIN_NOTE);
}
function whereFillFromLink(info) {
  const nm = document.getElementById('f_name');
  if (nm && !nm.value.trim() && info.name) {
    nm.value = info.name;
    checkNickField();
  }
  // Before the pin moves, so the address lookup leaves the link's address alone.
  const ad = document.getElementById('f_addr');
  if (ad && info.addr && (!ad.value.trim() || ad.value === _autoAddr)) ad.value = info.addr;
  saveAddDraft();
}
function whereLabel(p) {
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  const title = p.name || street || p.city || '';
  const sub = [p.name && street !== p.name ? street : '', p.district || p.locality || p.suburb, p.city || p.state]
    .filter(Boolean)
    .filter((x, i, a) => a.indexOf(x) === i && x !== title)
    .join(', ');
  return { title, sub };
}
const HIGHWAY_POINTS = new Set(['bus_stop', 'platform', 'crossing', 'traffic_signals', 'stop', 'give_way', 'street_lamp', 'turning_circle', 'elevator', 'speed_camera', 'milestone']);
// Bars, pubs, beer gardens, restaurants and cafes: in Search these may be places
// to add, so they're listed apart from streets and areas ("Not on Bác Hơi yet").
const VENUE_TYPES = new Set(['bar', 'pub', 'biergarten', 'restaurant', 'cafe']);
// Places in Vietnam from Photon, near `c` (the map, or Hanoi). Results are cached,
// so the Search tab and "Where is it?" share one lookup for the same words.
// many: up to 40 results instead of 6, for a link's address (addrPlace).
async function photonPlaces(q, c, signal, many) {
  const key = q.toLowerCase() + '|' + c.lat.toFixed(1) + ',' + c.lng.toFixed(1) + (many ? '|many' : '');
  const hit = _whereCache.get(key);
  if (hit) return hit;
  const url =
    'https://photon.komoot.io/api/?q=' +
    encodeURIComponent(q) +
    (many ? '&limit=40&lat=' : '&limit=8&lat=') +
    c.lat.toFixed(4) +
    '&lon=' +
    c.lng.toFixed(4) +
    '&bbox=' +
    VN_BBOX;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  const items = (j.features || [])
    .filter((f) => (f.properties || {}).countrycode === 'VN')
    .slice(0, many ? 40 : 6)
    .map((f) => {
      const p = f.properties;
      const [lng, lat] = f.geometry.coordinates;
      // A road, not a bus stop or crossing (those are "highway" points in OSM).
      const street =
        !p.housenumber &&
        (p.type === 'street' || (p.osm_key === 'highway' && !HIGHWAY_POINTS.has(p.osm_value)));
      const area =
        !street &&
        !p.housenumber &&
        (['city', 'district', 'locality', 'county', 'state'].includes(p.type) || p.osm_key === 'place' || p.osm_key === 'boundary');
      // hn, road, nm and the areas are for a link's address (addrPlace).
      const areas = [p.district, p.county, p.locality, p.suburb, p.city, p.state].filter(Boolean);
      return {
        lat,
        lng,
        ...whereLabel(p),
        street,
        kind: street ? 'street' : area ? 'area' : 'place',
        venue: p.osm_key === 'amenity' && VENUE_TYPES.has(p.osm_value),
        hn: p.housenumber || '',
        road: p.street || '',
        nm: p.name || '',
        area: p.district || p.county || p.locality || p.suburb || '',
        city: p.city || p.state || '',
        areas,
      };
    });
  _whereCache.set(key, items);
  return items;
}
async function wherePhoton(q) {
  if (!navigator.onLine) {
    whereClose();
    whereNote('Search needs an internet connection.');
    return;
  }
  let items;
  _whereCtl = new AbortController();
  try {
    items = await photonPlaces(q, map.getCenter(), _whereCtl.signal);
  } catch (e) {
    if (e.name === 'AbortError') return;
    whereClose();
    whereNote(navigator.onLine ? "Search isn't working right now. Try again, or drag the pin." : 'Search needs an internet connection.');
    return;
  }
  if ((document.getElementById('f_where') || {}).value?.trim() !== q) return;
  _whereQuery = q;
  if (!items.length) {
    whereClose();
    _whereEmpty = true;
    whereNote('No matches yet. Press Enter to search more widely.');
    return;
  }
  whereShow(items);
}
function whereShow(items) {
  const list = document.getElementById('whereList'),
    inp = document.getElementById('f_where');
  if (!list || !inp) return;
  _whereItems = items;
  _whereActive = -1;
  list.innerHTML =
    (_whereLink ? '<li class="where-ask" role="presentation">Which street?</li>' : '') +
    items
    .map(
      (it, i) =>
        `<li id="where_${i}" role="option" aria-selected="false" class="where-item" onmousedown="event.preventDefault()" onclick="wherePick(${i})"><b>${esc(it.title)}</b>${it.sub ? `<span>${esc(it.sub)}</span>` : ''}</li>`,
    )
    .join('') +
    '<li class="where-credit" role="presentation">© OpenStreetMap contributors</li>';
  list.hidden = false;
  inp.setAttribute('aria-expanded', 'true');
  whereNote(
    (_whereLink ? 'Which street? ' : '') +
      items.length + ' place' + (items.length === 1 ? '' : 's') + ' found. Use the arrow keys to choose.',
  );
}
function whereKey(e) {
  const n = _whereItems.length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!n) return;
    e.preventDefault();
    _whereActive = (_whereActive + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
    document.querySelectorAll('#whereList .where-item').forEach((li, i) => {
      li.classList.toggle('on', i === _whereActive);
      li.setAttribute('aria-selected', i === _whereActive ? 'true' : 'false');
    });
    document.getElementById('f_where').setAttribute('aria-activedescendant', 'where_' + _whereActive);
  } else if (e.key === 'Enter') {
    e.preventDefault(); // never submit the spot form from here
    if (n) wherePick(_whereActive >= 0 ? _whereActive : 0);
    else if (_whereEmpty) whereNominatim(_whereQuery);
  } else if (e.key === 'Escape') {
    if (n) {
      e.preventDefault();
      e.stopPropagation(); // only the list closes, not the sheet
      whereClose();
    }
  }
}
// The box holds the address the pin gave: tapping in selects it, so typing replaces it.
function whereFocus() {
  const inp = document.getElementById('f_where');
  if (inp && inp.value && inp.value === _autoWhere) inp.select();
}
// Nominatim, for one wider search on Enter (never as you type: its rules).
async function nominatimPlaces(q, c) {
  const r = await fetch(
    'https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=vn&accept-language=vi&q=' +
      encodeURIComponent(q) +
      '&viewbox=' +
      (c.lng - 0.3).toFixed(3) + ',' + (c.lat + 0.3).toFixed(3) + ',' + (c.lng + 0.3).toFixed(3) + ',' + (c.lat - 0.3).toFixed(3),
  );
  const j = await r.json();
  return (j || []).map((x) => {
    const a = x.address || {};
    const street = [a.house_number, a.road].filter(Boolean).join(' ');
    const title = x.name || street || x.display_name.split(',')[0];
    return {
      lat: +x.lat,
      lng: +x.lon,
      title,
      sub: [street !== title ? street : '', a.suburb || a.city_district, a.city || a.state].filter(Boolean).join(', '),
      street: !a.house_number && x.class === 'highway',
      kind: !a.house_number && x.class === 'highway' ? 'street' : x.class === 'place' || x.class === 'boundary' ? 'area' : 'place',
      venue: x.class === 'amenity' && VENUE_TYPES.has(x.type),
      hn: a.house_number || '',
      road: a.road || '',
      nm: x.name || '',
      area: a.suburb || a.city_district || a.quarter || '',
      city: a.city || a.state || '',
    };
  });
}
// One search on Enter, only after Photon found nothing.
async function whereNominatim(q) {
  if (!q) return;
  if (!navigator.onLine) return whereNote('Search needs an internet connection.');
  _whereEmpty = false;
  whereNote('Searching…');
  try {
    const items = await nominatimPlaces(q, map.getCenter());
    if (!items.length) {
      whereNote('No places found. Try a street name, or drag the pin to the spot.');
      return;
    }
    whereShow(items);
  } catch (e) {
    whereNote("Search isn't working right now. Try again, or drag the pin.");
  }
}
function wherePick(i) {
  const it = _whereItems[i];
  if (!it) return;
  const typedNumber = /(^|\s)\d+[a-z]?(\s|\/|$)/i.test(_whereQuery);
  document.getElementById('f_where').value = it.title + (it.sub ? ', ' + it.sub : '');
  whereClose();
  if (_whereLink) roughPinSet(it.lat, it.lng); // a link's street: only roughly the door
  wherePickPoint(it.lat, it.lng);
  _wherePicked = true;
  whereNote(
    _whereLink
      ? ROUGH_NOTE
      : it.street && typedNumber
        ? 'We found the street, not the number. Drag the pin to the exact spot.'
        : 'Pin moved. Drag it if it needs adjusting.',
  );
  _whereLink = false;
}
// The pin to a search result or a link's place. The map flies there (jumps
// with Animations off), keeping the pin above the sheet on phones.
function wherePickPoint(lat, lng) {
  placeAddPin(lat, lng);
  addFocus(lat, lng, Math.max(map.getZoom(), 17), true);
  _wherePicking = true;
  addPinMoved(lat, lng);
  _wherePicking = false;
}
/* ── SHARE TO BÁC HƠI ──
   Installed on Android, Bác Hơi appears in the Share menu (share_target in
   manifest.json), which opens /?share_title=…&share_text=…&share_url=…
   (/?share&title=…&text=…&url=… also works, for testing). The place is read from
   the link or text; a spot within about 50 m opens, otherwise Add a spot opens
   with the pin and the name and address filled in. The share waits in
   localStorage (for up to 2 hours) through the age check and signing in. */
const SHARE_KEY = 'bhShare';
const SHARE_MAX_AGE = 2 * 3600 * 1000;
function shareFromUrl() {
  const p = new URLSearchParams(location.search);
  const flag = p.has('share');
  const get = (k) => p.get('share_' + k) || (flag ? p.get(k) : '') || '';
  if (!flag && !['title', 'text', 'url'].some((k) => p.has('share_' + k))) return false;
  const raw = { title: get('title'), text: get('text'), url: get('url'), t: Date.now() };
  ['share', 'share_title', 'share_text', 'share_url'].forEach((k) => p.delete(k));
  if (flag) ['title', 'text', 'url'].forEach((k) => p.delete(k));
  const q = p.toString();
  history.replaceState(history.state, '', location.pathname + (q ? '?' + q : '') + location.hash);
  shareSave(raw);
  return true;
}
function shareSave(v) {
  try {
    localStorage.setItem(SHARE_KEY, JSON.stringify(v));
  } catch (e) {}
}
function shareGet() {
  try {
    const v = JSON.parse(localStorage.getItem(SHARE_KEY) || 'null');
    if (v && Date.now() - v.t < SHARE_MAX_AGE) return v;
  } catch (e) {}
  shareClear();
  return null;
}
function shareClear() {
  try {
    localStorage.removeItem(SHARE_KEY);
  } catch (e) {}
}
function shareSay(msg) {
  modal(
    '<p style="font-size:15px;line-height:1.5;margin:0 0 14px">' +
      esc(msg) +
      '</p><button class="btn-gold" style="width:100%" onclick="closeModal()">OK</button>',
  );
}
// "Finding…" while a link is worked out. The answer is wanted only while it shows.
function shareFinding(text) {
  modal(
    '<p id="linkFinding" style="font-size:15px;margin:4px 0;display:flex;gap:8px;align-items:center">' +
      ic('wait', 'ic-spin') +
      ' ' +
      esc(text) +
      '</p>',
  );
}
function findingOpen() {
  return !!document.getElementById('linkFinding');
}
async function shareRun() {
  const sh = shareGet();
  if (!sh) return;
  if (sh.lat != null) return shareGo(sh); // already found, e.g. back from signing in
  shareFinding(sh.newPlace ? 'Finding the address…' : 'Finding the shared place…');
  const still = () => !!shareGet() && findingOpen();
  // Back from signing in with a place that has no position: on to its address.
  if (sh.newPlace && sh.info) {
    const res = await shareNew(sh, still, () => {});
    if (res) shareNothing(res.pl, res.fail);
    return;
  }
  const r = await linkPlace(sh, still); // null: cancelled meanwhile
  if (!r) return;
  if (r.fail === 'net') {
    // Kept, so Try again doesn't need the share again.
    modal(
      '<p style="font-size:15px;line-height:1.5;margin:0 0 14px">' +
        esc(LINK_NET_MSG) +
        '</p><button class="btn-gold" style="width:100%" onclick="closeModal();shareRun()">Try again</button>' +
        '<button class="btn-line" style="width:100%;margin-top:8px" onclick="shareCancel()">Not now</button>',
    );
    return;
  }
  if (r.fail) {
    shareClear();
    return shareSay(LINK_NONE_MSG);
  }
  const res = await shareFound(sh, r, still, () => {});
  if (res) shareNothing(res.pl, res.fail);
}
/* What linkPlace found, opened, for Search and Share. ready() runs just before
   anything opens (Search empties its box). A link with no position goes:
   1. already on Bác Hơi? "Is it one of these?" (spotMatches), never assumed;
   2. signed out: "Add this place to Bác Hơi?", kept through signing in;
   3. signed in: Add a spot at the house number, or on the street with the pin
      to check (addrPlace).
   Returns { fail, pl } when its address couldn't be found, for the caller to
   say so with "Drop a pin myself"; null when no longer wanted (still()). */
async function shareFound(sh, r, still, ready) {
  if (r.at) {
    ready();
    return void shareGo({ ...sh, lat: r.at.lat, lng: r.at.lng, name: r.name, addr: r.addr });
  }
  const pl = { ...sh, name: r.info.name, addr: r.info.addr, info: r.info, openFail: r.openFail || '' };
  const match = spotMatches(r.info);
  if (match.length) {
    ready();
    return void shareWhich(pl, match);
  }
  return shareNew(pl, still, ready);
}
async function shareNew(pl, still, ready) {
  pl = { ...pl, newPlace: true };
  if (!cur) {
    ready();
    return void shareSignIn(pl);
  }
  const a = await addrPlace(pl.info, still);
  if (!a) return null;
  if (a.fail) return { fail: a.fail === 'net' || pl.openFail === 'net' ? 'net' : 'none', pl };
  ready();
  if (a.streets) return void shareStreets(pl, a.streets);
  shareGo({ ...pl, lat: a.at.lat, lng: a.at.lng, rough: !!a.rough, checked: true });
}
// Spots that may be the link's place: one opens, or "No, it's a new place".
function shareWhich(pl, list) {
  window._shareWhich = { pl, ids: list.map((s) => s.id) };
  modal(
    '<h2 style="margin:0 0 4px">Is it one of these?</h2>' +
      '<p style="font-size:13px;color:var(--muted);margin:0 0 12px">' +
      esc([pl.name, pl.addr].filter(Boolean).join(', ')) +
      '</p><div class="share-choices">' +
      list
        .map((s, i) => {
          const sub = [s.nickname && s.name !== spotTitle(s) ? s.name : '', s.address].filter(Boolean).join(' · ');
          return `<button type="button" class="share-choice" onclick="shareWhichPick(${i})"><b>${esc(spotTitle(s))}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</button>`;
        })
        .join('') +
      '</div><button class="btn-line" style="width:100%;margin-top:10px" onclick="shareWhichNew()">No, it’s a new place</button>',
  );
}
function shareWhichPick(i) {
  const w = window._shareWhich;
  const s = w && byId(w.ids[i]);
  if (!s) return;
  window._shareWhich = null;
  shareClear();
  closeModal();
  map.setView([s.lat, s.lng], 17);
  showDetail(s.id);
}
async function shareWhichNew() {
  const w = window._shareWhich;
  if (!w) return;
  window._shareWhich = null;
  if (cur) shareFinding('Finding the address…');
  const res = await shareNew(w.pl, findingOpen, () => {});
  if (res) shareNothing(res.pl, res.fail);
}
// The link's street is in more than one area and the link can't say which.
function shareStreets(pl, streets) {
  window._shareStreets = { pl, streets };
  modal(
    '<h2 style="margin:0 0 4px">Which street?</h2>' +
      '<p style="font-size:13px;color:var(--muted);margin:0 0 12px">' +
      esc([pl.name, pl.addr].filter(Boolean).join(', ')) +
      '</p><div class="share-choices">' +
      streets
        .map(
          (it, i) =>
            `<button type="button" class="share-choice" onclick="shareStreetPick(${i})"><b>${esc(it.title)}</b>${it.sub ? `<span>${esc(it.sub)}</span>` : ''}</button>`,
        )
        .join('') +
      '</div><button class="btn-line" style="width:100%;margin-top:10px" onclick="shareDropPin(window._shareStreets.pl)">Drop a pin myself</button>' +
      '<p class="where-credit" style="margin:8px 0 0">© OpenStreetMap contributors</p>',
  );
}
function shareStreetPick(i) {
  const w = window._shareStreets;
  const it = w && w.streets[i];
  if (!it) return;
  window._shareStreets = null;
  shareGo({ ...w.pl, lat: it.lat, lng: it.lng, rough: true, checked: true });
}
// The address couldn't be found: the same message as elsewhere, and the place
// can still be added by hand.
function shareNothing(pl, fail) {
  window._shareNothing = pl;
  const net = fail === 'net';
  modal(
    '<p style="font-size:15px;line-height:1.5;margin:0 0 14px">' +
      esc(net ? LINK_NET_MSG : LINK_NONE_MSG) +
      '</p>' +
      (net ? '<button class="btn-gold" style="width:100%;margin-bottom:8px" onclick="shareNothingRetry()">Try again</button>' : '') +
      `<button class="${net ? 'btn-line' : 'btn-gold'}" style="width:100%" onclick="shareDropPin(window._shareNothing)">Drop a pin myself</button>` +
      '<button class="btn-line" style="width:100%;margin-top:8px" onclick="shareCancel()">Not now</button>',
  );
}
async function shareNothingRetry() {
  const pl = window._shareNothing;
  if (!pl) return;
  shareFinding('Finding the address…');
  const res = await shareNew(pl, findingOpen, () => {});
  if (res) shareNothing(res.pl, res.fail);
}
// "Drop a pin myself": Add a spot with the name and address filled in, the pin
// where the map is.
function shareDropPin(pl) {
  if (!pl) return;
  window._shareNothing = window._shareStreets = null;
  shareAddAsk({ name: pl.name, addr: pl.addr });
}
function shareCancel() {
  shareClear();
  window._shareWhich = window._shareStreets = window._shareNothing = null;
  closeModal();
}
function shareGo(pl) {
  if (!inVietnam(pl.lat, pl.lng)) {
    shareClear();
    return shareSay(VN_ONLY_MSG);
  }
  // Already on Bác Hơi: the nearest spot within about 50 m (not one that has
  // closed for good, as a new place may have opened there). Not for a pin found
  // from the address: that was asked already (spotMatches).
  let near = null,
    best = 0.05;
  if (!pl.checked)
    spots.forEach((s) => {
      if (s.status === 'perm_closed') return;
      const d = dist(pl.lat, pl.lng, s.lat, s.lng);
      if (d <= best) {
        best = d;
        near = s;
      }
    });
  if (near) {
    shareClear();
    closeModal();
    map.setView([near.lat, near.lng], 17);
    showDetail(near.id);
    showToast('Already on Bác Hơi');
    return;
  }
  if (!cur) return shareSignIn(pl);
  shareAddAsk(pl);
}
// Signed out: the place waits (in localStorage) through signing in or joining.
function shareSignIn(pl) {
  shareSave(pl);
  try {
    sessionStorage.setItem('bhAfterSignIn', 'share');
  } catch (e) {}
  modal(
    '<h2 style="margin:0 0 8px">Add this place to Bác Hơi?</h2>' +
      '<p style="font-size:14px;line-height:1.5;margin:0 0 14px">' +
      (pl.name ? '<b>' + esc(pl.name) + '</b> isn’t' : 'This place isn’t') +
      ' on the map yet. Create a free account or sign in to add it, and we’ll keep it ready for you.</p>' +
      '<button class="btn-gold" style="width:100%" onclick="closeModal();authModal(true)">Create a free account</button>' +
      '<button class="btn-line" style="width:100%;margin-top:8px" onclick="closeModal();authModal(false)">Sign in</button>' +
      '<button class="btn-line" style="width:100%;margin-top:8px" onclick="shareCancel()">Not now</button>',
  );
}
// Add a spot for the place, after asking about an unfinished one.
function shareAddAsk(pl) {
  shareClear();
  closeModal();
  if (draftGet(addDraftKey())) {
    window._sharePlace = pl;
    modal(
      '<h2 style="margin:0 0 8px">Start a new spot?</h2>' +
        '<p style="font-size:14px;line-height:1.5;margin:0 0 14px">You have a spot you started adding. Replace it with the shared place?</p>' +
        '<button class="btn-gold" style="width:100%" onclick="closeModal();shareAddSpot(window._sharePlace)">Use the shared place</button>' +
        '<button class="btn-line" style="width:100%;margin-top:8px" onclick="closeModal();window._sharePlace=null;startAdd()">Keep my draft</button>',
    );
    return;
  }
  shareAddSpot(pl);
}
// Add a spot at the shared place: the pin there, name and address filled in.
// pl.rough: only the street was found, so the pin is to be checked. With no
// position ("Drop a pin myself") the pin starts where the map is.
function shareAddSpot(pl) {
  if (!pl) return;
  window._sharePlace = null;
  npClear(); // a "Not on Bác Hơi yet" card: Add a spot takes over its pin
  if (cur) draftClear(addDraftKey());
  clearEditPin();
  addPhotoClear(true); // a new place: a photo chosen for the old draft goes
  window._addFormData = { name: pl.name || '', addr: pl.addr || '', where: pl.addr || '' };
  window._addId = null;
  window._pinChecked = false;
  window._roughPin = null;
  // A link pasted in Search leaves its sheet open on phones: it closes first.
  if (isPhoneLayout()) {
    const sb = document.getElementById('sidebar');
    if (sb && sb.classList.contains('open')) {
      closeSidebar();
      navDrop('search');
    }
  }
  if (pl.lat == null) return startAdd();
  if (pl.rough) roughPinSet(pl.lat, pl.lng);
  map.setView([pl.lat, pl.lng], 17, { animate: false });
  addOpen({ lat: pl.lat, lng: pl.lng });
  if (pl.rough) window._pinChecked = true; // the door question (roughPinAsk) covers it
  if (pl.addr) _wherePicked = true;
  whereNote(
    pl.rough
      ? ROUGH_NOTE
      : pl.from === 'map'
        ? 'Pin placed. Drag it if it needs adjusting.'
        : 'Pin placed from the shared link. Drag it if it needs adjusting.',
  );
  saveAddDraft();
}
// Fills the address and place from the pin, but never over what someone typed:
// only when the field is empty or still holds the last auto-filled value.
let _geoSeq = 0,
  _autoAddr = '';
// Address in the app's style from Nominatim's Vietnamese address parts:
// "Trịnh Công Sơn Street, Tây Hồ Ward". "Phố X" is "X Street", "Đường X" is
// "X Road", "Đại lộ X" is "X Avenue"; lanes (Ngõ, Ngách, Hẻm, Kiệt) and generic
// roads ("Đường tỉnh 356", "Quốc lộ 5") stay as they are. Outside Hanoi the city or
// province is added. No house number: the one on the map is often not the sign's.
function viAddress(a) {
  const road = (r) => {
    if (!r) return '';
    const m = r.match(/^(Phố|Đường|Đại lộ)\s+(.+)$/);
    // Only a proper name after the prefix: "Đường tỉnh 356" stays whole.
    if (!m || !/^\p{Lu}/u.test(m[2])) return r;
    return m[2] + ({ Phố: ' Street', Đường: ' Road', 'Đại lộ': ' Avenue' })[m[1]];
  };
  const UNITS = [
    [/^Phường\s+/, ' Ward'],
    [/^Xã\s+/, ' Commune'],
    [/^Thị trấn\s+/, ' Town'],
    [/^Đặc khu\s+/, ' Special Zone'],
  ];
  const unit = (u) => {
    for (const [re, suf] of UNITS) if (re.test(u)) return u.replace(re, '') + suf;
    return '';
  };
  // The ward is whichever part is a ward, commune, town or special zone; a
  // residential group ("Tổ dân phố …") can sit where the ward usually is.
  const ward = [a.suburb, a.city_district, a.quarter, a.village, a.town, a.county]
    .filter(Boolean)
    .map(unit)
    .find(Boolean);
  const cityRaw = a.city || a.state || a.province || '';
  const city = cityRaw.replace(/^(Thành phố|Tỉnh)\s+/, '');
  const inHanoi = areaKey(city).replace(/ /g, '') === 'hanoi';
  return [road(a.road), ward || '', inHanoi ? '' : city]
    .filter(Boolean)
    .filter((x, i, arr) => arr.indexOf(x) === i)
    .join(', ');
}
// Hanoi's 12 urban districts as they were before the 2025 ward reform, simplified
// from OpenStreetMap (© OpenStreetMap contributors, ODbL). Loaded on first need.
// Returns the district the point is in, '' when it's in none of them, or null when
// the boundaries can't be loaded.
let _oldDistricts = null;
async function oldDistrictAt(lat, lng) {
  if (!(await loadDistrictShapes())) return null;
  for (const [name, rings] of Object.entries(_oldDistricts)) {
    if (ringsContain(rings, lat, lng)) return name;
  }
  return '';
}
/* ── VIETNAM ONLY ──
   Bia hơi is Vietnamese, so spots can only be added (or moved) inside Vietnam.
   The country comes from the same Nominatim lookup that fills the address (one
   request, shared). If that lookup fails, a rough box around Vietnam decides, so
   nobody is wrongly blocked. The database refuses a location outside the box. */
const VN_ONLY_MSG = 'Bác Hơi is for bia hơi in Vietnam, so spots can only be added inside Vietnam.';
const _revCache = new Map();
function nominatimReverse(lat, lng) {
  const key = lat.toFixed(5) + ',' + lng.toFixed(5);
  if (!_revCache.has(key)) {
    const p = fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&zoom=18&lat=${lat}&lon=${lng}&accept-language=vi`,
      { signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined },
    ).then((r) => r.json());
    p.catch(() => _revCache.delete(key)); // a failed lookup can be tried again
    _revCache.set(key, p);
  }
  return _revCache.get(key);
}
async function pinInVietnam(lat, lng) {
  try {
    const d = await nominatimReverse(lat, lng);
    const cc = d && d.address && d.address.country_code;
    if (cc) return cc === 'vn';
  } catch (e) {}
  return inVietnam(lat, lng);
}
// The message inside a bar or form, or gone when the pin is fine.
function vnNote(box, ok, before) {
  if (!box) return;
  let n = box.querySelector('.vn-block');
  if (ok) {
    if (n) n.remove();
    return;
  }
  if (!n) {
    n = document.createElement('div');
    n.className = 'vn-block';
    n.setAttribute('role', 'alert');
    n.innerHTML = ic('warning-full') + ' ' + esc(VN_ONLY_MSG);
    box.insertBefore(n, before || null);
  }
}
// The add and edit forms: Save stays off outside Vietnam.
let _vnSeq = 0;
async function formVnCheck(lat, lng) {
  const seq = ++_vnSeq;
  const ok = await pinInVietnam(lat, lng);
  if (seq !== _vnSeq) return;
  vnNote(document.getElementById('f_vn_box'), ok);
  const save = document.getElementById('f_save');
  if (save) save.disabled = !ok;
  // Moving the pin on a phone with the sheet lowered: say it on the map too.
  const bar = document.getElementById('pinConfirmBar');
  if (bar && (window._editPin || adding)) vnNote(bar, ok, bar.querySelector('.pcb-btns'));
}
async function reverseGeocode(lat, lng, force) {
  const el = document.getElementById('f_addr');
  if (!el) return;
  const seq = ++_geoSeq;
  const fillAddr = force || !el.value || el.value === _autoAddr;
  if (fillAddr && !force) el.value = ''; // force keeps the old address if the lookup fails
  el.placeholder = 'Looking up address…';
  try {
    const d = await nominatimReverse(lat, lng);
    if (seq !== _geoSeq) return; // the pin moved again while this was loading
    const a = d.address || {};
    const addr = viAddress(a);
    if (fillAddr && addr) {
      el.value = addr;
      _autoAddr = el.value;
    } else if (force) {
      showToast("Couldn't find an address for that spot.");
    }
    // Add a spot: "Where is it?" shows the address, unless someone typed or
    // picked something there.
    const wh = document.getElementById('f_where');
    if (wh && addr && document.activeElement !== wh && (!wh.value.trim() || wh.value === _autoWhere)) {
      wh.value = addr;
      _autoWhere = addr;
    }
    // Match an urban area, else Outer Hanoi / Outside Hanoi. Nominatim may give the
    // old district ("Quận Tây Hồ") or only a 2025 ward ("Phường Xuân Đỉnh"). With
    // only a ward, the pin's coordinates are matched against the old district
    // boundaries; if those can't load, the names are matched as before, and a Hanoi
    // address that still can't be placed stays unfilled rather than guessing.
    const parts = [a.city_district, a.suburb, a.county, a.town].filter(Boolean);
    const rawDist = parts.join(' ');
    const where = [a.city, a.state, a.province].filter(Boolean).join(' ');
    const inHanoi = areaKey(where).replace(/ /g, '').includes('hanoi');
    const byName = () =>
      URBAN_DISTRICTS.find((d) => areaKey(rawDist).includes(areaKey(d))) ||
      (inHanoi &&
      OUTER_HANOI_DISTRICTS.some((d) => areaKey(rawDist).includes(areaKey(d)))
        ? OUTER_HANOI
        : '');
    {
      let match;
      if (inHanoi && !parts.some((x) => /^(Quận|Huyện|Thị xã)\s/.test(x))) {
        const old = await oldDistrictAt(lat, lng);
        if (seq !== _geoSeq) return;
        if (old === null) match = byName();
        else
          match = old
            ? URBAN_DISTRICTS.find((d) => areaKey(d) === areaKey(old))
            : OUTER_HANOI;
      } else {
        match = byName();
        if (!match && !inHanoi && where) match = OUTSIDE_HANOI;
      }
      // The Place field: the Hanoi area, or the province and nearest known place.
      placeFromPin(lat, lng, a, match, force);
    }
  } catch (e) {
    if (seq !== _geoSeq) return;
    if (force) showToast("Couldn't look up the address. Check your connection.");
    // No address: the nearest known place still gives the province, if it's close.
    placeFromPin(lat, lng, {}, '', force);
  }
  el.placeholder = 'Street or nearby landmark';
  saveAddDraft();
}
map.on('moveend', saveAddDraft);
map.on('click', (e) => {
  if (!adding) return;
  placeAddPin(e.latlng.lat, e.latlng.lng);
  addPinMoved(e.latlng.lat, e.latlng.lng);
});

// The pin drops by itself, so check before saving one nobody moved or confirmed.
function askPinCorrect() {
  const addr = val('f_addr');
  modal(
    '<h2 style="margin:0 0 8px">Is the pin on the right spot?</h2>' +
      '<p style="font-size:14px;color:var(--muted);margin:0 0 14px">You haven\'t moved it since it dropped' +
      (addr ? ', and it\'s at <b>' + esc(addr) + '</b>.' : ' in the middle of the map.') +
      '</p>' +
      '<button class="btn-gold" style="width:100%" onclick="pinCorrectYes()">Yes, save it</button>' +
      '<button class="btn-line" style="width:100%;margin-top:8px" onclick="closeModal();addMovePin()">Move the pin</button>',
  );
}
function pinCorrectYes() {
  window._pinChecked = true;
  closeModal();
  saveNewSpot();
}
// Live check of the Nickname field in the add/edit form. Returns the problem, or ''.
function checkNickField() {
  const el = document.getElementById('f_nick');
  const err = document.getElementById('f_nick_err');
  if (!el || !err) return '';
  const issue = el.value.trim()
    ? nameRuleIssue(el.value, 'nickname', el.dataset.spot || null, val('f_name'))
    : '';
  err.innerHTML = issue ? ic('warning-full') + ' ' + esc(issue) : '';
  err.hidden = !issue;
  el.classList.toggle('field-bad', !!issue);
  return issue;
}
// The database refused the nickname: show why under the field.
function showNickError(msg) {
  const el = document.getElementById('f_nick');
  const err = document.getElementById('f_nick_err');
  if (err) {
    err.innerHTML = ic('warning-full') + ' ' + esc(msg);
    err.hidden = false;
  }
  if (el) {
    el.classList.add('field-bad');
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } else showToast(msg);
}
// Edit spot's Save changes. A new spot is saved by saveNewSpot.
async function saveSpot(editId) {
  if (!editId) return saveNewSpot();
  const name = val('f_name'),
    lat = parseFloat(val('f_lat')),
    lng = parseFloat(val('f_lng'));
  const _ae = document.getElementById('addSpotErr');
  const _errs = [];
  const _ni = document.getElementById('f_name');
  const _li = document.getElementById('f_lat');
  const _lni = document.getElementById('f_lng');
  const _nei = document.getElementById('f_name_err');
  const _pei = document.getElementById('f_pin_err');
  if (!name) {
    _errs.push('spot name');
    if (_ni) {
      _ni.style.borderColor = '#c62828';
      _ni.style.background = '#fff5f5';
    }
    if (_nei) _nei.style.display = 'block';
  } else {
    if (_ni) {
      _ni.style.borderColor = '';
      _ni.style.background = '';
    }
    if (_nei) _nei.style.display = 'none';
  }
  if (isNaN(lat) || isNaN(lng)) {
    _errs.push('pin location');
    if (_li) {
      _li.style.borderColor = '#c62828';
      _li.style.background = '#fff5f5';
    }
    if (_lni) {
      _lni.style.borderColor = '#c62828';
      _lni.style.background = '#fff5f5';
    }
    if (_pei) _pei.style.display = 'block';
    const _co = document.getElementById('f_coords');
    if (_co) _co.open = true;
  } else {
    if (_li) {
      _li.style.borderColor = '';
      _li.style.background = '';
    }
    if (_lni) {
      _lni.style.borderColor = '';
      _lni.style.background = '';
    }
    if (_pei) _pei.style.display = 'none';
  }
  const _nickEl = document.getElementById('f_nick');
  const _nickIssue = checkNickField();
  if (_nickIssue) _errs.push('a nickname that follows the rules');
  const _hoursHalf = (val('f_open') === '') !== (val('f_close') === '');
  const _hei = document.getElementById('f_hours_err');
  if (_hei) _hei.style.display = _hoursHalf ? 'block' : 'none';
  if (_hoursHalf) _errs.push('both hours');
  if (_errs.length) {
    if (_ae) {
      _ae.innerHTML = ic('warning-full') + ' Required: ' + esc(_errs.join(' and '));
      _ae.style.display = 'block';
    }
    const _fe = !name
      ? _ni
      : _nickIssue
        ? _nickEl
        : isNaN(lat)
          ? _li
          : _hoursHalf
            ? _hei
            : null;
    if (_fe) _fe.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  if (_ae) _ae.style.display = 'none';
  if (editPinHasMoved() && !(await pinInVietnam(lat, lng))) {
    formVnCheck(lat, lng);
    if (_ae) {
      _ae.innerHTML = ic('warning-full') + ' ' + esc(VN_ONLY_MSG);
      _ae.style.display = 'block';
    }
    return;
  }
  if (editPinHasMoved() && !window._editPin.confirmed) {
    askEditPinSave(editId);
    return;
  }
  const vibes = [...document.querySelectorAll('#f_vibes input:checked')].map(
    (i) => i.value,
  );
  // The province and place (a new place name is added as a pending one here).
  const plc = await placeForSave(lat, lng);
  if (!plc) return;
  const formData = {
    name,
    lat,
    lng,
    district: plc.district,
    province: plc.province,
    place_id: plc.place_id,
    address: val('f_addr'),
    price_per_glass: (document.getElementById('f_price') || {}).value || '',
    open_h: val('f_open') === '' ? null : +val('f_open'),
    close_h: val('f_close') === '' ? null : +val('f_close'),
    payment: val('f_pay'),
    vibes,
    description: val('f_desc'),
    hours_note: val('f_hours_note') || null,
  };
  // Only the creator and admins see the Nickname field; others leave it alone.
  if (_nickEl) formData.nickname = nameTidy(_nickEl.value) || null;
  {
    const existing = byId(editId);
    const update = { ...formData };
    if (canVerifySpot(existing) && !existing.verified) {
      update.verified = true;
      update.verified_by = cur.id;
      update.verified_at = new Date().toISOString().slice(0, 10);
    }
    const { data: saved, error } = await db
      .from('spots')
      .update(update)
      .eq('id', editId)
      .select('nickname,nickname_by,nickname_set_at')
      .maybeSingle();
    if (error) {
      const nm = nicknameErrorMessage(error);
      if (nm) {
        showNickError(nm);
        return;
      }
      if (/spots_in_vietnam/.test(error.message || ''))
        return showToast(ic('warning-full') + ' ' + esc(VN_ONLY_MSG));
      if (/place_|places_|spots_province/.test(error.message || ''))
        return placeErr(placeErrMsg(error));
      showToast(ic('warning-full') + ' Error saving: ' + error.message);
      return;
    }
    addMoreForget(editId); // nothing step 2 kept for it is sent later
    if (saved)
      Object.assign(existing, {
        nickname: saved.nickname || '',
        nicknameBy: saved.nickname_by || null,
        nicknameSetAt: saved.nickname_set_at || null,
      });
    Object.assign(existing, {
      name,
      lat,
      lng,
      district: formData.district,
      province: formData.province,
      placeId: formData.place_id,
      address: formData.address,
      pricePerGlass: formData.price_per_glass,
      openH: formData.open_h,
      closeH: formData.close_h,
      hoursNote: formData.hours_note || '',
      payment: formData.payment,
      vibes,
      desc: formData.description,
    });
    if (canVerifySpot(existing) && !existing.verified) {
      existing.verified = true;
      existing.verifiedBy = cur.id;
      existing.verifiedAt = update.verified_at;
    }
    if (tmpMarker) {
      map.removeLayer(tmpMarker);
      tmpMarker = null;
    }
    if (cur) {
      await checkAndUpgrade();
      await checkBadges();
    }
    renderList();
    showDetail(editId);
    return;
  }
}

/* ── ADD A SPOT: Save to the map ──
   The rules before saving, in order: a name and a pin; inside Vietnam; a pin
   nobody moved asks "Is the pin on the right spot?"; a pin only on the street
   asks "Is the pin at the door?"; a spot under 50 m away asks "Add anyway?";
   then the place (a new place name is added as a pending one). A second tap
   while saving does nothing, and the spot's id is made once, so trying again
   after an answer that got lost can't add it twice. Nothing else is assumed:
   price, hours and payment stay empty until someone says (step 2). */
let _addSaving = false;
function addErr(msg) {
  const e = document.getElementById('addSpotErr');
  if (!e) return;
  e.innerHTML = msg ? ic('warning-full') + ' ' + esc(msg) : '';
  e.hidden = !msg;
}
async function saveNewSpot() {
  if (_addSaving || !cur || !document.getElementById('addSpotForm')) return;
  const name = val('f_name'),
    lat = parseFloat(val('f_lat')),
    lng = parseFloat(val('f_lng'));
  const noPin = isNaN(lat) || isNaN(lng);
  const ni = document.getElementById('f_name');
  if (ni) ni.classList.toggle('field-bad', !name);
  const ne = document.getElementById('f_name_err');
  if (ne) ne.hidden = !!name;
  const pe = document.getElementById('f_pin_err');
  if (pe) pe.hidden = !noPin;
  addErr('');
  if (!name || noPin) {
    if (!name && ni) ni.focus();
    return;
  }
  _addSaving = true;
  const btn = document.getElementById('f_save');
  if (btn) {
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = 'Saving…';
  }
  let saved = false;
  try {
    saved = await addSaveRun(name, lat, lng);
  } catch (e) {
    addErr("The spot wasn't saved. Please try again.");
  } finally {
    _addSaving = false;
    const b = document.getElementById('f_save');
    if (b && !saved) {
      b.removeAttribute('aria-busy');
      b.textContent = 'Save to the map';
      b.disabled = false;
      formVnCheck(lat, lng); // stays off outside Vietnam
    }
  }
}
// True once the spot is saved and step 2 shows.
async function addSaveRun(name, lat, lng) {
  if (!(await pinInVietnam(lat, lng))) {
    formVnCheck(lat, lng);
    addErr(VN_ONLY_MSG);
    return false;
  }
  if (!window._pinChecked) {
    askPinCorrect();
    return false;
  }
  if (roughPinHere(lat, lng)) {
    roughPinAsk(saveNewSpot); // a link's street, not its door
    return false;
  }
  const dup = spots.find((s) => dist(s.lat, s.lng, lat, lng) < 0.05);
  if (dup && !confirm(`"${spotTitle(dup)}" is very close by (under 50m). Add anyway?`)) return false;
  // The province and place (a new place name is added as a pending one here).
  const plc = await placeForSave(lat, lng);
  if (!plc) return false;
  if (!window._addId) window._addId = 's' + Date.now();
  const id = window._addId;
  const verified = cur.role === 'active' || cur.role === 'admin';
  const now = new Date();
  const row = {
    id,
    name,
    lat,
    lng,
    district: plc.district,
    province: plc.province,
    place_id: plc.place_id,
    address: val('f_addr'),
    price_per_glass: '',
    open_h: null,
    close_h: null,
    payment: '',
    vibes: [],
    description: '',
    hours_note: null,
    status: 'active',
    photos: [],
    created_by: cur.id,
    created_at: now.toISOString(),
    verified,
    verified_by: verified ? cur.id : null,
    verified_at: verified ? now.toISOString().slice(0, 10) : null,
    reports: [],
  };
  let error = null;
  try {
    ({ error } = await db.from('spots').insert([row]));
  } catch (e) {
    error = { message: String((e && e.message) || e) };
  }
  // This id again: the first try reached the database and only its answer was
  // lost. The name, pin or place may have changed since, so that row gets what
  // the form says now, and it only counts as saved if the update changed it.
  let noRow = false;
  if (error && error.code === '23505' && /spots_pkey/.test(error.message || '')) {
    let data = null;
    error = null;
    try {
      ({ data, error } = await db
        .from('spots')
        .update({
          name,
          lat,
          lng,
          district: row.district,
          province: row.province,
          place_id: row.place_id,
          address: row.address,
        })
        .eq('id', id)
        .select('id')
        .maybeSingle());
    } catch (e) {
      error = { message: String((e && e.message) || e) };
    }
    noRow = !error && !data;
    if (noRow) await addIdTaken(id);
  }
  if (error || noRow) {
    error = error || {};
    const m = error.message || '';
    if (/spots_in_vietnam/.test(m)) addErr(VN_ONLY_MSG);
    else if (/place_|places_|spots_province/.test(m)) placeErr(placeErrMsg(error));
    else
      addErr(
        navigator.onLine
          ? "The spot wasn't saved. Please try again."
          : "You're offline, so the spot wasn't saved. Try again when you're connected.",
      );
    return false;
  }
  const firstSpot = !spots.some((x) => x.createdBy === cur.id);
  const photo = window._addPhoto;
  window._addPhoto = null; // it goes up in step 2
  window._addId = null;
  window._addFormData = null;
  window._pinChecked = false;
  window._roughPin = null;
  draftClear(addDraftKey());
  clearResume();
  spots.push({
    id,
    name,
    nickname: '',
    nicknameBy: null,
    nicknameSetAt: null,
    lat,
    lng,
    district: row.district,
    province: row.province,
    placeId: row.place_id,
    address: row.address,
    pricePerGlass: '',
    openH: null,
    closeH: null,
    hoursNote: '',
    payment: '',
    vibes: [],
    desc: '',
    status: 'active',
    photos: [],
    reviews: [],
    reports: [],
    createdBy: cur.id,
    verified,
    verifiedBy: verified ? cur.id : null,
    verifiedAt: row.verified_at,
    createdAt: Date.now(),
  });
  addLeaveUI();
  drawMarkers();
  // Step 1's Back entry becomes step 2's.
  const sig = 'added:' + id;
  if (_navSig === 'add') {
    _navStack[_navStack.length - 1] = sig;
    _navSig = sig;
  } else navPush(sig);
  renderAddMore(id, { firstSpot, photo });
  checkBadges(); // its pop-ups wait until step 2 has closed (momentsBlocked)
  return true;
}
// The update after a lost answer changed nothing. If the id belongs to someone
// else's spot (made in the same moment), the next try gets a new one; if it's
// this person's own (the sign-in ran out, say), it keeps it, so it can't be added twice.
async function addIdTaken(id) {
  try {
    const { data } = await db.from('spots').select('created_by').eq('id', id).maybeSingle();
    if (data && data.created_by !== cur.id && window._addId === id) window._addId = null;
  } catch (e) {}
}

/* ── ADD A SPOT, step 2: "It's on the map!" ──
   The spot is saved. Then a glass's price, the opening hours and how people
   pay; Rate it and Menu photo; and More details (nickname, vibe, description).
   All optional. Each choice is saved as it's made (a tap at once, typing after
   a pause) and kept on this device until it is, so closing, Back, Rate it or
   a reload loses nothing; what couldn't be saved is tried again the next time
   the app opens, and the person is told. The photo chosen in step 1 goes up
   here. Badge pop-ups wait until this page has closed (momentsBlocked). */
const PAY_OPTS = [
  ['cash', 'Cash'],
  ['qr', 'QR transfer'],
  ['card', 'Card'],
];
// Saved as "Cash only" (Cash alone), "QR transfer", or the ways together:
// "Cash, QR transfer, Card".
function payText(list) {
  const on = PAY_OPTS.filter((o) => (list || []).includes(o[0]));
  if (on.length === 1 && on[0][0] === 'cash') return 'Cash only';
  return on.map((o) => o[1]).join(', ');
}
// The other way: the buttons a saved payment stands for (none for words they can't say).
function payList(text) {
  const t = String(text || '').trim();
  if (t === 'Cash only') return ['cash'];
  const parts = t ? t.split(', ') : [];
  const keys = parts.map((w) => (PAY_OPTS.find((o) => o[1] === w) || [])[0]);
  return keys.every(Boolean) ? PAY_OPTS.map((o) => o[0]).filter((k) => keys.includes(k)) : [];
}
const AM_EMPTY = { price: '', open: '', close: '', pay: [], nick: '', vibes: [], desc: '' };
let _am = null; // { id, vals, sent, more, photo, nickBad, failed, run, timer, otherOpen, check, gone, saved }
// What's not saved yet is kept on this device, one entry per spot.
function amKey(id) {
  return 'bhAddMore:' + cur.id + ':' + id;
}
function amStore(t) {
  if (cur && t) draftSet(amKey(t.id), { id: t.id, vals: t.vals, sent: t.sent, more: !!t.more });
}
function amKeys() {
  const pre = 'bhAddMore:' + cur.id + ':';
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(pre)) out.push(k);
    }
  } catch (e) {}
  return out;
}
function renderAddMore(id, o = {}) {
  const s = byId(id);
  if (!s || !cur) return;
  const t = (_am = {
    id,
    vals: { ...AM_EMPTY, ...(o.vals || {}) },
    sent: { ...AM_EMPTY, ...(o.sent || {}) },
    more: !!o.more,
    photo: o.photo ? { file: o.photo.file, url: o.photo.url, state: 'wait' } : null,
    nickBad: null,
    failed: false,
    run: null,
    timer: null,
    otherOpen: false,
  });
  amStore(t);
  setResume('added', id);
  const isl = document.getElementById('floatingIsland');
  if (isl && isPhoneLayout()) isl.style.display = 'none';
  setSheetDim(isPhoneLayout() ? 'list' : null); // a tap above the sheet closes it (saving)
  const chip = (lbl, on, attrs) =>
    `<button type="button" class="ci-chip" aria-pressed="${on ? 'true' : 'false'}" ${attrs}>${lbl}</button>`;
  document.getElementById('sidebarBody').innerHTML = `<div class="panel spot-form add-panel add2" data-spot="${id}">
    <form class="add-scroll" onsubmit="return false">
      <div class="sf-head add-head">
        <h2 class="add-title" id="amTitle" tabindex="-1"><span class="add-title-ic" id="amIco">${ic(o.firstSpot ? 'pin-full' : 'glass-full')}</span>${o.firstSpot ? 'Your first spot is on the map!' : 'It’s on the map!'}</h2>
        <button type="button" class="add-x" onclick="addMoreClose()" aria-label="Close">${ic('close')}</button>
      </div>
      <p class="add-sub">Know any of these? Leave the rest for someone else.</p>
      <div id="amPhoto" class="am-up" aria-live="polite" hidden></div>
      <div class="am-sec" role="group" aria-labelledby="amPriceL">
        <div class="am-lbl" id="amPriceL">A glass of bia hơi</div>
        <div class="ci-chips am-chips" id="amPrice">${PRICE_CHIPS.map((p) => chip(p[0], false, `data-v="${p[1]}" onclick="amSetPrice('${p[1]}')"`)).join('')}${chip('Other', false, 'id="amOtherBtn" aria-expanded="false" aria-controls="amOtherRow" onclick="amOtherTap()"')}</div>
        <div class="ci-other-row" id="amOtherRow" hidden><select id="amOther" class="ci-other" aria-label="Other price" onchange="amSetPrice(this.value, true)">${priceOptionsHTML('')}</select></div>
      </div>
      <div class="am-sec" role="group" aria-labelledby="amHoursL">
        <div class="am-lbl" id="amHoursL">Opening hours</div>
        <div class="row2">
          <div><label for="amOpen">Opens</label><input id="amOpen" type="number" inputmode="numeric" min="0" max="23" placeholder="e.g. 16" oninput="amHours()"></div>
          <div><label for="amClose">Closes</label><input id="amClose" type="number" inputmode="numeric" min="0" max="30" placeholder="e.g. 23" oninput="amHours()"></div>
        </div>
        <div class="pw-hint">24-hour clock. For 1am, type 1.</div>
        <div id="amHoursErr" class="field-err" role="alert" hidden></div>
      </div>
      <div class="am-sec" role="group" aria-labelledby="amPayL">
        <div class="am-lbl" id="amPayL">How do you pay?</div>
        <div class="ci-chips am-chips" id="amPay">${PAY_OPTS.map((p) => chip(p[1], false, `data-v="${p[0]}" onclick="amPay('${p[0]}')"`)).join('')}</div>
      </div>
      <div class="rt-extras am-extras">
        <button type="button" class="rt-extra" onclick="addMoreRate()">${ic('glass')} Rate it</button>
        <button type="button" class="rt-extra" onclick="addMoreMenu()">${ic('photos')} Menu photo</button>
      </div>
      <button type="button" class="am-more-btn" id="amMoreBtn" aria-expanded="false" aria-controls="amMore" onclick="amMoreToggle()">More details: nickname, vibe, description</button>
      <div id="amMore" class="am-more" hidden>
        <div><label for="f_nick">Nickname</label><input id="f_nick" maxlength="30" autocomplete="off" placeholder="e.g. Flower Valley Hơi" data-spot="${id}" oninput="amNick()"><div class="field-note">What regulars call it. Leave it blank if it hasn't got one.</div><div id="f_nick_err" class="field-err" role="alert" hidden></div></div>
        <div role="group" aria-labelledby="amVibeL"><div class="am-lbl2" id="amVibeL">Vibe</div><div class="tagpick" id="amVibes">${VIBES.map((x) => `<label><input type="checkbox" value="${x}" onchange="amVibe(this)">${vibeHTML(x)}</label>`).join('')}</div></div>
        <div><label for="amDesc">Description</label><textarea id="amDesc" placeholder="What is this place? e.g. street-side bia hơi on a busy corner, serves grilled snacks…" oninput="amDescInput()"></textarea><div class="field-note">Neutral facts, not a review. Your own take goes in Rate it.</div></div>
      </div>
    </form>
    <div class="add-foot">
      <div id="amErr" class="add-err" role="alert" hidden></div>
      <button type="button" id="amDone" class="btn-gold add-save" onclick="addMoreDone()">Done</button>
    </div>
  </div>`;
  amFill(t);
  amMoreToggle(t.more);
  amPhotoPaint();
  document.getElementById('sidebar').scrollTop = 0;
  document.getElementById('amTitle').focus({ preventScroll: true });
  if (o.firstSpot) playReward(document.querySelector('#amIco svg.ic'), 'firstSpot');
  if (t.photo) amPhotoUp(t);
}
// The boxes, from what's chosen.
function amFill(t) {
  if (t !== _am || !document.getElementById('amOpen')) return;
  const v = t.vals;
  document.getElementById('amOpen').value = v.open;
  document.getElementById('amClose').value = v.close;
  document.getElementById('f_nick').value = v.nick;
  document.getElementById('amDesc').value = v.desc;
  document.querySelectorAll('#amVibes input').forEach((b) => {
    b.checked = v.vibes.includes(b.value);
    b.parentElement.classList.toggle('on', b.checked);
  });
  amPaint();
}
// The chips and the Other list, from what's chosen.
function amPaint() {
  const t = _am;
  if (!t) return;
  const v = t.vals;
  const isChip = PRICE_CHIPS.some((p) => p[1] === v.price);
  const other = (!!v.price && !isChip) || t.otherOpen;
  document.querySelectorAll('#amPrice .ci-chip[data-v]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v.price)));
  const ob = document.getElementById('amOtherBtn');
  if (ob) {
    ob.setAttribute('aria-pressed', String(!!v.price && !isChip));
    ob.setAttribute('aria-expanded', String(other));
  }
  const row = document.getElementById('amOtherRow');
  if (row) row.hidden = !other;
  const sel = document.getElementById('amOther');
  if (sel && !isChip && sel.value !== v.price) sel.innerHTML = priceOptionsHTML(v.price);
  document.querySelectorAll('#amPay .ci-chip').forEach((b) => b.setAttribute('aria-pressed', String(v.pay.includes(b.dataset.v))));
}
// After a change: kept on this device at once, saved after ms.
function amChanged(ms) {
  const t = _am;
  if (!t) return;
  amStore(t);
  clearTimeout(t.timer);
  t.timer = setTimeout(() => amSave(t), ms);
}
// A price chip (tapping the chosen one again clears it), or a price from Other.
function amSetPrice(p, fromOther) {
  const t = _am;
  if (!t) return;
  if (fromOther) t.vals.price = p;
  else {
    t.vals.price = t.vals.price === p ? '' : p;
    t.otherOpen = false;
  }
  amPaint();
  amChanged(300);
}
function amOtherTap() {
  const t = _am;
  if (!t) return;
  const row = document.getElementById('amOtherRow');
  const isChip = PRICE_CHIPS.some((p) => p[1] === t.vals.price);
  if (row && row.hidden) {
    t.otherOpen = true;
    if (isChip) {
      t.vals.price = '';
      amChanged(300);
    }
    amPaint();
    document.getElementById('amOther').focus();
  } else {
    t.otherOpen = false;
    if (t.vals.price && !isChip) {
      t.vals.price = '';
      amChanged(300);
    }
    amPaint();
  }
}
function amPay(k) {
  const t = _am;
  if (!t) return;
  const on = t.vals.pay.includes(k);
  t.vals.pay = PAY_OPTS.map((o) => o[0]).filter((x) => (x === k ? !on : t.vals.pay.includes(x)));
  amPaint();
  amChanged(300);
}
function amHours() {
  const t = _am;
  if (!t) return;
  t.vals.open = val('amOpen');
  t.vals.close = val('amClose');
  const e = document.getElementById('amHoursErr');
  if (e && !e.hidden && !amHoursIssue(t.vals)) e.hidden = true;
  amChanged(900);
}
function amNick() {
  const t = _am;
  if (!t) return;
  t.vals.nick = document.getElementById('f_nick').value;
  amNickPaint(t);
  amChanged(900);
}
function amVibe(box) {
  const t = _am;
  if (!t) return;
  box.parentElement.classList.toggle('on', box.checked);
  t.vals.vibes = [...document.querySelectorAll('#amVibes input:checked')].map((i) => i.value);
  amChanged(300);
}
function amDescInput() {
  const t = _am;
  if (!t) return;
  t.vals.desc = document.getElementById('amDesc').value;
  amChanged(900);
}
function amMoreToggle(force) {
  const t = _am;
  const box = document.getElementById('amMore');
  const btn = document.getElementById('amMoreBtn');
  if (!t || !box) return;
  const open = typeof force === 'boolean' ? force : box.hidden;
  box.hidden = !open;
  if (btn) btn.setAttribute('aria-expanded', String(open));
  if (open !== t.more) {
    t.more = open;
    amStore(t);
  }
}
// Problems that stop a choice being saved, as words, or ''.
function amHoursIssue(v) {
  if (v.open === '' && v.close === '') return '';
  if (v.open === '' || v.close === '') return 'Add both hours: when it opens and when it closes.';
  const a = +v.open,
    b = +v.close;
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || a > 23 || b < 0 || b > 30 || a === b)
    return 'Use an opening hour from 0 to 23 and a different closing hour from 0 to 30.';
  return '';
}
function amNickIssue(t) {
  const n = nameTidy(t.vals.nick);
  if (!n) return '';
  const s = byId(t.id);
  const rule = nameRuleIssue(n, 'nickname', t.id, s ? s.name : '');
  if (rule) return rule;
  return t.nickBad && t.nickBad.n === n ? t.nickBad.msg : '';
}
function amNickPaint(t) {
  if (t !== _am) return;
  const el = document.getElementById('f_nick'),
    err = document.getElementById('f_nick_err');
  if (!el || !err) return;
  const issue = amNickIssue(t);
  err.innerHTML = issue ? ic('warning-full') + ' ' + esc(issue) : '';
  err.hidden = !issue;
  el.classList.toggle('field-bad', !!issue);
}
// What's chosen and not yet saved, as a database update. Hours that aren't
// both there, or a nickname that breaks the rules, wait until they're fixed.
function amPatch(t) {
  const v = t.vals,
    was = t.sent,
    p = {};
  if (v.price !== was.price) p.price_per_glass = v.price;
  if (!amHoursIssue(v) && (v.open !== was.open || v.close !== was.close)) {
    p.open_h = v.open === '' ? null : +v.open;
    p.close_h = v.close === '' ? null : +v.close;
  }
  if (payText(v.pay) !== payText(was.pay)) p.payment = payText(v.pay);
  const n = nameTidy(v.nick);
  if (n !== nameTidy(was.nick) && !amNickIssue(t)) p.nickname = n || null;
  if (v.vibes.join('|') !== was.vibes.join('|')) p.vibes = v.vibes.slice();
  if (v.desc.trim() !== was.desc.trim()) p.description = v.desc.trim();
  return p;
}
// Saves what's left. One save at a time; a change made meanwhile goes in the
// next round. Resolves true when everything that can be saved is.
function amSave(t) {
  t = t || _am;
  if (!t) return Promise.resolve(true);
  clearTimeout(t.timer);
  t.timer = null;
  if (t.run) return t.run.then(() => amSave(t));
  const run = (t.run = amFlush(t));
  run.then(() => {
    if (t.run === run) t.run = null;
  });
  return run;
}
async function amFlush(t) {
  if (t.check) {
    // Trying again later: first, what the spot says now (see amFresh).
    const f = await amFresh(t);
    if (f === 'gone') {
      t.gone = true;
      return false;
    }
    if (f === 'fail') {
      t.failed = true;
      amErrPaint(t);
      return false;
    }
    t.check = false;
  }
  for (let i = 0; i < 6; i++) {
    const patch = amPatch(t);
    if (!Object.keys(patch).length) break;
    const r = await amSend(t, patch);
    if (r === false) {
      t.failed = true;
      amErrPaint(t);
      return false;
    }
  }
  t.failed = false;
  amErrPaint(t);
  return true;
}
// Details kept from an earlier visit are only sent where the spot still has
// what step 2 last knew it had. Where someone has changed it since (Edit spot,
// say), the newer value stays: step 2 takes it and sends nothing for that one.
// 'ok', 'fail' (couldn't look), or 'gone' (the spot isn't there any more).
async function amFresh(t) {
  let data = null,
    error = null;
  try {
    ({ data, error } = await db
      .from('spots')
      .select('price_per_glass,open_h,close_h,payment,nickname,vibes,description')
      .eq('id', t.id)
      .maybeSingle());
  } catch (e) {
    error = e || {};
  }
  if (error) return 'fail';
  if (!data) return 'gone';
  const now = {
    price: data.price_per_glass || '',
    open: data.open_h == null ? '' : String(data.open_h),
    close: data.close_h == null ? '' : String(data.close_h),
    pay: payList(data.payment),
    nick: data.nickname || '',
    vibes: Array.isArray(data.vibes) ? data.vibes.slice() : [],
    desc: data.description || '',
  };
  const hr = (x) => (x === '' || x == null ? '' : String(+x));
  const w = t.sent;
  const same = {
    price: now.price === w.price,
    hours: hr(now.open) === hr(w.open) && hr(now.close) === hr(w.close),
    pay: (data.payment || '') === payText(w.pay),
    nick: nameTidy(now.nick) === nameTidy(w.nick),
    vibes: now.vibes.join('|') === w.vibes.join('|'),
    desc: now.desc.trim() === w.desc.trim(),
  };
  let changed = false;
  const take = (keys) => {
    keys.forEach((k) => {
      const x = Array.isArray(now[k]) ? now[k].slice() : now[k];
      w[k] = x;
      t.vals[k] = Array.isArray(x) ? x.slice() : x;
    });
    changed = true;
  };
  if (!same.price) take(['price']);
  if (!same.hours) take(['open', 'close']);
  if (!same.pay) take(['pay']);
  if (!same.nick) take(['nick']);
  if (!same.vibes) take(['vibes']);
  if (!same.desc) take(['desc']);
  if (changed) {
    amStore(t);
    amFill(t);
  }
  return 'ok';
}
// One update. true when saved, 'nick' when only the nickname was refused (the
// rest is sent again without it), false when it didn't work. An answer with no
// row means nothing was changed (the sign-in ran out, say): not saved.
async function amSend(t, patch) {
  const snap = JSON.parse(JSON.stringify(t.vals));
  let data = null,
    error = null;
  try {
    ({ data, error } = await db
      .from('spots')
      .update(patch)
      .eq('id', t.id)
      .select('nickname,nickname_by,nickname_set_at')
      .maybeSingle());
  } catch (e) {
    error = { message: String((e && e.message) || e) };
  }
  if (error) {
    const nm = 'nickname' in patch ? nicknameErrorMessage(error) : '';
    if (!nm) return false;
    t.nickBad = { n: nameTidy(snap.nick), msg: nm };
    amNickPaint(t);
    return 'nick';
  }
  if (!data) return false;
  t.saved = true;
  const s = byId(t.id);
  const w = t.sent;
  if ('price_per_glass' in patch) {
    w.price = snap.price;
    if (s) s.pricePerGlass = patch.price_per_glass;
  }
  if ('open_h' in patch) {
    w.open = snap.open;
    w.close = snap.close;
    if (s) Object.assign(s, { openH: patch.open_h, closeH: patch.close_h });
  }
  if ('payment' in patch) {
    w.pay = snap.pay.slice();
    if (s) s.payment = patch.payment;
  }
  if ('nickname' in patch) {
    w.nick = snap.nick;
    if (s)
      Object.assign(s, {
        nickname: data.nickname || '',
        nicknameBy: data.nickname_by || null,
        nicknameSetAt: data.nickname_set_at || null,
      });
  }
  if ('vibes' in patch) {
    w.vibes = snap.vibes.slice();
    if (s) s.vibes = patch.vibes.slice();
  }
  if ('description' in patch) {
    w.desc = snap.desc;
    if (s) s.desc = patch.description;
  }
  amStore(t);
  if ('open_h' in patch || 'nickname' in patch) drawMarkers();
  return true;
}
function amErrPaint(t) {
  if (t !== _am) return;
  const e = document.getElementById('amErr');
  if (!e) return;
  e.hidden = !t.failed;
  e.innerHTML = t.failed
    ? ic('warning-full') +
      ' Your changes weren’t saved yet. Check your connection. <button type="button" class="add-link" onclick="amSave()">Try again</button>'
    : '';
}
// Hours or a nickname that can't be saved stop Done and Rate it, with the reason.
function amBlocked(t) {
  const hi = amHoursIssue(t.vals);
  if (hi) {
    const e = document.getElementById('amHoursErr');
    if (e) {
      e.innerHTML = ic('warning-full') + ' ' + esc(hi);
      e.hidden = false;
      e.scrollIntoView({ block: 'center', behavior: motionReduced() ? 'auto' : 'smooth' });
    }
    const f = document.getElementById(t.vals.open === '' ? 'amOpen' : 'amClose');
    if (f) f.focus({ preventScroll: true });
    return true;
  }
  if (amNickIssue(t)) {
    amMoreToggle(true);
    amNickPaint(t);
    const f = document.getElementById('f_nick');
    if (f) {
      f.scrollIntoView({ block: 'center', behavior: motionReduced() ? 'auto' : 'smooth' });
      f.focus({ preventScroll: true });
    }
    return true;
  }
  return false;
}
// Done: everything saved, then the spot opens. If saving fails, it says so
// with Try again and stays open.
async function addMoreDone() {
  const t = _am;
  if (!t || amBlocked(t)) return;
  const b = document.getElementById('amDone');
  if (b) {
    if (b.getAttribute('aria-busy')) return;
    b.setAttribute('aria-busy', 'true');
    b.textContent = 'Saving…';
  }
  const ok = await amSave(t);
  if (_am !== t) return;
  if (b) {
    b.removeAttribute('aria-busy');
    b.textContent = 'Done';
  }
  if (!ok) return;
  _am = null;
  draftClear(amKey(t.id));
  clearResume();
  addMoreToSpot(t.id, false);
}
// Rate it: what's chosen is saved on the way, and the spot opens with the
// rating screen over it.
function addMoreRate() {
  const t = _am;
  if (!t || amBlocked(t)) return;
  addMoreExit(t);
  addMoreToSpot(t.id, true);
}
// Menu photo: the Menu tab's upload, over this page, which stays open.
function addMoreMenu() {
  const t = _am;
  if (t) uploadMenuPhoto(t.id);
}
function addMoreToSpot(id, rate) {
  // Step 2's Back entry becomes the spot's.
  if (_navSig === 'added:' + id) {
    _navStack[_navStack.length - 1] = 'detail:' + id;
    _navSig = 'detail:' + id;
  }
  Promise.resolve(showDetail(id)).then(() => {
    if (rate) openRate(id);
  });
}
// X, Back, a swipe down or a tap outside: saved on the way out, to the map.
function addMoreClose(fromBack) {
  const t = _am;
  if (!t) return;
  if (!fromBack && _navSig === 'added:' + t.id) navTrim(1);
  addMoreExit(t);
  if (isPhoneLayout()) closeSidebar();
  renderList();
}
// Leaving step 2 other than by Done: what's left is saved, and anything that
// couldn't be is said. A failed save is kept and tried again next time.
function addMoreExit(t) {
  _am = null;
  clearResume();
  const bad = [];
  if (amHoursIssue(t.vals)) bad.push('the hours (add both, opening and closing)');
  if (amNickIssue(t)) bad.push('the nickname (' + amNickIssue(t).replace(/\.$/, '') + ')');
  amSave(t).then((ok) => {
    if (ok || t.gone) draftClear(amKey(t.id));
    if (t.gone) return;
    const msg = [];
    if (!ok) msg.push("Some details weren't saved. We'll try again next time you open Bác Hơi.");
    if (bad.length) msg.push('Not saved: ' + bad.join(' and ') + '.');
    if (msg.length) showToast(ic('warning-full') + ' ' + esc(msg.join(' ')), 6000);
  });
}
// A reload on step 2 opens it again, as it was.
function addMoreResume(id) {
  const d = cur && draftGet(amKey(id));
  const s = byId(id);
  if (!s || !d || d.id !== id) return clearResume();
  navPush('added:' + id);
  openSidebar();
  renderAddMore(id, { vals: d.vals, sent: d.sent, more: d.more });
  if (_am) _am.check = true; // what the spot says now comes first (amFresh)
  amSave();
}
// Details left unsaved last time (closed while offline), one spot or several:
// tried again quietly, each only where the spot hasn't changed since (amFresh).
function addMoreRetry(skipId) {
  const names = [];
  const runs = amKeys().map((k) => {
    const d = draftGet(k);
    if (!d || !d.id || k !== amKey(d.id)) return draftClear(k);
    if (d.id === skipId) return;
    const s = byId(d.id);
    if (!s || s.createdBy !== cur.id) return draftClear(k);
    const t = { id: d.id, vals: { ...AM_EMPTY, ...d.vals }, sent: { ...AM_EMPTY, ...d.sent }, check: true };
    return amSave(t).then((ok) => {
      if (!ok && !t.gone) return;
      draftClear(k);
      if (ok && t.saved) names.push(spotTitle(s));
    });
  });
  Promise.all(runs).then(() => {
    if (!names.length) return;
    const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
    showToast(ic('success-full') + ' Saved the details you added to ' + esc(list) + '.');
  });
}
// Edit spot saved this spot: anything step 2 kept for it is out of date.
function addMoreForget(id) {
  if (cur) draftClear(amKey(id));
}
// The photo from step 1, going up now that the spot is saved.
async function amPhotoUp(t) {
  const ph = t && t.photo;
  if (!ph || ph.state === 'busy' || ph.state === 'done') return;
  ph.state = 'busy';
  amPhotoPaint();
  const r = await uploadSpotPhoto(t.id, ph.file, 'place');
  ph.state = r.row ? 'done' : 'fail';
  amPhotoPaint();
  if (r.row) {
    URL.revokeObjectURL(ph.url);
    checkBadges();
    if (_am !== t) showToast(ic('success-full') + ' Photo added.');
  } else if (_am !== t)
    showToast(ic('warning-full') + " Your photo didn't upload. You can add it again from the spot's photos.", 6000);
}
function amPhotoPaint() {
  const t = _am;
  const box = document.getElementById('amPhoto');
  if (!box) return;
  const ph = t && t.photo;
  box.hidden = !ph;
  if (!ph) return;
  const img = ph.state === 'done' ? '' : `<img src="${esc(ph.url)}" alt="" width="44" height="44">`;
  box.innerHTML =
    img +
    (ph.state === 'done'
      ? `<span>${ic('success-full')} Photo added</span>`
      : ph.state === 'fail'
        ? `<span>${ic('warning-full')} Your photo didn't upload.</span><button type="button" class="add-link" onclick="amPhotoUp(_am)">Try again</button>`
        : `<span>${ic('wait', 'ic-spin')} Adding your photo…</span>`);
}

/* ============================================================
   BIA CRAWL: your own crawls, a suggested one near you, and the crawl itself
   ============================================================
   It's about places and walking: nothing here counts glasses, times anyone,
   ranks anything or rewards finishing (the Bia Crawl badge keeps its own rule).
   The app never says when to go. Every view opens in the side panel (the sheet
   on phones), with the stops on the map as numbered pins joined by a dotted
   line; the other pins step aside meanwhile.
   Views: the crawl home (crawlHome: run now, Make my own crawl, Suggest one
   near me, My crawls, Picked by Bác Hơi), a saved crawl (crawlShowMine), a
   suggested or shared plan (crawlShowPlan), the crawl under way (crawlShowOn,
   with It's closed) and the end (crawlShowEnd).
   A saved crawl is a list with kind 'crawl' and 2 to 8 stops in order; it
   never shows among ordinary lists, and lists never show here.
   How a crawl is put together (crawlFind):
     only spots that are open for business and not marked Hết bia now;
     every stop after the first at most 1 km from the one before, in a
     straight line;
     as many stops as asked for, then fewer that would be closed when you get
     there (the walk plus 45 minutes at each stop before it, hours may pass
     midnight; the walk to stop 1 counts up to 1.5 km), then fewer with
     unknown hours, then the shortest walk (from the start). Ties go by id,
     and the start is rounded to about 10 m. A search stops after its budget.
   Suggest one near me (crawlSeq) always finds one if the map has any: from
   you (Near me) or the middle of the map you can see (On the map), with no
   limit on the way to stop 1. Every crawl there is (the best one from each
   spot, and members' crawls others can see) goes in one order: by the way
   to stop 1 in steps of 1 km, then picked by Bác Hơi, made by members, made
   by the app, then the rules above. The first is worked out at once, the
   others only when Show another crawl asks: each the next in that order that
   differs in at least half its stops from every one shown before it (none
   left: the first again). The same start, time and choices give the same
   order. A bigger crawl that starts over 3 km farther than a smaller one: the
   smaller one, saying so.
   Walking time: a straight line x 1.3, at 75 m a minute. Hours go by Hanoi's
   clock (hoursStateAt). A crawl that has started is kept on this device until
   the first 6am in Hanoi (bhCrawl). It's complete only when the database
   finds a check-in at every stop (complete_crawl). */
const CRAWL_FIRST_KM = 1.5,
  CRAWL_HOP_KM = 1,
  CRAWL_FAR_KM = 2, // a leg longer than this: no "all on foot"
  CRAWL_STAY_MIN = 45,
  CRAWL_WALK_X = 1.3,
  CRAWL_M_PER_MIN = 75,
  CRAWL_BUDGET = 60000,
  CRAWL_LOC_MS = 4000,
  CRAWL_ASK_MS = 6000, // Near me: where you are, or the middle of the map after this
  CRAWL_ME_MS = 300000, // a position kept longer than this is read again
  CRAWL_STEP_KM = 1, // suggestions go by the way to stop 1, in steps of this
  CRAWL_SIZES = [3, 4, 5, 6],
  CRAWL_MUCH_KM = 3, // a bigger crawl this much farther: the nearer, smaller one
  CRAWL_N_KEY = 'bhCrawlN',
  CRAWL_SUG_PX = 560, // phones: a suggestion's sheet is at least this tall (styles.css)...
  CRAWL_SUG_MAP = 210, // ...leaving at least this many pixels of map above it
  CRAWL_MIN = 2,
  CRAWL_MAX = 8,
  CRAWL_NAME_MAX = 60,
  CRAWL_KEY = 'bhCrawl',
  CRAWL_FIN_KEY = 'bhCrawlFin';
let _cw = null; // the plan on screen: { kind, start, from, now, n, plans: {3, 4} }
let _run = null; // the crawl under way (saved as bhCrawl)
let _cwView = ''; // 'home', 'mine', 'plan', 'on' or 'end': what the crawl panel shows
let _cwSub = ''; // on the crawl: '' (the stop), 'closed' (It's closed) or 'choice' (swap or take off)
let _cwEnd = null; // the end card, once the crawl is over
let _cwCyc = {}; // Swap: the spots each stop goes through, in order
let _cwLayer = null; // the pins and the dotted line
let _cwFresh = {}; // stop id -> when its state was last read again
let _cwGone = new Set(); // stops the database no longer has
let _myCrawls = null; // my saved crawls, newest first (null: not read yet)
let _cwFeatured = null; // crawls picked by Bác Hơi
let _cwPublic = null; // crawls others can see, with their stops (null: not read yet)
let _cwPublicP = null; // ...being read
const CRAWL_REP_KEY = 'bhCrawlRep'; // crawls reported on this phone: never suggested again
let _cwDoneOn = {}; // my crawl id -> the last night it was completed ('2026-12-28')
let _cwMine = null; // the saved crawl on screen
let _cwPick = null; // Add a spot: { id } of the crawl a spot is being picked for
let _cwHoursSent = {}; // spot id -> 'sent' or 'done', from "Do you know them?"
let _cwClosedSent = ''; // It's closed: what was sent ('hours', 'report' or '')

function crawlWalkMin(km) {
  return Math.max(1, Math.round((km * 1000 * CRAWL_WALK_X) / CRAWL_M_PER_MIN));
}
// "about 40 min walk", "about 1 h 20 min walk".
function crawlWalkText(km) {
  const m = crawlWalkMin(km);
  if (m < 60) return 'about ' + m + ' min walk';
  const h = Math.floor(m / 60),
    r = Math.round((m % 60) / 5) * 5;
  return 'about ' + h + ' h' + (r && r < 60 ? ' ' + r + ' min' : '') + ' walk';
}
// "about 900 m" / "about 1.2 km": the walk, not the straight line.
function crawlKmText(km) {
  const m = km * 1000 * CRAWL_WALK_X;
  return m < 950 ? Math.max(50, Math.round(m / 50) * 50) + ' m' : (m / 1000).toFixed(1) + ' km';
}
const crawlHoursKnown = hoursKnown;
// Open at hour h (since today's midnight, so it can be past 24)? null: hours
// unknown. The same rule as everywhere else (hoursStateAt).
function crawlOpenAt(s, h) {
  const st = hoursStateAt(s, h);
  return st === null ? null : st !== 'closed';
}
// Can be a suggested stop at all: open for business, not Hết bia now, on the map.
function crawlUsable(s) {
  return !!s && s.status === 'active' && !hetBiaActive(s) && isFinite(+s.lat) && isFinite(+s.lng);
}
// Can be a stop in your own crawl: any spot that hasn't closed for good.
function crawlCanAdd(s) {
  return !!s && s.status !== 'perm_closed' && isFinite(+s.lat) && isFinite(+s.lng);
}
// Spots by map square (0.01 degrees, a little over 1 km), to find neighbours fast.
function crawlGrid(list) {
  const g = new Map();
  list.forEach((s) => {
    const k = Math.floor(s.lat * 100) + ':' + Math.floor(s.lng * 100);
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(s);
  });
  return g;
}
function crawlIdCmp(a, b) {
  const x = String(a),
    y = String(b);
  return x < y ? -1 : x > y ? 1 : 0;
}
// Spots within km of a point, nearest first. r: how many squares around to look.
function crawlNear(g, lat, lng, km, r) {
  const out = [];
  const a = Math.floor(lat * 100),
    b = Math.floor(lng * 100);
  for (let i = -r; i <= r; i++)
    for (let j = -r; j <= r; j++) {
      const cell = g.get(a + i + ':' + (b + j));
      if (!cell) continue;
      cell.forEach((s) => {
        const d = dist(lat, lng, s.lat, s.lng);
        if (d <= km) out.push({ s, d });
      });
    }
  out.sort((x, y) => x.d - y.d || crawlIdCmp(x.s.id, y.s.id));
  return out;
}
// Is (c, u, k) no better than the best so far? c: stops closed on arrival, u:
// stops with unknown hours, k: km walked.
function crawlWorse(best, c, u, k) {
  if (!best) return false;
  if (c !== best.closed) return c > best.closed;
  if (u !== best.unk) return u > best.unk;
  return k >= best.km - 1e-9;
}
// The spots that can be stops, by map square, and each one's neighbours within
// 1 km (worked out once, when first needed), shared by the searches of one
// suggestion.
function crawlNet() {
  const list = spots.filter(crawlUsable);
  const g = crawlGrid(list);
  const hops = new Map();
  return {
    list,
    g,
    hop(s) {
      let h = hops.get(s.id);
      if (!h) hops.set(s.id, (h = crawlNear(g, s.lat, s.lng, CRAWL_HOP_KM, 1).filter((x) => x.s !== s)));
      return h;
    },
  };
}
const crawlWalkTo = (km) => (km > 0.02 ? crawlWalkMin(km) : 0);
// The best crawl of o.n stops, or null. o: { start, n, now, and:
//   first: a spot that must be stop 1; firsts: the spots stop 1 may be
//   ([{ s, d }], nearest first); neither: those within 1.5 km of start;
//   anyHours: ignore hours (for counting only); net: crawlNet(), to share;
//   only: a Set of the spot ids it may use; avoids + need: for each list of
//   stop ids in avoids, at least need of its stops not in it; budget: steps }.
function crawlFind(o) {
  const net = o.net || crawlNet();
  const budget = o.budget || CRAWL_BUDGET;
  const avoid = (o.avoids || []).map((a) => new Set(a));
  const most = o.n - (o.need || 0); // stops of each it may still share
  const same = avoid.map(() => 0);
  const h0 = hanoiClock(o.now);
  const path = [];
  let best = null,
    steps = 0;
  const visit = (s, d, km, shut, unk, t) => {
    if (++steps > budget) return;
    if (avoid.length && !crawlOverlap(avoid, same, s.id, most)) return;
    const open = o.anyHours ? true : crawlOpenAt(s, h0 + t / 60);
    const c = shut + (open === false ? 1 : 0);
    const u = unk + (open === null ? 1 : 0);
    const k = km + d;
    if (crawlWorse(best, c, u, k)) {
      if (avoid.length) crawlOverlap(avoid, same, s.id, -1);
      return;
    }
    path.push(s);
    if (path.length === o.n) best = { ids: path.map((x) => x.id), closed: c, unk: u, km: k };
    else
      for (const x of net.hop(s)) {
        // Nearest first: once one can't beat the best, none after it can.
        if (best && c === best.closed && u === best.unk && k + x.d >= best.km - 1e-9) break;
        if (path.includes(x.s) || (o.only && !o.only.has(x.s.id))) continue;
        visit(x.s, x.d, k, c, u, t + CRAWL_STAY_MIN + crawlWalkTo(x.d));
      }
    path.pop();
    if (avoid.length) crawlOverlap(avoid, same, s.id, -1);
  };
  const firsts = o.firsts
    ? o.firsts
    : o.first
      ? crawlUsable(o.first)
        ? [{ s: o.first, d: o.start ? dist(o.start.lat, o.start.lng, o.first.lat, o.first.lng) : 0 }]
        : []
      : crawlNear(net.g, o.start.lat, o.start.lng, CRAWL_FIRST_KM, 2);
  for (const f of firsts) {
    if (steps >= budget) break;
    if (best && best.closed === 0 && best.unk === 0 && f.d >= best.km - 1e-9) break;
    if (o.only && !o.only.has(f.s.id)) continue;
    visit(f.s, f.d, 0, 0, 0, crawlWalkTo(Math.min(f.d, CRAWL_FIRST_KM)));
  }
  return best;
}
// crawlFind's count of the stops a path shares with each crawl to avoid: id
// joins the path (most: what each may share; false, and nothing counted, if
// one would share more) or leaves it again (most -1).
function crawlOverlap(avoid, same, id, most) {
  if (most < 0) {
    avoid.forEach((a, i) => a.has(id) && same[i]--);
    return true;
  }
  if (avoid.some((a, i) => a.has(id) && same[i] + 1 > most)) return false;
  avoid.forEach((a, i) => a.has(id) && same[i]++);
  return true;
}
// Minutes after x.now when you reach each stop. x: { start, now }. The way to
// stop 1 counts up to 1.5 km on foot (farther, you'd hardly walk it).
function crawlTimes(ids, x) {
  const out = [];
  let t = 0,
    prev = x.start;
  ids.forEach((id, i) => {
    const s = crawlSpot(id);
    if (s) {
      const d = prev ? dist(prev.lat, prev.lng, s.lat, s.lng) : 0;
      t += (i ? CRAWL_STAY_MIN : 0) + crawlWalkTo(i ? d : Math.min(d, CRAWL_FIRST_KM));
      prev = s;
    }
    out.push(t);
  });
  return out;
}

/* ── Every crawl from a start, in order (Suggest one near me, Explore an area) ──
   A sequence L: { o: { start (null: none), n, now, only, members }, rings (the
   spots that can be stop 1, by the way there in steps of 1 km), mem (members'
   crawls that can be suggested, in order), first }. Show another crawl goes
   down the same order, each time to the first crawl that differs in at least
   half its stops from all those shown since the start. */
// How a crawl compares, from its start: { d (to stop 1), km (from the start),
// closed, unk }, by the same rules as crawlFind.
function crawlEval(ids, start, now) {
  const t = crawlTimes(ids, { start, now });
  const h0 = hanoiClock(now);
  let closed = 0,
    unk = 0;
  ids.forEach((id, i) => {
    const o = crawlOpenAt(crawlSpot(id), h0 + t[i] / 60);
    if (o === false) closed++;
    else if (o === null) unk++;
  });
  const legs = crawlLegs(ids, start);
  return { d: start ? legs[0] : 0, km: legs.reduce((a, b) => a + b, 0), closed, unk };
}
// One crawl in the order. src: 'picked', 'member' or 'app'; c: the member's crawl.
function crawlCand(ids, o, src, c) {
  const e = crawlEval(ids, o.start, o.now);
  return {
    ids: ids.slice(),
    src,
    c: c || null,
    rank: src === 'picked' ? 0 : src === 'member' ? 1 : 2,
    d: e.d,
    step: o.start ? Math.floor(e.d / CRAWL_STEP_KM) : 0,
    closed: e.closed,
    unk: e.unk,
    km: e.km,
    tie: c ? 'm:' + c.id : ids.join(','),
  };
}
function crawlCandCmp(a, b) {
  return a.step - b.step || a.rank - b.rank || a.closed - b.closed || a.unk - b.unk || a.km - b.km || crawlIdCmp(a.tie, b.tie);
}
// At least need of b's stops aren't in a.
function crawlDiffer(a, b, need) {
  return b.filter((id) => !a.includes(id)).length >= need;
}
function crawlNeed(n) {
  return Math.ceil(n / 2);
}
function crawlSeq(o) {
  const net = crawlNet();
  const by = new Map();
  net.list.forEach((s) => {
    if (o.only && !o.only.has(s.id)) return;
    const d = o.start ? dist(o.start.lat, o.start.lng, s.lat, s.lng) : 0;
    const k = Math.floor(d / CRAWL_STEP_KM);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push({ s, d });
  });
  const rings = [...by.keys()]
    .sort((a, b) => a - b)
    .map((k) => ({ k, firsts: by.get(k).sort((x, y) => x.d - y.d || crawlIdCmp(x.s.id, y.s.id)) }));
  const mem = o.members ? crawlMemberCands(o) : [];
  return { o, net, rings, mem, first: undefined };
}
// The first crawl in the order that differs in at least half its stops from
// each crawl in avoid (lists of stop ids), or null. Members' crawls are
// sorted already; the app's own are searched for ring by ring, nearest
// first, and win only in a nearer ring than the best member's.
function crawlSeqFind(L, avoid) {
  const need = crawlNeed(L.o.n);
  const m = L.mem.find((x) => avoid.every((a) => crawlDiffer(a, x.ids, need))) || null;
  for (const r of L.rings) {
    if (m && r.k >= m.step) break;
    const f = crawlFind({ start: L.o.start, n: L.o.n, now: L.o.now, net: L.net, firsts: r.firsts, only: L.o.only, avoids: avoid, need });
    if (f) return crawlCand(f.ids, L.o, 'app');
  }
  return m;
}
function crawlSeqFirst(L) {
  if (L.first === undefined) L.first = crawlSeqFind(L, []);
  return L.first;
}
// Show another crawl: the next in the order that differs enough from every
// crawl shown since the start (round), and from the one on screen (ids).
// None left: the first one again. { cand, again } or null when there's no
// other crawl at all.
function crawlSeqNext(L, round, ids) {
  const c = crawlSeqFind(L, round.concat([ids]));
  if (c) return { cand: c, again: false };
  const need = crawlNeed(L.o.n);
  const f = crawlSeqFirst(L);
  if (f && crawlDiffer(ids, f.ids, need)) return { cand: f, again: true };
  const o = crawlSeqFind(L, [ids]);
  return o ? { cand: o, again: true } : null;
}
// Members' crawls that can be suggested, in order. Only ones that work: others
// can see it, every stop still on the map, open for business and not marked
// Hết bia now, no leg over 2 km, as many stops as asked for. Never my own
// (they're under My crawls), one from someone I've blocked, or one I've
// reported on this phone.
function crawlMemberOk(c, n) {
  if (!c || !c.is_public || c.ids.length !== n) return false;
  if (cur && c.owner_id === cur.id) return false;
  if (isBlocked(c.owner_id)) return false;
  if (!c.ids.every((id) => crawlUsable(crawlSpot(id)))) return false;
  return !crawlLegs(c.ids, null).some((k) => k > CRAWL_FAR_KM);
}
function crawlMemberCands(o) {
  const rep = crawlReportedIds();
  return (_cwPublic || [])
    .filter((c) => !rep.includes(c.id) && crawlMemberOk(c, o.n))
    .map((c) => crawlCand(c.ids, o, c.is_featured ? 'picked' : 'member', c))
    .sort(crawlCandCmp);
}
function crawlReportedIds() {
  try {
    const a = JSON.parse(lsGet(CRAWL_REP_KEY) || '[]');
    return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : [];
  } catch (e) {
    return [];
  }
}
// Straight-line km from each stop to the next (and from the start, if given).
function crawlLegs(ids, start) {
  const out = [];
  let prev = start || null;
  ids.forEach((id) => {
    const s = crawlSpot(id);
    out.push(s && prev ? dist(prev.lat, prev.lng, s.lat, s.lng) : 0);
    if (s) prev = s;
  });
  return out;
}
function crawlKm(ids) {
  return crawlLegs(ids, null).reduce((a, b) => a + b, 0);
}
// "4 spots, about 1.2 km, all on foot" (no "all on foot" with a leg over 2 km).
function crawlLine(ids) {
  const n = ids.length;
  if (n < 2) return n ? '1 spot' : 'No spots yet';
  const far = crawlLegs(ids, null).some((k) => k > CRAWL_FAR_KM);
  return n + (n === 1 ? ' spot' : ' spots') + ', about ' + crawlKmText(crawlKm(ids)) + (far ? '' : ', all on foot');
}
// A stop's spot, unless the database no longer has it.
function crawlSpot(id) {
  return _cwGone.has(id) ? null : byId(id);
}
// What a stop is when you get there (t minutes after now): 'gone', 'lost',
// 'shut' (closed for now), 'hetbia', 'closed' (by its hours), 'open' or 'unknown'.
function crawlState(s, t, now) {
  if (!s) return 'gone';
  if (s.status === 'perm_closed') return 'lost';
  if (s.status !== 'active') return 'shut';
  if (hetBiaActive(s)) return 'hetbia';
  const o = crawlOpenAt(s, hanoiClock(now) + t / 60);
  return o === null ? 'unknown' : o ? 'open' : 'closed';
}
// Can't be a stop tonight at all (closed by its hours is fine: you choose when).
function crawlBad(st) {
  return st === 'gone' || st === 'lost' || st === 'shut' || st === 'hetbia';
}
// Does the crawl still work with test[i] in place? A later stop that was fine
// must stay fine. { closed, unk, km } or null.
function crawlFits(test, i, x, before) {
  const t = crawlTimes(test, x);
  let closed = 0,
    unk = 0;
  for (let j = 0; j < test.length; j++) {
    const st = crawlState(crawlSpot(test[j]), t[j], x.now);
    if (j === i && crawlBad(st)) return null;
    if (j > i && crawlBad(st) && !crawlBad(before[j])) return null;
    if (st === 'closed') closed++;
    if (st === 'unknown') unk++;
  }
  const legs = crawlLegs(test, x.start);
  return { closed, unk, km: legs.reduce((a, b) => a + b, 0) };
}
// The other spots that fit at stop i, by the same rules, best first.
// x: { start, firstKm, fixedFirst, now, also (stops left out too) }.
function crawlAlts(ids, i, x) {
  if (i === 0 && x.fixedFirst) return [];
  const prev = i > 0 ? crawlSpot(ids[i - 1]) : null,
    next = i < ids.length - 1 ? crawlSpot(ids[i + 1]) : null;
  let centre = prev,
    r = CRAWL_HOP_KM;
  if (!prev && x.start && x.firstKm) {
    centre = x.start;
    r = x.firstKm;
  } else if (!prev) centre = next || crawlSpot(ids[i]);
  if (!centre) return [];
  const t0 = crawlTimes(ids, x);
  const before = ids.map((id, j) => crawlState(crawlSpot(id), t0[j], x.now));
  const out = [];
  spots.forEach((s) => {
    if (!crawlUsable(s) || ids.includes(s.id) || (x.also && x.also.includes(s.id))) return;
    if (x.only && !x.only.has(s.id)) return;
    if (dist(centre.lat, centre.lng, s.lat, s.lng) > r) return;
    if (next && dist(s.lat, s.lng, next.lat, next.lng) > CRAWL_HOP_KM) return;
    const test = ids.slice();
    test[i] = s.id;
    const v = crawlFits(test, i, x, before);
    if (v) out.push({ id: s.id, closed: v.closed, unk: v.unk, km: v.km });
  });
  out.sort((a, b) => a.closed - b.closed || a.unk - b.unk || a.km - b.km || crawlIdCmp(a.id, b.id));
  return out.map((a) => a.id);
}
// Swap: the next spot for stop i (the one there now first, if it's fine, then
// the others in turn, then round again). null when there's nothing to swap to.
function crawlNextSwap(ids, i, x) {
  const key = (ids[i - 1] || '^') + '>' + i + '>' + (ids[i + 1] || '$');
  let c = _cwCyc[key];
  if (!c || !c.includes(ids[i])) {
    const t = crawlTimes(ids, x);
    const ok = !crawlBad(crawlState(crawlSpot(ids[i]), t[i], x.now));
    c = _cwCyc[key] = (ok ? [ids[i]] : []).concat(crawlAlts(ids, i, x));
  }
  const k = c.indexOf(ids[i]);
  const nx = c[(k + 1) % c.length];
  return nx && nx !== ids[i] ? nx : null;
}
// A spot nearby that could take a stop's place tonight (the best one), or null:
// open for business, not in the crawl, within 1 km of the stop.
function crawlNearbySwap(ids, i, now) {
  const here = crawlSpot(ids[i]) || crawlSpot(ids[i - 1]) || crawlSpot(ids[i + 1]);
  if (!here) return null;
  const x = { start: null, firstKm: null, fixedFirst: false, now };
  const alts = crawlAlts(ids, i, x);
  if (alts.length) return alts[0];
  // The neighbours may be too far apart to fit the usual walk: the nearest
  // spot to this one will do.
  let best = null;
  spots.forEach((s) => {
    if (!crawlUsable(s) || ids.includes(s.id)) return;
    const d = dist(here.lat, here.lng, s.lat, s.lng);
    if (d <= CRAWL_HOP_KM && (!best || d < best.d - 1e-9 || (Math.abs(d - best.d) < 1e-9 && crawlIdCmp(s.id, best.id) < 0)))
      best = { id: s.id, d };
  });
  return best ? best.id : null;
}
// What a stop's hours say now, never a time to go: "Open until 11pm", "Closed
// now, opens 5pm", "Open all day"; null when the hours are unknown.
function crawlHoursNow(s) {
  const st = hoursState(s);
  if (st === 'allday') return 'Open all day';
  if (st === 'open' || st === 'closing') return 'Open until ' + fmtHr(s.closeH);
  if (st === 'closed') return 'Closed now, opens ' + fmtHr(s.openH);
  return null;
}
function crawlPrice(s) {
  return s && spotHasPrice(s) ? ' · ' + esc(priceK(s.pricePerGlass)) : '';
}
// A suggested or shared stop: its hours now, or what's wrong with it.
function crawlMeta(s, st) {
  const words = {
    gone: 'Not on the map any more',
    lost: 'Closed for good',
    shut: 'Temporarily closed',
    hetbia: 'Marked Hết bia today',
    unknown: 'We don’t know the hours yet',
  };
  if (words[st]) return words[st] + (st === 'shut' ? crawlPrice(s) : '');
  return esc(crawlHoursNow(s) || '') + crawlPrice(s);
}
// A stop in a saved crawl: "Opens 5pm · 15k", "Open all day", "Hours not confirmed".
function crawlMineMeta(s) {
  if (!s) return 'Not on the map any more';
  if (s.status === 'perm_closed') return 'Closed for good';
  if (s.status !== 'active') return 'Temporarily closed' + crawlPrice(s);
  if (!hoursKnown(s)) return 'Hours not confirmed';
  const st = hoursStateAt(s, 0);
  return (st === 'allday' ? 'Open all day' : 'Opens ' + fmtHr(s.openH)) + crawlPrice(s);
}
// Where the plan starts from, for the rules: { start, firstKm, fixedFirst, now }.
function crawlPlanCtx(c) {
  const sug = c.kind === 'me' || c.kind === 'map';
  return {
    start: sug ? c.start : null,
    // Stop 1 may be any spot as near as the one suggested (in its 1 km step).
    firstKm: sug ? Math.max(CRAWL_FIRST_KM, ((c.cand ? c.cand.step : 0) + 1) * CRAWL_STEP_KM) : null,
    fixedFirst: false,
    now: c.now,
    only: c.only || null,
  };
}
// The area for a title: "Tây Hồ", "Cát Bà, Hải Phòng".
function crawlArea(ids) {
  return crawlAreaOf(crawlSpot(ids[0]));
}
// A spot's area: in Hanoi its area ("Ba Đình", also before the places are
// read), elsewhere its place, as in the rest of the app.
function crawlAreaOf(s) {
  if (!s) return '';
  if (!placeOf(s) && URBAN_DISTRICTS.includes(s.district)) return s.district;
  return spotWhere(s) || '';
}
// A short message for screen readers (the panel redraws, so it can't hold it).
function crawlSay(t) {
  const live = document.getElementById('msLive');
  if (live) live.textContent = t;
}
// A stop's name: its page, over the crawl (Back comes back here).
function crawlOpenSpot(id) {
  if (crawlSpot(id)) showDetail(id);
}
function crawlClose() {
  _cw = null;
  _cwView = '';
  _cwSub = '';
  _cwMine = null;
  closePage();
}
// The crawl panel, in the side panel (the sheet on phones, with the map still
// showing above it, not dimmed). sig: the Back entry ('crawl' unless given).
function crawlPanel(cls, html, focusSel, sig) {
  navPush(sig || 'crawl');
  if (cls !== 'cw-plan') crawlHereShow(false);
  openSidebar();
  setSheetDim(null);
  const isl = document.getElementById('floatingIsland');
  if (isl && isPhoneLayout()) isl.style.display = 'none';
  const body = document.getElementById('sidebarBody');
  const again = !!body.querySelector(':scope > .crawl-panel.' + cls);
  const sc = again ? body.querySelector('.cw-scroll') : null;
  const top = sc ? sc.scrollTop : 0;
  body.innerHTML = `<div class="panel crawl-panel ${cls}">${html}</div>`;
  const sc2 = body.querySelector('.cw-scroll');
  if (sc2 && again) sc2.scrollTop = top;
  if (!again) document.getElementById('sidebar').scrollTop = 0;
  const f = focusSel && body.querySelector(focusSel);
  const el = f || (!again && body.querySelector('.cw-title'));
  if (el) el.focus({ preventScroll: !!f });
}
function crawlShown(cls) {
  return !!document.querySelector('#sidebarBody > .crawl-panel.' + cls);
}
// Back to the crawl from a spot opened from it (the popstate handler).
function crawlRestore() {
  _cwSub = '';
  if (_cwPick) crawlPickOff();
  if (_cwView === 'on' && crawlRunNow() && !_run.ended) return crawlShowOn();
  if (_cwView === 'end' && _cwEnd) return crawlShowEnd();
  if (_cwView === 'mine' && _cwMine) return crawlShowMine();
  if (_cwView === 'plan' && _cw && _cw.kind !== 'wait') return crawlShowPlan();
  if (_cwView === 'home') return crawlHome();
  closePage();
}
function crawlXHTML(fn) {
  return `<button type="button" class="hub-x" onclick="${fn || 'crawlClose()'}" aria-label="Close">${ic('close')}</button>`;
}
// The numbered pins of a crawl, small: (1)···(2)···(3).
function crawlChainHTML(n) {
  let h = '';
  for (let i = 0; i < Math.min(n, CRAWL_MAX); i++) h += (i ? '<span class="cw-chain-dots"></span>' : '') + `<span class="cw-chain-n">${i + 1}</span>`;
  return n ? `<span class="cw-chain" aria-hidden="true">${h}</span>` : '';
}
// "28 Dec" from '2026-12-28'.
function crawlDayText(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || ''));
  if (!m) return '';
  return +m[3] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1];
}
// "18:05" on Hanoi's clock.
function crawlHanoiTime(t) {
  const ms = typeof t === 'number' ? t : Date.parse(t);
  if (!isFinite(ms)) return '';
  const d = new Date(ms + 7 * 3600000);
  const p = (n) => (n < 10 ? '0' : '') + n;
  return p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
}

/* ── Saved crawls ──
   A list with kind 'crawl' and its stops in list_items (position = order).
   An older database without crawls: every list is a list, nothing shows here,
   and saving one says it isn't ready yet. */
const CRAWL_NOT_READY = "This isn't ready yet. Please try again later.";
// The database doesn't know crawls yet (an older one): the column, table or
// function can't be found.
function crawlMissing(e) {
  if (!e) return false;
  const m = [e.message, e.details, e.hint].join(' ');
  return (
    ['PGRST204', 'PGRST202', 'PGRST205', '42703', '42883', '42P01'].includes(e.code) ||
    /column .*kind|kind.* column|complete_crawl|crawl_completions/i.test(m)
  );
}
// What to say when saving a crawl didn't work.
function crawlSaveMsg(e) {
  if (crawlMissing(e)) return CRAWL_NOT_READY;
  if (dbDown(e)) return OFFLINE_MSG;
  if (/crawl_full/.test((e && e.message) || '')) return 'This crawl is full: 8 spots is the most.';
  return "Couldn't save that. Please try again.";
}
function crawlFromRow(l, items) {
  const rows = (items || []).slice().sort((a, b) => (+a.position || 0) - (+b.position || 0) || crawlIdCmp(a.spot_id, b.spot_id));
  const ids = [],
    pos = {};
  rows.forEach((r) => {
    if (Object.prototype.hasOwnProperty.call(pos, r.spot_id)) return;
    ids.push(String(r.spot_id));
    pos[r.spot_id] = +r.position || 0;
  });
  return {
    id: l.id,
    name: (l.name || '').trim() || 'My crawl',
    is_public: !!l.is_public,
    is_featured: !!l.is_featured,
    owner_id: l.owner_id,
    created_at: l.created_at,
    ids,
    pos,
  };
}
// The stops of these crawl rows, read in one go. Throws if they can't be read.
async function crawlWithItems(rows) {
  if (!rows.length) return [];
  const { data, error } = await db
    .from('list_items')
    .select('list_id,spot_id,position')
    .in(
      'list_id',
      rows.map((l) => l.id),
    )
    .order('position', { ascending: true });
  if (error) throw error;
  const by = {};
  (data || []).forEach((r) => (by[r.list_id] = by[r.list_id] || []).push(r));
  return rows.map((l) => crawlFromRow(l, by[l.id]));
}
// Someone's crawls, newest first (theirs only, with private ones if asked).
// Throws when they can't be read.
async function fetchCrawlsFor(uid, includePrivate) {
  const { data, error } = await db.from('lists').select('*').eq('owner_id', uid).order('created_at', { ascending: false });
  if (error) throw error;
  const rows = (data || []).filter((l) => l.kind === 'crawl' && (includePrivate || l.is_public));
  return crawlWithItems(rows);
}
// Mine, with the last night each was completed. null if they can't be read.
async function crawlLoadMine() {
  if (!cur) return (_myCrawls = null);
  const uid = cur.id;
  try {
    const [list, done] = await Promise.all([
      fetchCrawlsFor(uid, true),
      Promise.resolve(
        db.from('crawl_completions').select('list_id,night').eq('user_id', uid).order('night', { ascending: false }).limit(500),
      ).then(
        (r) => (r && !r.error ? r.data || [] : []),
        () => [],
      ),
    ]);
    if (!cur || cur.id !== uid) return null;
    _cwDoneOn = {};
    done.forEach((r) => {
      if (r.list_id && (!_cwDoneOn[r.list_id] || r.night > _cwDoneOn[r.list_id])) _cwDoneOn[r.list_id] = r.night;
    });
    _myCrawls = list;
    return list;
  } catch (e) {
    return null;
  }
}
// Crawls others can see, with their stops, in one request: only when Bia crawl
// opens, never at the app's start (and not while the database can't be
// reached). Picked by Bác Hơi comes from the same answer. If they can't be
// read, the app's own suggestions still work.
function crawlLoadPublic(again) {
  if (_cwPublicP && !again) return _cwPublicP;
  if (liveDown()) {
    _cwPublic = _cwPublic || [];
    _cwFeatured = _cwFeatured || [];
    return Promise.resolve(_cwPublic);
  }
  const p = Promise.resolve(
    db
      .from('lists')
      .select('id,name,owner_id,is_public,is_featured,created_at,kind,list_items(spot_id,position)')
      .eq('kind', 'crawl')
      .eq('is_public', true)
      .order('created_at', { ascending: false })
      .limit(1000),
  )
    .then(({ data, error }) => {
      if (error) throw error;
      _cwPublic = (data || [])
        .filter((l) => l && l.kind === 'crawl' && l.is_public)
        .map((l) => crawlFromRow(l, Array.isArray(l.list_items) ? l.list_items : []));
      _cwFeatured = _cwPublic.filter((c) => c.is_featured);
      return _cwPublic;
    })
    .catch((e) => {
      // Refused for another reason than the database being out of reach: the
      // same crawls in two steps, the lists and then their stops.
      if (!dbDown(e)) return crawlLoadPublicApart(e);
      _cwPublic = _cwPublic || [];
      return crawlLoadFeatured().then(() => _cwPublic);
    });
  _cwPublicP = p;
  p.then(() => {
    if (_cwPublicP === p) _cwPublicP = null;
  });
  return p;
}
// The crawls others can see, read apart: the lists on their own, then their
// stops 100 crawls at a time (each answer stays under the database's 1,000
// rows). One warning in the console says it happened. If this fails too:
// the picked ones only, as before.
async function crawlLoadPublicApart(why) {
  console.warn('Bia crawl: reading shared crawls in one request failed, reading them in two steps.', (why && (why.code || why.message)) || why);
  try {
    const { data, error } = await db
      .from('lists')
      .select('*')
      .eq('kind', 'crawl')
      .eq('is_public', true)
      .order('created_at', { ascending: false })
      .limit(1000);
    if (error) throw error;
    const rows = (data || []).filter((l) => l && l.kind === 'crawl' && l.is_public);
    const out = [];
    for (let i = 0; i < rows.length; i += 100) out.push(...(await crawlWithItems(rows.slice(i, i + 100))));
    _cwPublic = out;
    _cwFeatured = out.filter((c) => c.is_featured);
    return _cwPublic;
  } catch (e) {
    _cwPublic = _cwPublic || [];
    return crawlLoadFeatured().then(() => _cwPublic);
  }
}
async function crawlLoadFeatured() {
  try {
    const { data, error } = await db.from('lists').select('*').eq('is_featured', true).order('created_at', { ascending: false });
    if (error) throw error;
    // Picked, and still one others can see (an owner can make a picked crawl
    // private; then it leaves, and may come back if it's made public again).
    _cwFeatured = await crawlWithItems((data || []).filter((l) => l.kind === 'crawl' && l.is_public));
  } catch (e) {
    _cwFeatured = _cwFeatured || [];
  }
  return _cwFeatured;
}
// One crawl, anyone's (if they may see it). { c } or { none } or { down }.
async function crawlFetch(id) {
  try {
    const { data, error } = await db.from('lists').select('*').eq('id', id).maybeSingle();
    if (error) return dbDown(error) ? { down: true } : { none: true };
    if (!data || data.kind !== 'crawl') return { none: true, list: data || null };
    const [c] = await crawlWithItems([data]);
    return { c };
  } catch (e) {
    return { down: true };
  }
}
function crawlMineById(id) {
  return (_myCrawls || []).find((c) => c.id === id) || null;
}
// "My crawl", then "My crawl 2", "My crawl 3"…: the first one not taken.
function crawlNewName() {
  const taken = new Set((_myCrawls || []).map((c) => c.name.trim().toLowerCase()));
  if (!taken.has('my crawl')) return 'My crawl';
  for (let n = 2; ; n++) if (!taken.has('my crawl ' + n)) return 'My crawl ' + n;
}
// A new crawl of mine, with these stops (it may have none). Either it's all
// saved or nothing is: if the stops can't be saved, the crawl goes again.
// { c } or { error }.
async function crawlCreate(name, ids) {
  const { data, error } = await db
    .from('lists')
    .insert({ owner_id: cur.id, name, description: '', is_public: false, kind: 'crawl' })
    .select()
    .single();
  if (error || !data) return { error: error || {} };
  if (data.kind !== 'crawl') {
    // An older database ignored the kind: it would be an ordinary list.
    await Promise.resolve(db.from('lists').delete().eq('id', data.id)).catch(() => {});
    return { error: { code: 'PGRST204', message: 'kind column' } };
  }
  if (ids.length) {
    const r = await Promise.resolve(
      db.from('list_items').insert(ids.map((spot_id, i) => ({ list_id: data.id, spot_id, position: i }))),
    ).catch((e) => ({ error: e || {} }));
    if (r.error) {
      await Promise.resolve(db.from('lists').delete().eq('id', data.id)).catch(() => {});
      return { error: r.error };
    }
  }
  const c = crawlFromRow(data, ids.map((spot_id, i) => ({ spot_id, position: i })));
  _myCrawls = [c].concat((_myCrawls || []).filter((x) => x.id !== c.id));
  return { c };
}

/* ── The crawl home ── */
// From Discover: the crawl running now (Carry on), Suggest one near me and
// Make my own crawl (with saved crawls, Make my own crawl first), My crawls
// (signed in), Picked by Bác Hơi and Explore an area. A section with nothing
// in it isn't shown.
function crawlFromDiscover() {
  crawlHome();
}
let _cwHomeSeq = 0;
let _cwAreasAll = false; // Explore an area: Show more areas was tapped
const CRAWL_AREAS_FIRST = 5;
const CRAWL_HAS_KEY = 'bhCrawlHas'; // whose crawls this phone last saw were there
function crawlHome(focusSel) {
  _cwView = 'home';
  _cwSub = '';
  _cw = null;
  _cwMine = null;
  if (_cwPick) crawlPickOff();
  crawlMapOff();
  crawlPanel('cw-home', crawlHomeHTML(), focusSel, 'crawls');
  const seq = ++_cwHomeSeq;
  const redraw = () => {
    if (seq !== _cwHomeSeq || _cwView !== 'home' || !crawlShown('cw-home')) return;
    const a = document.activeElement;
    const keep = a && a.id ? '#' + a.id : null;
    crawlPanel('cw-home', crawlHomeHTML(true), keep, 'crawls');
  };
  Promise.all([cur ? crawlLoadMine() : null, crawlLoadPublic(true)]).then(redraw);
  // Explore an area goes nearest first: from where you are if location is
  // already allowed (never asked for here), else the middle of the map.
  if (!crawlMeFresh() && !_cwMe)
    crawlWhereQuiet().then((p) => {
      if (!p || _cwMe) return;
      _cwMe = { lat: p.lat, lng: p.lng, at: Date.now() };
      redraw();
    });
}
// Has this person saved a crawl? Known once their crawls are read; until then,
// what this phone saw last time (so the buttons don't swap round).
function crawlHasMine() {
  if (!cur) return false;
  if (_myCrawls) {
    lsSet(CRAWL_HAS_KEY, _myCrawls.length ? cur.id : null);
    return _myCrawls.length > 0;
  }
  return lsGet(CRAWL_HAS_KEY) === cur.id;
}

/* ── Explore an area ──
   One card per area where the app can make a crawl of 5 spots inside it (else
   4): its Hanoi area, or elsewhere its place, as in the rest of the app. The
   nearest area first. A new area shows by itself once it has enough spots.
   A tap opens that crawl as a plan, with Show another crawl inside the area. */
let _cwAreas = null; // { key, list }
function crawlAreaSpots(net) {
  const by = new Map();
  net.list.forEach((s) => {
    const a = crawlAreaOf(s);
    if (!a || a === 'Hanoi') return; // Outer Hanoi with no place yet: no area to name
    if (!by.has(a)) by.set(a, new Set());
    by.get(a).add(s.id);
  });
  return by;
}
// Every area's crawl: [{ area, n, ids }], worked out once a minute at most.
function crawlAreasAll() {
  const now = Date.now();
  const key = spots.length + '|' + Math.floor(now / 60000);
  if (_cwAreas && _cwAreas.key === key && _cwAreas.spots === spots) return _cwAreas.list;
  const net = crawlNet();
  const list = [];
  crawlAreaSpots(net).forEach((only, area) => {
    if (only.size < 4) return;
    const firsts = net.list.filter((s) => only.has(s.id)).map((s) => ({ s, d: 0 }));
    firsts.sort((x, y) => crawlIdCmp(x.s.id, y.s.id));
    for (const n of [5, 4]) {
      const f = only.size >= n && crawlFind({ start: null, n, now, net, firsts, only });
      if (f) {
        list.push({ area, n, ids: f.ids });
        break;
      }
    }
  });
  _cwAreas = { key, spots, list };
  return list;
}
// Nearest first, from where you are (if known) or the middle of the map.
function crawlAreasNear() {
  const me = crawlMeFresh() || (_cwMe ? { lat: _cwMe.lat, lng: _cwMe.lng } : null);
  const from = me || crawlMapMiddle();
  return crawlAreasAll()
    .map((a) => ({ ...a, d: Math.min(...a.ids.map((id) => crawlSpot(id)).filter(Boolean).map((s) => dist(from.lat, from.lng, s.lat, s.lng))) }))
    .sort((x, y) => x.d - y.d || x.area.localeCompare(y.area, 'vi'));
}
function crawlAreasHTML() {
  const list = crawlAreasNear();
  if (!list.length) return '';
  const shown = _cwAreasAll ? list : list.slice(0, CRAWL_AREAS_FIRST);
  return (
    '<h3 class="cw-sec cw-sec2">Explore an area</h3><p class="cw-secsub">Spots close together, nearest area first.</p>' +
    shown
      .map(
        (a, i) =>
          `<button type="button" class="cw-card" id="cwArea-${i}" onclick="crawlExplore('${jsStr(a.area)}')">` +
          `<span class="cw-card-t"><b>${esc(a.area)}</b><span class="cw-card-sub">${esc(crawlLine(a.ids).replace(/, all on foot$/, ''))}</span>${crawlChainHTML(a.ids.length)}</span>` +
          ic('next', 'cw-card-go') +
          '</button>',
      )
      .join('') +
    (shown.length < list.length ? '<button type="button" class="btn-line cw-big cw-moreareas" id="cwMoreAreas" onclick="crawlMoreAreas()">Show more areas</button>' : '')
  );
}
function crawlMoreAreas() {
  _cwAreasAll = true;
  crawlPanel('cw-home', crawlHomeHTML(true), '#cwArea-' + CRAWL_AREAS_FIRST, 'crawls');
}
// An area's crawl, as a plan: "Bia crawl in Hoàn Kiếm".
function crawlExplore(area) {
  const net = crawlNet();
  const only = crawlAreaSpots(net).get(area);
  const a = crawlAreasAll().find((x) => x.area === area);
  if (!only || !a) return crawlHome();
  _cwAsk++;
  const c = { kind: 'area', area, start: null, now: Date.now(), want: a.n, seqs: {}, only, plans: {} };
  _cw = c;
  const first = crawlSeqFirst(crawlSeqOf(c, a.n));
  crawlUse(c, first, a.n);
  crawlShowPlan();
}
function crawlHomeHTML(loaded) {
  const r = crawlRunNow();
  let run = '';
  if (r) {
    const n = r.ids.filter((id) => r.done[id]).length;
    run =
      '<div class="cw-runcard"><span class="cw-runcard-t"><b>' +
      esc(r.name || 'Tonight’s crawl') +
      '</b><span>' +
      n +
      ' of ' +
      r.ids.length +
      ' checked in</span></span><button type="button" class="btn-gold cw-carry" id="cwCarry" onclick="crawlCarryOn()">Carry on</button></div>';
  }
  const mine = cur ? _myCrawls : null;
  let mineHTML = '';
  if (cur && !loaded && !mine) mineHTML = '<h3 class="cw-sec">My crawls</h3><div class="cw-card sk-card" aria-hidden="true"><span class="sk sk-line"></span></div>';
  else if (mine && mine.length) mineHTML = '<h3 class="cw-sec">My crawls</h3>' + mine.map((c) => crawlCardHTML(c, true)).join('');
  const feat = (_cwFeatured || []).filter((c) => c.ids.length >= CRAWL_MIN);
  const featHTML = feat.length ? '<h3 class="cw-sec">Picked by Bác Hơi</h3>' + feat.map((c) => crawlCardHTML(c)).join('') : '';
  // Someone new (or signed out): Suggest one near me first, in gold.
  const has = crawlHasMine();
  const sug = `<button type="button" class="${has ? 'btn-line' : 'btn-gold'} cw-big" id="cwSuggest" onclick="crawlSuggest()">${ic('locate')} Suggest one near me</button>`;
  const own = `<button type="button" class="${has ? 'btn-gold' : 'btn-line'} cw-big" id="cwNew" onclick="crawlNew()">${ic('addspot')} Make my own crawl</button>`;
  return (
    '<div class="cw-scroll"><div class="cw-head"><div class="cw-head-t"><h2 class="cw-title" tabindex="-1">Bia crawl</h2>' +
    '<p class="cw-sub">A few spots, all on foot.</p></div>' +
    crawlXHTML() +
    '</div>' +
    run +
    (has ? own + sug : sug + own) +
    mineHTML +
    featHTML +
    crawlAreasHTML() +
    '</div>'
  );
}
function crawlCardHTML(c, mine) {
  const known = c.ids.filter((id) => crawlSpot(id));
  const line = c.ids.length ? crawlLine(known.length ? known : c.ids).replace(/, all on foot$/, '') : 'No spots yet';
  const done = mine && _cwDoneOn[c.id] ? `<span class="cw-card-done">${ic('checkin-full')} Completed ${crawlDayText(_cwDoneOn[c.id])}</span>` : '';
  return (
    `<button type="button" class="cw-card" id="cwCard-${esc(c.id)}" onclick="crawlOpenSaved('${jsStr(c.id)}')">` +
    `<span class="cw-card-t"><b>${esc(c.name)}</b><span class="cw-card-sub">${esc(line)}</span>${done}${crawlChainHTML(c.ids.length)}</span>` +
    ic('next', 'cw-card-go') +
    '</button>'
  );
}
function crawlCarryOn() {
  const r = crawlRunNow();
  if (!r) return crawlHome();
  r.ended = false;
  crawlSave();
  crawlShowOn(true);
}
// Suggest one near me: asks where you are (the tap is the reason). Refused, or
// not known within 6 seconds: from the middle of the map, and it says so.
let _cwMe = null; // { lat, lng, at }: where you were, from Near me
let _cwAsk = 0;
function crawlSuggest() {
  crawlMode('me');
}
// Near me or On the map (the two buttons at the top of a suggestion).
function crawlMode(mode) {
  // Members' crawls are read when Bia crawl opens; if that's still under way
  // (or hasn't happened), it's waited for, a moment at most.
  let pub = null;
  if (_cwPublic === null || _cwPublicP) {
    const pr = crawlLoadPublic();
    // Offline it's settled at once (none): nothing to wait for.
    if (_cwPublic === null || _cwPublicP) pub = pr;
  }
  const me = mode === 'me' ? crawlMeFresh() : null;
  if (!pub && (mode === 'map' || me)) return crawlPlanFrom(mode, me || crawlViewMiddle());
  const seq = ++_cwAsk;
  _cw = { kind: 'wait' };
  _cwView = 'plan';
  crawlHereShow(false);
  crawlPanel('cw-plan', crawlWaitHTML());
  const at = mode === 'map' ? Promise.resolve(crawlViewMiddle()) : me ? Promise.resolve(me) : crawlAskWhere();
  const pubWait = pub ? Promise.race([pub, new Promise((r) => setTimeout(r, CRAWL_ASK_MS))]) : null;
  Promise.all([at, pubWait]).then(([p]) => {
    if (seq !== _cwAsk || !_cw || _cw.kind !== 'wait' || _cwView !== 'plan') return;
    if (mode === 'map') crawlPlanFrom('map', p);
    else if (p) crawlPlanFrom('me', p);
    else crawlPlanFrom('map', crawlViewMiddle(), { noLoc: true });
  });
}
// Where you are, if it's known and fresh: Near me on the map, or a reading
// from the last 5 minutes.
function crawlMeFresh() {
  if (window._meWatcher && window._me) return { lat: window._me[0], lng: window._me[1] };
  if (_cwMe && Date.now() - _cwMe.at < CRAWL_ME_MS) return { lat: _cwMe.lat, lng: _cwMe.lng };
  return null;
}
// Asks for your position: null if refused or not known within 6 seconds (a
// reading that comes later is kept for the next time).
function crawlAskWhere() {
  if (!navigator.geolocation) return Promise.resolve(null);
  return new Promise((res) => {
    const tm = setTimeout(() => res(null), CRAWL_ASK_MS);
    try {
      navigator.geolocation.getCurrentPosition(
        (p) => {
          _cwMe = { lat: p.coords.latitude, lng: p.coords.longitude, at: Date.now() };
          clearTimeout(tm);
          res({ lat: _cwMe.lat, lng: _cwMe.lng });
        },
        () => {
          clearTimeout(tm);
          res(null);
        },
        { enableHighAccuracy: false, timeout: CRAWL_ASK_MS, maximumAge: CRAWL_ME_MS },
      );
    } catch (e) {
      clearTimeout(tm);
      res(null);
    }
  });
}
function crawlWaitHTML() {
  return (
    '<div class="cw-scroll"><div class="cw-head"><h2 class="cw-title" tabindex="-1">Bia crawl</h2>' +
    crawlXHTML() +
    '</div><p class="cw-sub" role="status">' +
    ic('wait', 'ic-spin') +
    ' Finding spots close together…</p></div>'
  );
}
// Your position, only if location is already allowed (or Near me is on); null
// otherwise, or if it takes longer than CRAWL_LOC_MS.
function crawlWhereQuiet() {
  if (window._me) return Promise.resolve({ lat: window._me[0], lng: window._me[1] });
  if (!navigator.geolocation || !navigator.permissions || !navigator.permissions.query) return Promise.resolve(null);
  return navigator.permissions.query({ name: 'geolocation' }).then(
    (st) => {
      if (st.state !== 'granted') return null;
      return new Promise((res) => {
        const tm = setTimeout(() => res(null), CRAWL_LOC_MS);
        navigator.geolocation.getCurrentPosition(
          (p) => {
            clearTimeout(tm);
            res({ lat: p.coords.latitude, lng: p.coords.longitude });
          },
          () => {
            clearTimeout(tm);
            res(null);
          },
          { enableHighAccuracy: false, timeout: CRAWL_LOC_MS, maximumAge: 120000 },
        );
      });
    },
    () => null,
  );
}
function crawlMapMiddle() {
  const c = map.getCenter();
  return { lat: c.lat, lng: c.lng };
}
// The part of the map you can see: above the sheet on phones (as tall as a
// suggestion's sheet), beside the side panel on computers. Screen pixels.
function crawlViewRect() {
  const mr = map.getContainer().getBoundingClientRect();
  const r = { left: mr.left, top: mr.top, right: mr.right, bottom: mr.bottom, map: mr };
  const sb = document.getElementById('sidebar');
  if (isPhoneLayout()) r.bottom = Math.max(r.top + 40, Math.min(r.bottom, innerHeight - crawlSugSheetH()));
  else if (sb && !document.documentElement.classList.contains('side-hidden')) {
    const s = sb.getBoundingClientRect();
    if (s.width && s.left < r.right && s.right > r.left) {
      if (s.left + s.width / 2 > (r.left + r.right) / 2) r.right = Math.max(r.left + 40, s.left);
      else r.left = Math.min(r.right - 40, s.right);
    }
  }
  return r;
}
// Phones: a suggestion's sheet, in pixels (as styles.css sizes it): as tall as
// the plan's (62%), or 560 px for its controls, leaving 210 px of map.
function crawlSugSheetH() {
  return Math.round(Math.min(innerHeight - CRAWL_SUG_MAP, Math.max(innerHeight * 0.62, CRAWL_SUG_PX)));
}
// The middle of that part.
function crawlViewMiddle() {
  const r = crawlViewRect();
  const p = map.containerPointToLatLng([(r.left + r.right) / 2 - r.map.left, (r.top + r.bottom) / 2 - r.map.top]);
  return { lat: p.lat, lng: p.lng };
}
// The size asked for last on this phone (4 at first).
function crawlWantN() {
  const n = +lsGet(CRAWL_N_KEY);
  return CRAWL_SIZES.includes(n) ? n : 4;
}
// Older name, kept for anything that still calls it.
function crawlPlan(o) {
  crawlPlanFrom(o.kind, o.start);
}
// A suggestion from a start: the nearest crawl of the size asked for, unless
// a smaller one starts much nearer (then that, saying so). o: { noLoc }.
function crawlPlanFrom(kind, at, o) {
  _cwAsk++;
  const now = Date.now();
  const start = { lat: +(+at.lat).toFixed(4), lng: +(+at.lng).toFixed(4) };
  _cw = { kind, start, now, want: crawlWantN(), seqs: {}, noLoc: !!(o && o.noLoc), plans: {} };
  crawlHereInit();
  crawlHereShow(false);
  crawlPickSize(_cw);
  crawlShowPlan();
}
function crawlSeqOf(c, n) {
  if (!c.seqs[n]) c.seqs[n] = crawlSeq({ start: c.start, n, now: c.now, only: c.only || null, members: !c.only });
  return c.seqs[n];
}
// The crawl to show for the size asked for (c.want), and the note about it.
function crawlPickSize(c) {
  const n = c.want;
  const a = crawlSeqFirst(crawlSeqOf(c, n));
  let show = a,
    m = n;
  c.far = null;
  if (!a || a.d > CRAWL_MUCH_KM)
    for (let k = n - 1; k >= CRAWL_SIZES[0]; k--) {
      const b = crawlSeqFirst(crawlSeqOf(c, k));
      if (b && (!a || a.d - b.d > CRAWL_MUCH_KM)) {
        show = b;
        m = k;
        c.far = { n, d: a ? a.d : null };
        break;
      }
    }
  crawlUse(c, show, m);
}
// Puts a crawl from the order on screen. round: the crawls shown since the
// start of the order, this one included.
function crawlUse(c, cand, n, round) {
  c.n = n;
  c.round = round || (cand ? [cand.ids] : []);
  c.nextKey = '';
  c.cand = cand || null;
  c.plans = { [n]: cand ? cand.ids.slice() : null };
  c.name = cand && cand.c ? cand.c.name : '';
  _cwCyc = {};
}
// "The nearest crawl with 6 spots is 5 km away": Show it.
function crawlShowIt() {
  const c = _cw;
  if (!c || !c.far || !c.far.d) return;
  const a = crawlSeqFirst(crawlSeqOf(c, c.far.n));
  c.far = null;
  crawlUse(c, a, c.want);
  crawlShowPlan('.cw-title');
  const sc = document.querySelector('#sidebarBody .cw-scroll');
  if (sc) sc.scrollTop = 0;
}
// The crawl Show another would show ({ cand, again }), or null: worked out
// once for what's on screen (a Swap changes it).
function crawlNextOf(c) {
  const ids = (c.plans && c.plans[c.n]) || [];
  const key = c.n + ':' + ids.join();
  if (c.nextKey !== key) {
    c.nextKey = key;
    c.next = c.cand && ids.length ? crawlSeqNext(crawlSeqOf(c, c.n), c.round, ids) : null;
  }
  return c.next;
}
// Show another crawl: the next in the order, from the start again after the last.
function crawlAnother() {
  const c = _cw;
  if (!c || !c.cand) return;
  const nx = crawlNextOf(c);
  if (!nx) return crawlShowPlan('#cwStart');
  const far = c.far;
  crawlUse(c, nx.cand, c.n, (nx.again ? [] : c.round).concat([nx.cand.ids]));
  c.far = far;
  crawlShowPlan('#cwAnother');
  crawlSay((nx.again ? 'From the start again: ' : 'Another crawl: ') + (nx.cand.c ? nx.cand.c.name : spotTitle(crawlSpot(nx.cand.ids[0])) + ' first') + '.');
}
// 3, 4, 5 or 6 spots: kept on this phone.
function crawlSetN(n) {
  const c = _cw;
  if (!c || !CRAWL_SIZES.includes(n)) return;
  if (c.kind !== 'me' && c.kind !== 'map') {
    if (c.plans[n]) {
      c.n = n;
      crawlShowPlan('.cw-n [aria-pressed="true"]');
    }
    return;
  }
  lsSet(CRAWL_N_KEY, String(n));
  c.want = n;
  crawlPickSize(c);
  crawlShowPlan('.cw-n [aria-pressed="true"]');
}
// About how far: "400 m", "2 km".
function crawlFarText(km) {
  return km < 0.95 ? Math.max(50, Math.round((km * 1000) / 50) * 50) + ' m' : Math.round(km) + ' km';
}

/* ── Search here (On the map) ──
   Moving the map yourself and stopping shows it; a tap looks again from the
   new middle. The map moving by itself (fitting a crawl) doesn't count. */
let _cwMovedAt = 0;
function crawlHereInit() {
  if (crawlHereInit.done || typeof map === 'undefined' || !map) return;
  crawlHereInit.done = true;
  const el = map.getContainer();
  const mark = (e) => {
    if (e.target && e.target.closest && e.target.closest('.leaflet-control, .cw-here')) return;
    _cwMovedAt = Date.now();
  };
  el.addEventListener('wheel', mark, { passive: true, capture: true });
  el.addEventListener('dblclick', mark, { capture: true });
  el.addEventListener('keydown', mark, { capture: true });
  el.addEventListener('touchstart', (e) => e.touches && e.touches.length > 1 && mark(e), { passive: true, capture: true });
  map.on('dragstart drag dragend', () => (_cwMovedAt = Date.now()));
  map.on('moveend', () => {
    if (Date.now() - _cwMovedAt > 1500) return;
    _cwMovedAt = 0;
    if (_cwView === 'plan' && _cw && _cw.kind === 'map' && crawlShown('cw-plan')) crawlHereShow(true);
  });
}
function crawlHereShow(on) {
  let el = document.getElementById('cwHere');
  if (!on) {
    if (el) el.hidden = true;
    return;
  }
  if (!el) {
    el = document.createElement('button');
    el.type = 'button';
    el.id = 'cwHere';
    el.className = 'crawl-pill cw-here';
    el.innerHTML = ic('search') + '<span>Search here</span>';
    el.addEventListener('click', crawlHereTap);
    L.DomEvent.disableClickPropagation(el);
    map.getContainer().appendChild(el);
  }
  const r = crawlViewRect();
  el.style.left = Math.round((r.left + r.right) / 2 - r.map.left) + 'px';
  el.hidden = false;
}
function crawlHereTap() {
  crawlHereShow(false);
  if (!_cw || _cw.kind !== 'map') return;
  crawlPlanFrom('map', crawlViewMiddle());
}

/* ── Add to a crawl (the Crawl button on a spot's page) ──
   My crawls with Add, Added (a tap takes it out again) or Full, and New crawl.
   The first one needs only a name, already filled in. Signed out: the card for
   joining, then back to this sheet. */
let _cwAddBusy = false;
// The crawl's sheets rise from the bottom on phones (a card on computers).
function crawlSheet(html) {
  modal('<div class="ff-grab" aria-hidden="true"></div>' + html);
  const m = document.getElementById('modal');
  if (m) m.classList.add('as-sheet', 'cw-msheet');
}
function crawlAddOk(s) {
  return crawlCanAdd(s);
}
async function crawlAddSheet(spotId) {
  if (offlineBlock()) return;
  const s = byId(spotId);
  if (!crawlCanAdd(s)) return;
  if (!cur) return joinPrompt('crawl', spotId);
  if (!_myCrawls) {
    crawlSheet('<div class="cw-sheet"><h2 class="cw-sheet-t">' + esc('Add ' + spotTitle(s) + ' to a crawl') + '</h2><p class="cw-sheet-sub" role="status">' + ic('wait', 'ic-spin') + ' Loading your crawls…</p></div>');
    const list = await crawlLoadMine();
    if (!document.querySelector('#modal .cw-sheet')) return;
    if (!list) {
      closeModal();
      return showToast(esc(liveDown() ? OFFLINE_MSG : "Couldn't load your crawls. Please try again."), 4000);
    }
  }
  if (!_myCrawls.length) return crawlNameSheet(spotId);
  crawlAddSheetDraw(spotId);
}
function crawlAddSub(s) {
  if (hetBiaActive(s)) return 'Hết bia today is fine. You choose when to go.';
  if (s.status !== 'active') return 'Closed right now is fine. You choose when to go.';
  const st = hoursState(s);
  if (st === 'closed') return 'Closed right now is fine. You choose when to go.';
  if (st === null) return 'We don’t know its hours yet. You choose when to go.';
  return 'You choose when to go.';
}
function crawlAddSheetDraw(spotId, focusSel) {
  const s = byId(spotId);
  if (!s) return;
  const rows = (_myCrawls || [])
    .map((c) => {
      const inIt = c.ids.includes(spotId);
      const full = !inIt && c.ids.length >= CRAWL_MAX;
      const n = c.ids.length;
      const sub = full ? '8 spots, full' : n + (n === 1 ? ' spot' : ' spots') + ' so far';
      const act = inIt ? 'Added' : full ? 'Full' : 'Add';
      return (
        `<li class="cw-addrow"><span class="cw-addrow-t"><b>${esc(c.name)}</b><span>${sub}</span></span>` +
        `<button type="button" class="cw-addbtn${inIt ? ' on' : ''}" id="cwAdd-${esc(c.id)}" aria-pressed="${inIt}"` +
        (full ? ' disabled' : ` onclick="crawlAddTap('${jsStr(c.id)}','${jsStr(spotId)}')"`) +
        ` aria-label="${esc(act + ': ' + c.name)}">${inIt ? ic('confirm') + ' ' : ''}${act}</button></li>`
      );
    })
    .join('');
  const html =
    '<div class="cw-sheet"><h2 class="cw-sheet-t">' +
    esc('Add ' + spotTitle(s) + ' to a crawl') +
    '</h2><p class="cw-sheet-sub">' +
    crawlAddSub(s) +
    '</p><ul class="cw-addlist">' +
    rows +
    '</ul>' +
    `<button type="button" class="cw-newbtn" id="cwNewIn" onclick="crawlNameSheet('${jsStr(spotId)}')">${ic('addspot')} New crawl</button></div>`;
  const box = document.querySelector('#modal .cw-sheet');
  if (box) {
    box.outerHTML = html;
    const f = focusSel && document.querySelector('#modal ' + focusSel);
    if (f) f.focus();
  } else crawlSheet(html);
}
// Add, or take it out again ("Added").
async function crawlAddTap(crawlId, spotId) {
  if (_cwAddBusy || offlineBlock()) return;
  const c = crawlMineById(crawlId);
  if (!c || !cur) return;
  const btn = document.getElementById('cwAdd-' + crawlId);
  _cwAddBusy = true;
  if (btn) {
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
  }
  try {
    if (c.ids.includes(spotId)) {
      const { error } = await db.from('list_items').delete().eq('list_id', c.id).eq('spot_id', spotId);
      if (error) return showToast(esc(crawlSaveMsg(error)), 4000);
      c.ids = c.ids.filter((x) => x !== spotId);
      delete c.pos[spotId];
      crawlAddSheetDraw(spotId, '#cwAdd-' + CSS.escape(c.id));
      crawlSay('Taken out of ' + c.name + '.');
      return;
    }
    if (c.ids.length >= CRAWL_MAX) return crawlAddSheetDraw(spotId);
    const position = c.ids.length ? Math.max(...c.ids.map((x) => c.pos[x] || 0)) + 1 : 0;
    const { error } = await db.from('list_items').insert({ list_id: c.id, spot_id: spotId, position });
    if (error && error.code !== '23505') {
      if (/crawl_full/.test(error.message || '')) {
        await crawlLoadMine();
        crawlAddSheetDraw(spotId);
      }
      return showToast(esc(crawlSaveMsg(error)), 4000);
    }
    if (!c.ids.includes(spotId)) {
      c.ids.push(spotId);
      c.pos[spotId] = position;
    }
    crawlAddedSheet(c, spotId);
  } finally {
    _cwAddBusy = false;
    const b = document.getElementById('cwAdd-' + crawlId);
    if (b && b.getAttribute('aria-busy')) {
      b.removeAttribute('aria-busy');
      b.disabled = false;
    }
  }
}
// "Added as stop 4", See the crawl, Keep looking for spots.
function crawlAddedSheet(c, spotId) {
  const n = c.ids.indexOf(spotId) + 1;
  const known = c.ids.filter((id) => crawlSpot(id));
  const html =
    '<div class="cw-sheet cw-added"><div class="cw-added-head">' +
    ic('success-full', 'cw-added-ic') +
    `<div><h2 class="cw-sheet-t" tabindex="-1">Added as stop ${n}</h2><p class="cw-sheet-sub">${esc(c.name + ', ' + crawlLine(known).replace(/, all on foot$/, ''))}</p></div></div>` +
    `<button type="button" class="btn-gold cw-big" onclick="closeModal();crawlOpenSaved('${jsStr(c.id)}')">See the crawl</button>` +
    '<button type="button" class="btn-line cw-big" onclick="closeModal()">Keep looking for spots</button></div>';
  const box = document.querySelector('#modal .cw-sheet');
  if (box) box.outerHTML = html;
  else crawlSheet(html);
  const t = document.querySelector('#modal .cw-sheet-t');
  if (t) t.focus();
}
// A new crawl: only a name, already filled in. spotId: its first stop (or none).
function crawlNameSheet(spotId) {
  if (offlineBlock()) return;
  if (!cur) return joinPrompt(spotId ? 'crawl' : 'crawlnew', spotId || null, spotId ? null : 'crawl');
  const name = crawlNewName();
  const html =
    '<div class="cw-sheet"><form class="cw-nameform" novalidate onsubmit="crawlNameSave(' +
    (spotId ? `'${jsStr(spotId)}'` : 'null') +
    ');return false"><h2 class="cw-sheet-t">New crawl</h2>' +
    '<label for="cwName" class="cw-label">Name</label>' +
    `<input id="cwName" class="cw-input" type="text" maxlength="${CRAWL_NAME_MAX}" value="${esc(name)}" autocomplete="off" enterkeyhint="done">` +
    '<div id="cwNameErr" class="auth-err" role="alert"></div>' +
    `<button type="submit" class="btn-gold cw-big" id="cwNameGo">${spotId ? 'Make it and add the spot' : 'Make the crawl'}</button>` +
    `<button type="button" class="btn-line cw-big" onclick="${spotId && _myCrawls && _myCrawls.length ? `crawlAddSheetDraw('${jsStr(spotId)}')` : 'closeModal()'}">${spotId && _myCrawls && _myCrawls.length ? 'Back' : 'Cancel'}</button></form></div>`;
  const box = document.querySelector('#modal .cw-sheet');
  if (box) box.outerHTML = html;
  else crawlSheet(html);
  const inp = document.getElementById('cwName');
  if (inp) {
    inp.focus();
    inp.select();
  }
}
function crawlNameCheck(raw) {
  const name = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!name) return { err: 'Give your crawl a name.' };
  if (name.length > CRAWL_NAME_MAX) return { err: 'Keep the name to 60 characters.' };
  return { name };
}
async function crawlNameSave(spotId) {
  if (_cwAddBusy) return;
  const v = crawlNameCheck(val('cwName'));
  const err = document.getElementById('cwNameErr');
  if (v.err) {
    if (err) err.textContent = v.err;
    return;
  }
  _cwAddBusy = true;
  const go = document.getElementById('cwNameGo');
  if (go) {
    go.disabled = true;
    go.setAttribute('aria-busy', 'true');
  }
  const r = await crawlCreate(v.name, spotId ? [spotId] : []);
  _cwAddBusy = false;
  if (go) {
    go.disabled = false;
    go.removeAttribute('aria-busy');
  }
  if (r.error) {
    if (err) err.textContent = crawlSaveMsg(r.error);
    return;
  }
  if (spotId) return crawlAddedSheet(r.c, spotId);
  closeModal();
  crawlOpenSaved(r.c.id);
}
// Make my own crawl (the crawl home).
function crawlNew() {
  if (offlineBlock()) return;
  if (!cur) return joinPrompt('crawlnew', null, 'crawl');
  if (!_myCrawls)
    crawlLoadMine().then((l) => {
      if (l || !liveDown()) crawlNameSheet(null);
    });
  else crawlNameSheet(null);
}
// After joining from the crawl: back where it was, and on with what was tapped.
async function crawlAfterJoin(kind, r) {
  if (kind === 'crawlnew') {
    crawlHome();
    return crawlLoadMine().then(() => crawlNameSheet(null));
  }
  if (kind === 'crawlsave') {
    const c = r && r.crawl && typeof r.crawl === 'object' ? r.crawl : null;
    if (!c) {
      crawlRestore();
      return crawlSaveAsk();
    }
    // The crawl that was being saved: someone else's saved one again, if it
    // can still be opened; otherwise its stops as a plan.
    if (typeof c.listId === 'string' && c.listId) {
      await crawlOpenSaved(c.listId);
      if (_cwView === 'mine' && _cwMine && _cwMine.id === c.listId && _cwMine.ids.length) return crawlSaveAsk();
    }
    const ids = [...new Set((Array.isArray(c.ids) ? c.ids : []).map(String))].filter((id) => byId(id)).slice(0, CRAWL_MAX);
    if (ids.length < CRAWL_MIN) return;
    crawlFromLink(ids);
    if (_cw) _cw.name = typeof c.name === 'string' ? c.name.slice(0, CRAWL_NAME_MAX) : '';
    return crawlSaveAsk();
  }
  if (_run && (_cwView === 'on' || !_cwView)) return crawlResume();
  crawlRestore();
}

// Someone else signed in, or nobody is: the last person's crawls, their
// completed dates, the crawl open (unless it's the new person's), Add a spot
// and the hours they sent are all forgotten.
function crawlUserChanged() {
  const uid = cur ? cur.id : null;
  const open = _cwMine;
  _myCrawls = null;
  _cwDoneOn = {};
  _cwHoursSent = {};
  _cwMine = null;
  _cwEpoch++; // changes still being saved don't come back on screen
  if (_cwPick) crawlPickOff();
  if (document.querySelector('#modal .cw-sheet')) closeModal();
  if (_cwView === 'mine' && open && open.owner_id !== uid) {
    _cwView = '';
    if (crawlShown('cw-mine')) closePage();
  } else if (_cwView === 'home' && crawlShown('cw-home')) crawlHome();
}

/* ── A saved crawl (mine, or one I may see) ──
   Mine: each stop with up, down and remove, Add a spot (search and the map,
   then straight back), Put them in walking order, the pencil (name, Others can
   see it, Delete this crawl), Start the crawl and Share. Someone else's:
   Start the crawl, Save (my own copy) and Share.
   Every change shows at once and is saved one at a time (crawlChange). If
   saving fails, the crawl goes back to what was last saved, any change
   waiting after it is dropped, and it says so: a stop is never lost or
   shown twice. */
let _cwQ = Promise.resolve();
let _cwEpoch = 0;
let _cwOpenSeq = 0;
async function crawlOpenSaved(id, focusSel) {
  if (_cwPick) crawlPickOff();
  const own = crawlMineById(id);
  _cwView = 'mine';
  _cwSub = '';
  _cw = null;
  if (own) {
    _cwMine = own;
    crawlMineSnap(own);
    crawlShowMine(focusSel);
  } else {
    _cwMine = null;
    crawlPanel('cw-mine', '<div class="cw-scroll"><div class="cw-head"><h2 class="cw-title" tabindex="-1">Bia crawl</h2>' + crawlXHTML() + `</div><p class="cw-sub" role="status">${ic('wait', 'ic-spin')} Loading the crawl…</p></div>`);
  }
  const seq = ++_cwOpenSeq;
  const r = await crawlFetch(id);
  if (seq !== _cwOpenSeq || _cwView !== 'mine') return;
  // A crawl others can't see (also a picked one made private) opens only for its owner.
  if (r.c && !r.c.is_public && !(cur && r.c.owner_id === cur.id)) {
    delete r.c;
    r.none = true;
  }
  if (r.c) {
    // Mine: keep what's on screen if a change is still being saved.
    if (own && _cwMine === own) {
      if (own.pending) return;
      Object.assign(own, { name: r.c.name, is_public: r.c.is_public, is_featured: r.c.is_featured, ids: r.c.ids, pos: r.c.pos });
      crawlMineSnap(own);
    } else {
      if (cur && r.c.owner_id === cur.id && _myCrawls) _myCrawls.push(r.c);
      _cwMine = r.c;
      crawlMineSnap(_cwMine);
    }
    if (crawlShown('cw-mine')) crawlShowMine(focusSel);
    return;
  }
  if (own && r.down) return; // what's known stays
  if (own && r.none && _myCrawls) _myCrawls = _myCrawls.filter((c) => c.id !== id);
  _cwMine = null;
  const msg = r.down
    ? `<div class="load-fail" role="alert">${ic('warning')}<p>Couldn't load this crawl.</p><button type="button" class="btn-gold btn-sm" onclick="crawlOpenSaved('${jsStr(id)}')">Try again</button></div>`
    : `<p class="cw-sub">${ic('private-full')} This crawl is private, or it has been deleted.</p>`;
  crawlPanel('cw-mine', '<div class="cw-scroll"><div class="cw-head"><h2 class="cw-title" tabindex="-1">Bia crawl</h2>' + crawlXHTML() + '</div>' + msg + '</div>');
}
// What the database holds now (as far as this phone knows).
function crawlMineSnap(c) {
  c.saved = { ids: c.ids.slice(), pos: Object.assign({}, c.pos) };
}
function crawlIsMine(c) {
  return !!(c && cur && c.owner_id === cur.id);
}
// The stops that can be walked tonight: not closed for good, still on the map.
function crawlWalkable(ids) {
  return ids.filter((id) => {
    const s = crawlSpot(id);
    return !!s && s.status !== 'perm_closed';
  });
}
function crawlShowMine(focusSel) {
  const c = _cwMine;
  if (!c) return crawlHome();
  _cwView = 'mine';
  const own = crawlIsMine(c);
  const ids = c.ids;
  const ok = crawlWalkable(ids);
  const legs = crawlLegs(ids, null);
  const n = ids.length;
  const sub =
    n === 0
      ? 'Add your first spot'
      : ok.length < CRAWL_MIN
        ? 'Add one more spot to start'
        : crawlLine(ok);
  const pencil = own
    ? `<button type="button" class="cw-pencil" id="cwPencil" onclick="crawlEditSheet()" aria-label="Change the name or who can see it">${ic('edit')}</button>`
    : '';
  const vis = own
    ? `<p class="cw-vis">${c.is_public ? ic('public') + ' Others can see it' : ic('private') + ' Only you can see it'}${c.is_featured && c.is_public ? ' · Picked by Bác Hơi' : ''}</p>`
    : c.is_featured && c.is_public
      ? `<p class="cw-vis">${ic('featured')} Picked by Bác Hơi</p>`
      : '';
  const done = own && _cwDoneOn[c.id] ? `<p class="cw-card-done">${ic('checkin-full')} Completed ${crawlDayText(_cwDoneOn[c.id])}</p>` : '';
  const rows = [];
  ids.forEach((id, i) => {
    if (c.undo && c.undo.idx === i) rows.push(crawlUndoRowHTML(c));
    const s = crawlSpot(id);
    const name = esc(s ? spotTitle(s) : 'A spot');
    const lost = !s || s.status === 'perm_closed';
    if (i > 0 && (!own || legs[i] > CRAWL_HOP_KM) && legs[i] > 0)
      rows.push(`<li class="cw-walk"><span class="cw-dots" aria-hidden="true"></span>${crawlWalkText(legs[i])}</li>`);
    let ctl = '';
    if (own && lost) {
      const alt = crawlNearbySwap(ids, i, Date.now());
      ctl =
        '<div class="cw-ctl">' +
        (alt ? `<button type="button" class="cw-swap" id="cwMSwap-${esc(id)}" onclick="crawlMineSwap('${jsStr(id)}')" aria-label="Swap ${name}">Swap</button>` : '') +
        `<button type="button" class="cw-ctl-b" data-cw-x="${esc(id)}" onclick="crawlRemove('${jsStr(id)}')" aria-label="Remove ${name}">${ic('close')}</button></div>`;
    } else if (own)
      ctl =
        '<div class="cw-ctl">' +
        `<button type="button" class="cw-ctl-b" data-cw-up="${esc(id)}" onclick="crawlMove('${jsStr(id)}',-1)" aria-label="Move ${name} up"${i === 0 ? ' disabled' : ''}>${ic('up')}</button>` +
        `<button type="button" class="cw-ctl-b" data-cw-down="${esc(id)}" onclick="crawlMove('${jsStr(id)}',1)" aria-label="Move ${name} down"${i === n - 1 ? ' disabled' : ''}>${ic('down')}</button>` +
        `<button type="button" class="cw-ctl-b" data-cw-x="${esc(id)}" onclick="crawlRemove('${jsStr(id)}')" aria-label="Remove ${name}">${ic('close')}</button></div>`;
    rows.push(
      `<li class="cw-stop${lost ? ' cw-bad' : ''}" data-stop="${esc(id)}"><span class="cw-num" aria-hidden="true">${i + 1}</span>` +
        `<div class="cw-txt">${s ? `<button type="button" class="cw-name" onclick="crawlOpenSpot('${jsStr(id)}')">${name}</button>` : `<span class="cw-name">${name}</span>`}` +
        `<span class="cw-meta">${lost ? ic('warning-full') + ' ' : ''}${crawlMineMeta(s)}</span></div>${ctl}</li>`,
    );
  });
  if (c.undo && c.undo.idx >= ids.length) rows.push(crawlUndoRowHTML(c));
  let extra = '';
  if (own) {
    extra +=
      n >= CRAWL_MAX
        ? '<p class="cw-note">8 spots is the most for a crawl.</p>'
        : `<button type="button" class="cw-newbtn" id="cwAddSpot" onclick="crawlPickStart()">${ic('addspot')} Add a spot</button>`;
    if (ok.length === 1 && n < CRAWL_MAX && crawlUsable(crawlSpot(ok[0])))
      extra += `<button type="button" class="add-link cw-order" id="cwFill" onclick="crawlFillFrom()">Suggest more spots near ${esc(spotTitle(crawlSpot(ok[0])))}</button>`;
    if (crawlWalkOrder(c.ids)) extra += '<button type="button" class="add-link cw-order" id="cwOrder" onclick="crawlOrderTap()">Put them in walking order</button>';
  }
  if (cur && cur.role === 'admin' && c.is_public)
    extra += `<button type="button" class="btn-line btn-sm cw-pickbtn" id="cwFeature" onclick="crawlFeature(${!c.is_featured})">${ic('featured-full')} ${c.is_featured ? 'Unpick' : 'Pick for Bác Hơi'}</button>`;
  // Admins: hide someone else's crawl (private again, its owner keeps it).
  if (cur && cur.role === 'admin' && c.is_public && !own)
    extra += `<button type="button" class="btn-line btn-sm cw-pickbtn" id="cwHideIt" onclick="crawlAdminHide('${jsStr(c.id)}')">${ic('private')} Hide it</button>`;
  const canStart = ok.length >= CRAWL_MIN;
  const foot =
    `<div class="cw-foot"><button type="button" class="btn-gold cw-go" id="cwStart" onclick="crawlStartSaved()"${canStart ? '' : ' disabled'}>Start the crawl</button>` +
    (own ? '' : `<button type="button" class="btn-line cw-save" onclick="crawlSaveAsk()">${ic('save')} Save</button>`) +
    (n ? crawlShareBtnHTML() : '') +
    '</div>';
  crawlPanel(
    'cw-mine',
    '<div class="cw-scroll"><div class="cw-head"><div class="cw-head-t"><h2 class="cw-title" tabindex="-1">' +
      crawlNameHTML(c.name, pencil) +
      `</h2><p class="cw-sub">${sub}</p>${vis}${done}</div>` +
      crawlXHTML() +
      '</div>' +
      (rows.length ? `<ol class="cw-stops cw-edit">${rows.join('')}</ol>` : '') +
      extra +
      '</div>' +
      foot,
    focusSel,
  );
  if (ids.some((id) => crawlSpot(id))) crawlMapDraw(ids, { state: ids.map((id) => (crawlWalkable([id]).length ? '' : 'skip')) });
  else crawlMapOff();
}
// The name with the pencil kept beside its last word (or the end of a very
// long word), never alone on a line of its own.
function crawlNameHTML(name, pencil) {
  if (!pencil) return `<span>${esc(name)}</span>`;
  const m = /^([\s\S]*?)(\S{1,12})$/.exec(name) || ['', '', name];
  return `<span>${esc(m[1])}<span class="cw-lastw">${esc(m[2])}${pencil}</span></span>`;
}
function crawlUndoRowHTML(c) {
  const s = crawlSpot(c.undo.id);
  return `<li class="cw-removed" role="status"><span>Removed ${esc(s ? spotTitle(s) : 'the spot')}</span><button type="button" class="add-link" id="cwUndo" onclick="crawlUndo()">Undo</button></li>`;
}
// One change to my crawl. apply(c) changes c.ids / c.pos on screen (false:
// nothing to do); write(c, after) saves it and answers an error or null.
function crawlChange(apply, write, focus) {
  const c = _cwMine;
  if (!crawlIsMine(c) || offlineBlock()) return;
  const epoch = _cwEpoch;
  if (apply(c) === false) return;
  const after = { ids: c.ids.slice(), pos: Object.assign({}, c.pos) };
  c.pending = (c.pending || 0) + 1;
  if (crawlShown('cw-mine') && _cwMine === c) crawlShowMine(focus);
  _cwQ = _cwQ.then(async () => {
    let err = null;
    if (epoch === _cwEpoch) {
      try {
        err = await write(c, after);
      } catch (e) {
        err = e || {};
      }
      if (!err) c.saved = after;
    }
    c.pending--;
    if (!err || epoch !== _cwEpoch) return;
    // Back to what was last saved; whatever was waiting after it is dropped.
    _cwEpoch++;
    if (err.reload) {
      const r = await crawlFetch(c.id);
      if (r.c) Object.assign(c.saved, { ids: r.c.ids, pos: r.c.pos });
    }
    c.ids = c.saved.ids.slice();
    c.pos = Object.assign({}, c.saved.pos);
    c.undo = null;
    if (crawlShown('cw-mine') && _cwMine === c) crawlShowMine();
    const why = crawlSaveMsg(err);
    showToast(
      esc(
        why === OFFLINE_MSG
          ? 'Can’t reach Bác Hơi right now, so your crawl is back as it was.'
          : why === CRAWL_NOT_READY
            ? CRAWL_NOT_READY
            : 'Couldn’t save that, so your crawl is back as it was.',
      ),
      5000,
    );
  });
  return _cwQ;
}
// Positions 0, 1, 2… for the order on screen, in one request (all or nothing).
async function crawlWriteOrder(c, after) {
  const rows = after.ids.map((spot_id, i) => ({ list_id: c.id, spot_id, position: i }));
  const { error } = await db.from('list_items').upsert(rows, { onConflict: 'list_id,spot_id' });
  return error || null;
}
function crawlMove(id, dir) {
  crawlChange(
    (c) => {
      const i = c.ids.indexOf(id),
        j = i + dir;
      if (i < 0 || j < 0 || j >= c.ids.length) return false;
      c.ids.splice(i, 1);
      c.ids.splice(j, 0, id);
      c.ids.forEach((x, k) => (c.pos[x] = k));
      c.undo = null;
    },
    crawlWriteOrder,
    // Focus stays on the same button of the stop that moved (or the other one
    // at the top or bottom).
    '[data-cw-' + (dir < 0 ? 'up' : 'down') + '="' + CSS.escape(id) + '"]:not([disabled]), [data-cw-' + (dir < 0 ? 'down' : 'up') + '="' + CSS.escape(id) + '"]',
  );
  const s = crawlSpot(id);
  const c = _cwMine;
  if (s && c && c.ids.includes(id)) crawlSay(spotTitle(s) + ' is now stop ' + (c.ids.indexOf(id) + 1) + '.');
}
function crawlRemove(id) {
  let undo = null;
  crawlChange(
    (c) => {
      const i = c.ids.indexOf(id);
      if (i < 0) return false;
      undo = { id, idx: i, pos: c.pos[id] || 0 };
      c.ids.splice(i, 1);
      delete c.pos[id];
      c.undo = undo;
    },
    async (c) => {
      const { error } = await db.from('list_items').delete().eq('list_id', c.id).eq('spot_id', id);
      return error || null;
    },
    '#cwUndo',
  );
  if (undo) {
    const s = crawlSpot(id);
    crawlSay('Removed ' + (s ? spotTitle(s) : 'the spot') + '.');
    clearTimeout(crawlRemove.t);
    crawlRemove.t = setTimeout(() => {
      const c = _cwMine;
      if (c && c.undo === undo) {
        c.undo = null;
        if (crawlShown('cw-mine')) crawlShowMine();
      }
    }, 10000);
  }
}
// Undo: the stop goes back where it was.
function crawlUndo() {
  const c = _cwMine;
  const u = c && c.undo;
  if (!u) return;
  crawlChange(
    (c) => {
      if (c.ids.includes(u.id) || c.ids.length >= CRAWL_MAX) {
        c.undo = null;
        return false;
      }
      c.ids.splice(Math.min(u.idx, c.ids.length), 0, u.id);
      c.ids.forEach((x, k) => (c.pos[x] = k));
      c.undo = null;
    },
    // Put back, and every stop in its place, in one request.
    crawlWriteOrder,
    '[data-cw-x="' + CSS.escape(u.id) + '"]',
  );
}
// Put them in walking order: the shortest walk from the first stop through
// all the others (every order is tried; 8 stops is 5,040 orders). The order,
// or null when it wouldn't change anything.
function crawlWalkOrder(ids) {
  const known = ids.filter((id) => crawlSpot(id));
  if (known.length < 3) return null;
  const rest = known.slice(1);
  const pts = known.map((id) => crawlSpot(id));
  const d = pts.map((a) => pts.map((b) => dist(a.lat, a.lng, b.lat, b.lng)));
  const idx = rest.map((_, k) => k + 1);
  let best = null,
    bestKm = Infinity;
  const perm = (left, last, km, order) => {
    if (km >= bestKm - 1e-9) return;
    if (!left.length) {
      bestKm = km;
      best = order.slice();
      return;
    }
    for (let k = 0; k < left.length; k++) {
      const v = left[k];
      order.push(v);
      perm(left.slice(0, k).concat(left.slice(k + 1)), v, km + d[last][v], order);
      order.pop();
    }
  };
  // The order there is now goes first, so an equal walk keeps it.
  const nowKm = idx.reduce((a, v, k) => a + d[k][v], 0);
  bestKm = nowKm + 1e-6;
  perm(idx, 0, 0, []);
  if (!best || bestKm >= nowKm - 1e-6) return null;
  const order = [known[0]].concat(best.map((k) => known[k]));
  // Stops the map no longer has stay at the end, in their order.
  return order.concat(ids.filter((id) => !crawlSpot(id)));
}
function crawlOrderTap() {
  crawlChange(
    (c) => {
      const o = crawlWalkOrder(c.ids);
      if (!o) return false;
      c.ids = o;
      c.ids.forEach((x, k) => (c.pos[x] = k));
      c.undo = null;
    },
    crawlWriteOrder,
    '#cwStart',
  );
  crawlSay('The stops are now in walking order.');
}
// Swap a stop that has closed for good: the best spot nearby takes its place.
// Two steps (take it off, put the other in its place): if the second fails,
// the first is undone.
function crawlMineSwap(id) {
  let nx = null;
  crawlChange(
    (c) => {
      const i = c.ids.indexOf(id);
      if (i < 0) return false;
      nx = crawlNearbySwap(c.ids, i, Date.now());
      if (!nx) return false;
      c.ids[i] = nx;
      c.pos[nx] = c.pos[id] || 0;
      delete c.pos[id];
      c.undo = null;
    },
    async (c) => {
      const p = c.saved.pos[id] || 0;
      const del = await db.from('list_items').delete().eq('list_id', c.id).eq('spot_id', id);
      if (del.error) return del.error;
      const ins = await Promise.resolve(db.from('list_items').insert({ list_id: c.id, spot_id: nx, position: p })).catch((e) => ({ error: e || {} }));
      if (!ins.error) return null;
      const back = await Promise.resolve(db.from('list_items').insert({ list_id: c.id, spot_id: id, position: p })).catch((e) => ({ error: e || {} }));
      return Object.assign({}, ins.error, { reload: !!back.error });
    },
    '[data-stop="' + CSS.escape(id) + '"] .cw-name',
  );
  const s = nx && crawlSpot(nx);
  if (s) crawlSay('Swapped for ' + spotTitle(s) + '.');
}
// With one stop: the rest suggested from there, by the usual rules.
function crawlFillFrom() {
  const c = _cwMine;
  const first = c && crawlSpot(crawlWalkable(c.ids)[0]);
  if (!first) return;
  const now = Date.now();
  const room = CRAWL_MAX - c.ids.length;
  const p = crawlFind({ start: null, n: 4, first, now }) || crawlFind({ start: null, n: 3, first, now }) || crawlFind({ start: null, n: 2, first, now });
  const more = p ? p.ids.filter((id) => !c.ids.includes(id)).slice(0, room) : [];
  if (!more.length) return showToast('Not enough spots close together here.', 3500);
  crawlChange(
    (c) => {
      let top = c.ids.length ? Math.max(...c.ids.map((x) => c.pos[x] || 0)) : -1;
      more.forEach((id) => {
        c.ids.push(id);
        c.pos[id] = ++top;
      });
      c.undo = null;
    },
    async (c, after) => {
      const { error } = await db.from('list_items').insert(more.map((spot_id) => ({ list_id: c.id, spot_id, position: after.pos[spot_id] })));
      return error || null;
    },
    '#cwStart',
  );
  crawlSay(more.length + (more.length === 1 ? ' spot' : ' spots') + ' added.');
}
// The pencil: name, Others can see it, Delete this crawl.
function crawlEditSheet() {
  const c = _cwMine;
  if (!crawlIsMine(c) || offlineBlock()) return;
  crawlSheet(
    '<div class="cw-sheet"><form class="cw-nameform" novalidate onsubmit="crawlEditSave();return false"><h2 class="cw-sheet-t">Your crawl</h2>' +
      '<label for="cwName" class="cw-label">Name</label>' +
      `<input id="cwName" class="cw-input" type="text" maxlength="${CRAWL_NAME_MAX}" value="${esc(c.name)}" autocomplete="off">` +
      '<label class="cw-switch"><span class="cw-switch-t"><b>Others can see it</b><span>It shows on your profile, and people nearby may get it as a suggestion.</span></span>' +
      `<input type="checkbox" id="cwPublic" role="switch"${c.is_public ? ' checked' : ''}></label>` +
      '<div id="cwNameErr" class="auth-err" role="alert"></div>' +
      '<button type="submit" class="btn-gold cw-big" id="cwEditGo">Save</button>' +
      '<button type="button" class="btn-line cw-big" onclick="closeModal()">Cancel</button>' +
      `<button type="button" class="cw-delete" onclick="crawlDeleteAsk()">${ic('delete')} Delete this crawl</button></form></div>`,
  );
  const inp = document.getElementById('cwName');
  if (inp) inp.focus();
}
async function crawlEditSave() {
  const c = _cwMine;
  if (!crawlIsMine(c)) return closeModal();
  const v = crawlNameCheck(val('cwName'));
  const err = document.getElementById('cwNameErr');
  if (v.err) {
    if (err) err.textContent = v.err;
    return;
  }
  const pub = !!(document.getElementById('cwPublic') || {}).checked;
  if (v.name === c.name && pub === c.is_public) {
    closeModal();
    return;
  }
  const go = document.getElementById('cwEditGo');
  if (go) go.disabled = true;
  const { error } = await db.from('lists').update({ name: v.name, is_public: pub }).eq('id', c.id);
  if (go) go.disabled = false;
  if (error) {
    if (err) err.textContent = crawlSaveMsg(error);
    return;
  }
  c.name = v.name;
  c.is_public = pub;
  closeModal();
  if (crawlShown('cw-mine')) crawlShowMine('#cwPencil');
}
function crawlDeleteAsk() {
  const c = _cwMine;
  if (!crawlIsMine(c)) return;
  crawlSheet(
    '<div class="cw-sheet"><h2 class="cw-sheet-t">Delete this crawl?</h2>' +
      `<p class="cw-sheet-sub">${esc(c.name)} goes for good. The spots stay on the map.</p>` +
      '<div id="cwNameErr" class="auth-err" role="alert"></div>' +
      '<button type="button" class="btn-delete-forever cw-big" id="cwDelGo" onclick="crawlDelete()">Delete this crawl</button>' +
      '<button type="button" class="btn-line cw-big" onclick="crawlEditSheet()">Cancel</button></div>',
  );
}
async function crawlDelete() {
  const c = _cwMine;
  if (!crawlIsMine(c)) return closeModal();
  const go = document.getElementById('cwDelGo');
  if (go) go.disabled = true;
  const { error } = await db.from('lists').delete().eq('id', c.id);
  if (error) {
    if (go) go.disabled = false;
    const err = document.getElementById('cwNameErr');
    if (err) err.textContent = crawlSaveMsg(error);
    return;
  }
  _myCrawls = (_myCrawls || []).filter((x) => x.id !== c.id);
  _cwMine = null;
  closeModal();
  showToast(ic('delete-full') + ' Crawl deleted.');
  crawlHome();
}
// Admins: Pick for Bác Hơi (a crawl others can see), or Unpick.
async function crawlFeature(on) {
  const c = _cwMine;
  if (!c || !cur || cur.role !== 'admin' || offlineBlock()) return;
  const { error } = await db.from('lists').update({ is_featured: !!on }).eq('id', c.id);
  if (error) return showToast(esc(crawlSaveMsg(error)), 4000);
  c.is_featured = !!on;
  _cwFeatured = null;
  showToast(on ? ic('featured-full') + ' Picked for Bác Hơi.' : 'No longer picked.');
  if (crawlShown('cw-mine')) crawlShowMine('#cwFeature');
}

/* ── Add a spot: the app's own search and the map, then straight back ── */
function crawlPickStart() {
  const c = _cwMine;
  if (!crawlIsMine(c) || c.ids.length >= CRAWL_MAX) return;
  _cwPick = { id: c.id, c };
  crawlMapOff();
  if (isPhoneLayout()) {
    closeSidebar();
  } else renderList();
  navPush('crawl-pick');
  crawlPickBar();
  showToast(ic('addspot') + ' Find a spot with Search or the map, then tap Add to ' + esc(c.name) + '.', 4500);
}
// The bar on the map while picking: Back to the crawl.
function crawlPickBar() {
  let el = document.getElementById('crawlPick');
  if (!_cwPick) {
    if (el) el.hidden = true;
    return;
  }
  if (!el && typeof map !== 'undefined' && map) {
    const Bar = L.Control.extend({
      options: { position: 'topleft' },
      onAdd() {
        const b = L.DomUtil.create('button', 'crawl-pill crawl-pick');
        b.type = 'button';
        b.id = 'crawlPick';
        L.DomEvent.disableClickPropagation(b);
        L.DomEvent.disableScrollPropagation(b);
        b.addEventListener('click', crawlPickCancel);
        return b;
      },
    });
    new Bar().addTo(map);
    el = document.getElementById('crawlPick');
  }
  if (!el) return;
  el.innerHTML = ic('back') + '<span>Back to the crawl</span>';
  el.hidden = false;
  crawlPill();
}
function crawlPickOff() {
  _cwPick = null;
  crawlPickBar();
  crawlPill();
}
function crawlPickCancel() {
  const c = _cwPick && _cwPick.c;
  crawlPickOff();
  const n = _navStack.length - _navStack.lastIndexOf('crawl') - 1;
  if (_navStack.lastIndexOf('crawl') >= 0 && n > 0) navTrim(n);
  if (c) {
    _cwMine = c;
    _cwView = 'mine';
    crawlShowMine('#cwAddSpot');
  }
}
// On a spot's page while picking: Add to <the crawl>.
function crawlPickHTML(s) {
  const c = _cwPick && _cwPick.c;
  if (!c || !s) return '';
  if (c.ids.includes(s.id))
    return `<div class="cw-pickrow"><span>${ic('confirm')} Already in ${esc(c.name)}</span><button type="button" class="btn-line" onclick="crawlPickCancel()">Back to the crawl</button></div>`;
  if (!crawlCanAdd(s)) return `<div class="cw-pickrow"><span>${ic('candle')} This spot has closed for good.</span></div>`;
  return `<div class="cw-pickrow"><button type="button" class="btn-gold cw-big" onclick="crawlPickAdd('${jsStr(s.id)}')">${ic('addspot')} ${esc('Add to ' + c.name)}</button></div>`;
}
function crawlPickAdd(spotId) {
  const c = _cwPick && _cwPick.c;
  if (!c) return crawlPickOff();
  crawlPickOff();
  // Back to the crawl first (in place of the spot's Back entry), then add.
  const n = _navStack.length - _navStack.lastIndexOf('crawl') - 1;
  if (_navStack.lastIndexOf('crawl') >= 0 && n > 0) navTrim(n);
  _cwMine = c;
  _cwView = 'mine';
  crawlShowMine();
  crawlChange(
    (c) => {
      if (c.ids.includes(spotId) || c.ids.length >= CRAWL_MAX) return false;
      const top = c.ids.length ? Math.max(...c.ids.map((x) => c.pos[x] || 0)) : -1;
      c.ids.push(spotId);
      c.pos[spotId] = top + 1;
      c.undo = null;
    },
    async (c, after) => {
      const { error } = await db.from('list_items').insert({ list_id: c.id, spot_id: spotId, position: after.pos[spotId] });
      return error && error.code !== '23505' ? error : null;
    },
    '[data-stop="' + CSS.escape(spotId) + '"] .cw-name',
  );
  const s = crawlSpot(spotId);
  if (s) crawlSay('Added ' + spotTitle(s) + ' as stop ' + c.ids.length + '.');
}
// Save a suggested or shared crawl (or someone else's) as one of mine.
function crawlSaveAsk() {
  if (offlineBlock()) return;
  const ids = crawlShareIds();
  const other = _cwView === 'mine' && _cwMine && !crawlIsMine(_cwMine) ? _cwMine : null;
  // Signed out: the crawl itself is kept with the join card (its stops, and the
  // name and id of someone else's), so it's there again after joining, also
  // in the new page the confirmation email opens.
  if (!cur)
    return joinPrompt('crawlsave', null, 'crawl', {
      crawl: { ids: (ids || []).slice(0, CRAWL_MAX), name: other ? other.name : (_cw && _cw.name) || '', listId: other ? other.id : null },
    });
  if (!ids || ids.length < CRAWL_MIN) return;
  const go = () => {
    const name = other ? other.name : (_cwView === 'plan' && _cw && _cw.name) || crawlNewName();
    crawlSheet(
      '<div class="cw-sheet"><form class="cw-nameform" novalidate onsubmit="crawlSaveGo();return false"><h2 class="cw-sheet-t">Save this crawl</h2>' +
        '<label for="cwName" class="cw-label">Name</label>' +
        `<input id="cwName" class="cw-input" type="text" maxlength="${CRAWL_NAME_MAX}" value="${esc(name)}" autocomplete="off">` +
        '<div id="cwNameErr" class="auth-err" role="alert"></div>' +
        '<button type="submit" class="btn-gold cw-big" id="cwNameGo">Save</button>' +
        '<button type="button" class="btn-line cw-big" onclick="closeModal()">Cancel</button></form></div>',
    );
    const inp = document.getElementById('cwName');
    if (inp) {
      inp.focus();
      inp.select();
    }
  };
  if (!_myCrawls) crawlLoadMine().then(go);
  else go();
}
async function crawlSaveGo() {
  if (_cwAddBusy) return;
  const ids = (crawlShareIds() || []).slice(0, CRAWL_MAX);
  const v = crawlNameCheck(val('cwName'));
  const err = document.getElementById('cwNameErr');
  if (v.err) {
    if (err) err.textContent = v.err;
    return;
  }
  _cwAddBusy = true;
  const go = document.getElementById('cwNameGo');
  if (go) go.disabled = true;
  const r = await crawlCreate(v.name, ids);
  _cwAddBusy = false;
  if (go) go.disabled = false;
  if (r.error) {
    if (err) err.textContent = crawlSaveMsg(r.error);
    return;
  }
  closeModal();
  showToast(ic('success-full') + ' Saved to My crawls.');
  crawlOpenSaved(r.c.id);
}

/* ── A suggested or shared plan ── */
function crawlTitle(c) {
  if (c.kind === 'me' || c.kind === 'map') {
    const cd = c.cand;
    if (!cd) return 'Bia crawl';
    if (cd.c) return esc(cd.c.name);
    if (crawlD1(c) > CRAWL_FIRST_KM) return c.kind === 'me' ? 'Your nearest bia crawl' : 'The nearest bia crawl';
    return c.kind === 'me' ? 'Bia crawl near you' : 'Bia crawl on this part of the map';
  }
  if (c.kind === 'area') return 'Bia crawl in ' + esc(c.area);
  const a = crawlArea(c.plans[c.n] || []);
  return a ? 'Bia crawl in ' + esc(a) : 'Bia crawl';
}
// A suggestion: how far stop 1 is from the start, in km.
function crawlD1(c) {
  const s = c.start && crawlSpot((c.plans[c.n] || [])[0]);
  return s ? dist(c.start.lat, c.start.lng, s.lat, s.lng) : 0;
}
// Under a suggestion's title: who made it, how far it is, the walk.
function crawlSugSubHTML(c, ids) {
  const cd = c.cand;
  const out = [];
  if (cd.c) out.push(crawlByHTML(cd.c));
  const d = crawlD1(c);
  const from = c.kind === 'me' ? ' from you.' : ' from the middle of the map.';
  if (d > CRAWL_FIRST_KM) {
    const a = crawlArea(ids);
    out.push(esc((a ? 'In ' + a + ', about ' : 'About ') + crawlFarText(d) + from));
  } else if (cd.c) out.push(esc(crawlFarText(d) + from));
  out.push(esc(crawlLine(ids)));
  return out.join(' ');
}
// "Made by Lan." The name opens their profile. Not known yet: read once.
function crawlByHTML(c) {
  const p = profilesCache[c.owner_id];
  if (!p || !p.name) crawlOwnerLoad(c.owner_id);
  const name = p && p.name ? p.name : 'a member';
  return `Made by <button type="button" class="cw-by" id="cwBy" onclick="showProfile('${jsStr(c.owner_id)}')">${esc(name)}</button>.`;
}
const _cwOwnerAsked = {};
function crawlOwnerLoad(uid) {
  if (!uid || _cwOwnerAsked[uid] || liveDown()) return;
  _cwOwnerAsked[uid] = 1;
  Promise.resolve(db.from('profiles').select('id,name,avatar_url').eq('id', uid).maybeSingle()).then(
    (r) => {
      const data = r && r.data;
      if (!data) return;
      profilesCache[uid] = Object.assign(profilesCache[uid] || {}, data);
      if (_cwView === 'plan' && _cw && _cw.cand && _cw.cand.c && _cw.cand.c.owner_id === uid && crawlShown('cw-plan')) {
        const a = document.activeElement;
        crawlShowPlan(a && a.id ? '#' + a.id : null);
      }
    },
    () => {},
  );
}
// A stop's hours line in the plan, with "Do you know them?" when they're
// unknown (or "Sent, thank you" once they've been sent).
function crawlStopHoursHTML(s, st) {
  let h = `<span class="cw-meta">${crawlBad(st) ? ic('warning-full') + ' ' : ''}${crawlMeta(s, st)}</span>`;
  if (st === 'unknown' && s) {
    const sent = _cwHoursSent[s.id];
    h += sent
      ? `<span class="cw-hsent" role="status">${ic('success-full')} ${sent === 'done' ? 'Done, thank you' : 'Sent, thank you'}</span>`
      : `<button type="button" class="cw-hask" id="cwHours-${esc(s.id)}" onclick="crawlAskHours('${jsStr(s.id)}')">${ic('hours')} Do you know them?</button>`;
  }
  return h;
}
function crawlAskHours(id) {
  if (offlineBlock()) return;
  if (!cur) return joinPrompt('hours', id, 'crawl');
  suggestHours(id);
}
// The hours form says here how it went (saveHours): "Sent, thank you" on the
// stop, or the stop's hours once they're saved. True if the crawl showed it.
function crawlHoursDid(id, how) {
  _cwHoursSent[id] = how;
  if (_cwView === 'on' && _cwSub && _run && _run.ids.includes(id)) {
    _cwClosedSent = 'hours';
    crawlShowOn();
    return true;
  }
  if (_cwView === 'plan' && crawlShown('cw-plan')) {
    crawlShowPlan('#cwStart');
    return true;
  }
  return false;
}
// Near me / On the map, and how many spots.
function crawlSugCtlHTML(c) {
  const seg = (m, icon, t) =>
    `<button type="button" class="cw-seg-b" id="cwMode-${m}" aria-pressed="${c.kind === m}" onclick="crawlMode('${m}')">${ic(icon)}<span>${t}</span></button>`;
  return (
    '<div class="cw-seg" role="group" aria-label="Where the crawl starts">' +
    seg('me', 'locate', 'Near me') +
    seg('map', 'directions', 'On the map') +
    '</div>' +
    '<div class="cw-sizes"><span class="cw-sizes-l" id="cwSizesL">Spots</span><div class="cw-n" role="group" aria-labelledby="cwSizesL">' +
    CRAWL_SIZES.map((n) => `<button type="button" class="cw-size" aria-pressed="${c.want === n}" aria-label="${n} spots" onclick="crawlSetN(${n})">${n}</button>`).join('') +
    '</div></div>'
  );
}
function crawlShowPlan(focusSel) {
  const c = _cw;
  if (!c || c.kind === 'wait') return;
  _cwView = 'plan';
  const ids = c.plans[c.n] || [];
  const x = crawlPlanCtx(c);
  const sug = c.kind === 'me' || c.kind === 'map';
  const member = !!(c.cand && c.cand.c);
  const head = '<div class="cw-head"><h2 class="cw-title" tabindex="-1">' + crawlTitle(c) + '</h2>' + crawlHeadBtnsHTML(c) + '</div>';
  const noLoc = sug && c.noLoc ? `<p class="cw-note cw-tip" role="status">${ic('info')}<span>We don’t know where you are, so this starts from the middle of the map.</span></p>` : '';
  if (!ids.length) {
    crawlPanel(
      'cw-plan',
      '<div class="cw-scroll">' +
        head +
        '<p class="cw-sub">Not enough spots close together on the map yet.</p>' +
        noLoc +
        '</div><div class="cw-foot"><button type="button" class="btn-gold cw-go" onclick="crawlClose()">Go to the map</button></div>',
    );
    crawlMapOff();
    return;
  }
  const legs = crawlLegs(ids, null);
  let nBtns = '';
  if (sug) {
    nBtns = crawlSugCtlHTML(c);
    if (c.far)
      nBtns += c.far.d
        ? `<p class="cw-note cw-tip">${ic('info')}<span>${esc('The nearest crawl with ' + c.far.n + ' spots is ' + crawlFarText(c.far.d) + ' away.')} <button type="button" class="add-link cw-showit" id="cwShowIt" onclick="crawlShowIt()">Show it</button></span></p>`
        : `<p class="cw-note cw-tip">${ic('info')}<span>${esc('No crawl with ' + c.far.n + ' spots on the map yet.')}</span></p>`;
  }
  const first = crawlSpot(ids[0]);
  const dir =
    sug && first && crawlD1(c) > CRAWL_FIRST_KM
      ? `<a class="add-link cw-me cw-dir1" href="https://www.google.com/maps/dir/?api=1&destination=${first.lat},${first.lng}" target="_blank" rel="noopener">${ic('directions')} Directions to stop 1</a>`
      : '';
  const vis = member && c.cand.c.is_featured ? `<p class="cw-vis">${ic('featured')} Picked by Bác Hơi</p>` : '';
  const now = Date.now();
  const rows = ids
    .map((id, i) => {
      const s = crawlSpot(id);
      // What it is now (never when it opens on arrival: the app doesn't say when to go).
      const st = crawlState(s, 0, now);
      // A member's crawl is theirs: no Swap (Save makes your own copy).
      const canSwap = member ? false : c.kind !== 'link' ? crawlAlts(ids, i, x).length > 0 : crawlBad(st) && crawlAlts(ids, i, x).length > 0;
      const name = esc(s ? spotTitle(s) : 'A spot');
      const walk = i > 0 ? `<li class="cw-walk"><span class="cw-dots" aria-hidden="true"></span>${crawlWalkText(legs[i])}</li>` : '';
      return (
        walk +
        `<li class="cw-stop${crawlBad(st) ? ' cw-bad' : ''}"><span class="cw-num" aria-hidden="true">${i + 1}</span>` +
        `<div class="cw-txt">${s ? `<button type="button" class="cw-name" onclick="crawlOpenSpot('${jsStr(id)}')">${name}</button>` : `<span class="cw-name">${name}</span>`}` +
        crawlStopHoursHTML(s, st) +
        '</div>' +
        (canSwap ? `<button type="button" class="cw-swap" id="cwSwap${i}" onclick="crawlSwap(${i})" aria-label="Swap ${name}">Swap</button>` : '') +
        '</li>'
      );
    })
    .join('');
  const ok = crawlWalkable(ids);
  const another =
    (sug || c.kind === 'area') && crawlNextOf(c)
      ? '<button type="button" class="btn-line cw-another" id="cwAnother" onclick="crawlAnother()">Show another crawl</button>'
      : '';
  crawlPanel(
    'cw-plan',
    '<div class="cw-scroll">' +
      head +
      `<p class="cw-sub">${sug ? crawlSugSubHTML(c, ids) : esc(crawlLine(ids))}</p>` +
      vis +
      dir +
      noLoc +
      nBtns +
      `<ol class="cw-stops">${rows}</ol>` +
      `</div><div class="cw-foot${another ? ' cw-foot2' : ''}">` +
      another +
      (another ? '<div class="cw-foot-row">' : '') +
      `<button type="button" class="btn-gold cw-go" id="cwStart" onclick="crawlStart()"${ok.length >= CRAWL_MIN ? '' : ' disabled'}>Start the crawl</button>` +
      `<button type="button" class="btn-line cw-save" onclick="crawlSaveAsk()">${ic('save')} Save</button>` +
      crawlShareBtnHTML() +
      (another ? '</div>' : '') +
      '</div>',
    focusSel,
  );
  const pan = document.querySelector('#sidebarBody > .crawl-panel');
  if (pan) pan.classList.toggle('cw-sug', sug);
  // The map shows where you are too, when stop 1 is near.
  crawlMapDraw(ids, { start: c.kind === 'me' && crawlD1(c) <= CRAWL_FIRST_KM ? c.start : null }, true);
}
// Beside the title: More (a member's crawl) and Close.
function crawlHeadBtnsHTML(c) {
  if (!(c && c.cand && c.cand.c)) return crawlXHTML();
  return `<div class="cw-head-btns"><button type="button" class="hub-x cw-more" id="cwMore" onclick="crawlMore()" aria-label="More">${ic('more')}</button>${crawlXHTML()}</div>`;
}
// More: Report this crawl (and, for admins, Hide it).
function crawlMore() {
  const c = _cw && _cw.cand && _cw.cand.c;
  if (!c) return;
  const admin = cur && cur.role === 'admin';
  crawlSheet(
    '<div class="cw-sheet"><h2 class="cw-sheet-t">' +
      esc(c.name) +
      '</h2><div class="cw-opts">' +
      `<button type="button" class="cw-card" id="cwReport" onclick="crawlReport()"><span class="cw-card-t"><b>Report this crawl</b><span class="cw-card-sub">Something wrong with it? Tell an admin.</span></span>${ic('report', 'cw-card-go')}</button>` +
      (admin
        ? `<button type="button" class="cw-card" id="cwHide" onclick="crawlAdminHide('${jsStr(c.id)}')"><span class="cw-card-t"><b>Hide it</b><span class="cw-card-sub">Its owner keeps it, as private.</span></span>${ic('private', 'cw-card-go')}</button>`
        : '') +
      '</div><button type="button" class="btn-line cw-big" onclick="closeModal()">Cancel</button></div>',
  );
}
// Report this crawl: the same reasons as for a review. Signed out: sign in first.
function crawlReport() {
  const c = _cw && _cw.cand && _cw.cand.c;
  if (!c) return;
  reportContent('crawl', c.id, c.name); // in place of the More sheet
}
// A crawl reported here: never suggested again on this phone. gone: one that
// can't be found any more (private now, or deleted). If it's on screen, the
// suggestion is worked out again without it.
function crawlReported(id, gone) {
  const list = crawlReportedIds();
  if (!gone && !list.includes(id)) lsSet(CRAWL_REP_KEY, JSON.stringify(list.concat([id]).slice(-500)));
  if (gone) {
    if (_cwPublic) _cwPublic = _cwPublic.filter((c) => c.id !== id);
    if (_cwFeatured) _cwFeatured = _cwFeatured.filter((c) => c.id !== id);
  }
  const c = _cw;
  if (!c || !c.seqs) return;
  c.seqs = {};
  if ((c.kind === 'me' || c.kind === 'map') && c.cand && c.cand.c && c.cand.c.id === id) {
    crawlPickSize(c);
    if (_cwView === 'plan' && crawlShown('cw-plan')) {
      crawlShowPlan('.cw-title');
      const sc = document.querySelector('#sidebarBody .cw-scroll');
      if (sc) sc.scrollTop = 0;
    }
  }
}
// Admins: Hide it. The crawl is private again and no longer picked; its owner
// keeps it. The database answers 'ok', 'not allowed' or 'not found'.
async function crawlHideCall(id) {
  try {
    const { data, error } = await db.rpc('admin_hide_crawl', { p_list_id: id });
    if (error) return dbDown(error) ? 'offline' : 'error';
    return typeof data === 'string' ? data : 'error';
  } catch (e) {
    return 'offline';
  }
}
const CRAWL_HIDE_MSG = {
  'not allowed': 'Only admins can do that.',
  'not found': 'This crawl can’t be found. It may have been deleted.',
  offline: OFFLINE_MSG,
  error: "Couldn't hide it. Please try again.",
};
async function crawlAdminHide(id) {
  if (!cur || cur.role !== 'admin' || offlineBlock()) return;
  const r = await crawlHideCall(id);
  if (r !== 'ok') return showToast(esc(CRAWL_HIDE_MSG[r] || CRAWL_HIDE_MSG.error), 4500);
  if (document.querySelector('#modal .cw-sheet')) closeModal();
  crawlReported(id, true);
  showToast(ic('private-full') + ' Hidden. Its owner keeps it, as private.', 4000);
  if (_cwView === 'mine' && _cwMine && _cwMine.id === id && !crawlIsMine(_cwMine)) crawlHome();
  return true;
}
function crawlShareBtnHTML(which) {
  return `<button type="button" class="btn-line cw-share" onclick="crawlShare(${which ? `'${which}'` : ''})">${ic('share')} Share</button>`;
}
function crawlSwap(i) {
  const c = _cw;
  const ids = c && c.plans[c.n];
  if (!ids) return;
  const nx = crawlNextSwap(ids, i, crawlPlanCtx(c));
  if (!nx) return;
  ids[i] = nx;
  crawlShowPlan('#cwSwap' + i);
  const s = crawlSpot(nx);
  if (s) crawlSay('Stop ' + (i + 1) + ' is now ' + spotTitle(s) + '.');
}

/* ── The map: numbered pins and a dotted line ── */
// Points ([x, y] on screen) closer than gap pushed apart, each pair half each
// way, until every one has its room. Two at the same place go side by side.
// Shared by the crawl map and the crawl's picture.
function nudgeApart(pts, gap) {
  for (let round = 0; round < 30; round++)
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) {
        let dx = pts[j][0] - pts[i][0],
          dy = pts[j][1] - pts[i][1];
        const d = Math.hypot(dx, dy);
        if (d >= gap) continue;
        if (d < 0.5) {
          dx = 1;
          dy = 0;
        }
        const n = Math.hypot(dx, dy),
          push = (gap - d) / 2;
        pts[i][0] -= (dx / n) * push;
        pts[i][1] -= (dy / n) * push;
        pts[j][0] += (dx / n) * push;
        pts[j][1] += (dy / n) * push;
      }
  return pts;
}
// The crawl's pins and line, moved apart on screen at every zoom so two stops
// close together never hide each other's number (as the shared picture does).
let _cwMarks = null,
  _cwLine = null;
const CRAWL_PIN_GAP = 42; // a 34 px pin, or the 42 px one of the stop you're at
function crawlSpread() {
  if (!_cwLayer || !_cwMarks || !_cwMarks.length) return;
  const pts = _cwMarks.map((x) => {
    const q = map.latLngToLayerPoint([x.lat, x.lng]);
    return [q.x, q.y];
  });
  nudgeApart(pts, CRAWL_PIN_GAP);
  const ll = pts.map((q) => map.layerPointToLatLng(L.point(q[0], q[1])));
  _cwMarks.forEach((x, i) => x.m.setLatLng(ll[i]));
  if (_cwLine) _cwLine.setLatLngs(ll);
}
// keepHere: Search here stays (the same suggestion, redrawn).
function crawlMapDraw(ids, o, keepHere) {
  crawlMapOff(keepHere);
  // The other pins step aside (hidden, not taken off: a spot opened from the
  // crawl still finds its own pin), and the places or Districts view goes.
  document.getElementById('map').classList.add('cw-map');
  if (_plLvl !== 'spots') drawMarkers();
  const pts = [];
  _cwLayer = L.layerGroup();
  const line = [];
  ids.forEach((id) => {
    const s = crawlSpot(id);
    if (s) line.push([s.lat, s.lng]);
  });
  _cwLine = L.polyline(line, { className: 'cw-line', weight: 4, dashArray: '1 9', lineCap: 'round', interactive: false }).addTo(_cwLayer);
  _cwMarks = [];
  ids.forEach((id, i) => {
    const s = crawlSpot(id);
    if (!s) return;
    pts.push([s.lat, s.lng]);
    const cls = (o.state && o.state[i]) || '';
    const m = L.marker([s.lat, s.lng], {
      icon: L.divIcon({
        className: 'cw-pin-w',
        html: `<span class="cw-pin ${cls}">${i + 1}</span>`,
        iconSize: cls === 'now' ? [42, 42] : [34, 34],
        iconAnchor: cls === 'now' ? [21, 21] : [17, 17],
      }),
      title: spotTitle(s),
      alt: 'Stop ' + (i + 1) + ': ' + spotTitle(s),
      zIndexOffset: cls === 'now' ? 1000 : 0,
    })
      .on('click', () => crawlOpenSpot(id))
      .addTo(_cwLayer);
    _cwMarks.push({ m, lat: s.lat, lng: s.lng });
  });
  _cwLayer.addTo(map);
  if (!crawlMapDraw.on) {
    crawlMapDraw.on = true;
    map.on('zoomend', crawlSpread);
  }
  crawlSpread();
  if (o.start) pts.push([o.start.lat, o.start.lng]);
  // After the panel has its size, so the pins sit in the part of the map that shows.
  _cwFit = { pts, at: Date.now() };
  requestAnimationFrame(() => crawlFrame(pts));
}
function crawlMapOff(keepHere) {
  if (!keepHere) crawlHereShow(false);
  if (_cwLayer) {
    _cwLayer.remove();
    _cwLayer = null;
  }
  _cwMarks = null;
  _cwLine = null;
  _cwFit = null;
  const m = document.getElementById('map');
  if (m && m.classList.contains('cw-map')) {
    m.classList.remove('cw-map');
    // The places or Districts view again, if that's what this zoom shows.
    try {
      if (plLevel() !== _plLvl) drawMarkers();
    } catch (e) {}
  }
}
// Fitting the map waits for the sheet: once it has stopped growing or
// shrinking (the end, say, fills in after "Finishing your crawl…"), the pins
// are fitted again into the part of the map that shows.
let _cwFit = null; // { pts, at }
let _cwFitT = 0;
if (window.ResizeObserver) {
  new ResizeObserver(() => {
    if (!_cwFit || Date.now() - _cwFit.at > 2500) return;
    clearTimeout(_cwFitT);
    _cwFitT = setTimeout(() => _cwFit && crawlFrame(_cwFit.pts), 160);
  }).observe(document.getElementById('sidebar'));
}
function crawlFrame(pts) {
  if (!pts.length || !_cwLayer) return;
  map.invalidateSize();
  const mr = document.getElementById('map').getBoundingClientRect();
  const sb = document.getElementById('sidebar');
  let br = [40, 40];
  // Phones: the sheet's height once it has settled (it may still be growing or
  // shrinking from the view before): 62% of the screen, or as tall as the card.
  const sheetH = sb.classList.contains('cwon') ? sb.offsetHeight : sb.classList.contains('cwsug') ? crawlSugSheetH() : Math.round(innerHeight * 0.62);
  if (isPhoneLayout()) br = [40, Math.max(40, mr.bottom - (innerHeight - sheetH) + 28)];
  else {
    const r = sb.getBoundingClientRect();
    if (r.width && r.left < mr.right) br = [Math.max(40, mr.right - r.left + 40), 40];
  }
  map.fitBounds(L.latLngBounds(pts), {
    paddingTopLeft: [56, 36],
    paddingBottomRight: br,
    maxZoom: 17,
    animate: !motionReduced(),
  });
}

/* ── On the crawl ──
   "1 of 4 checked in", the bars, the stop, Check in, Directions, It's closed,
   Do this one later (the stop goes to the end; not when it's the last one
   left) and End the crawl. It's closed: Not open right now (the hours form)
   or Closed for good (the report), then Swap it for another spot or Take it
   off. Both change tonight's crawl only, never a saved one. */
function crawlStart() {
  const c = _cw;
  const ids = c && c.plans[c.n];
  if (!ids || !ids.length) return;
  crawlBegin(crawlWalkable(ids), {
    kind: c.kind,
    // The walk to stop 1 counts from where you are only when it's near.
    start: c.kind === 'me' && crawlD1(c) <= CRAWL_FIRST_KM ? c.start : null,
    name: c.cand && c.cand.c ? c.cand.c.name : '',
  });
}
function crawlStartSaved() {
  const c = _cwMine;
  if (!c) return;
  const ids = crawlWalkable(c.ids);
  if (ids.length < CRAWL_MIN) return;
  crawlBegin(ids, { kind: 'saved', listId: c.id, name: c.name });
}
function crawlBegin(ids, o) {
  if (ids.length < CRAWL_MIN) return;
  const old = crawlRunNow();
  if (old && !old.ended && old.ids.some((id) => old.done[id]) && old.ids.join() !== ids.join() && !confirm('Start this crawl instead? The one you’re on now stops here.')) return;
  const now = Date.now();
  _run = {
    ids: ids.slice(0, CRAWL_MAX),
    kind: o.kind,
    start: o.start || null,
    listId: o.listId || null,
    name: o.name || '',
    at: now,
    until: last6amHanoi(now) + 86400000,
    done: {},
    lastIn: null,
    ended: false,
    badge0: !!(cur && (cur.badges || []).includes('bia_crawl')),
  };
  _cwCyc = {};
  _cwEnd = null;
  _cwSub = '';
  crawlSave();
  crawlShowOn(true);
}
function crawlSave() {
  lsSet(CRAWL_KEY, _run ? JSON.stringify(_run) : null);
}
// The crawl under way, if there is one and it's before the next 6am in Hanoi.
function crawlRunNow() {
  if (_run && Date.now() >= _run.until) {
    _run = null;
    crawlSave();
  }
  return _run;
}
// On start-up: a crawl kept on this device (also one from an older version of
// the app: its skipped stops come back at the end), and a finish still owed.
function crawlLoad() {
  let r = null;
  try {
    r = JSON.parse(lsGet(CRAWL_KEY) || 'null');
  } catch (e) {}
  const ok =
    r &&
    Array.isArray(r.ids) &&
    r.ids.length >= CRAWL_MIN &&
    r.ids.length <= CRAWL_MAX &&
    typeof r.until === 'number' &&
    Date.now() < r.until &&
    r.until - Date.now() <= 86400000;
  if (!ok) {
    lsSet(CRAWL_KEY, null);
    _run = null;
  } else {
    const ids = [...new Set(r.ids.map(String))];
    const skip = r.skip || {};
    _run = {
      ids: ids.filter((id) => !skip[id]).concat(ids.filter((id) => skip[id])),
      kind: r.kind,
      start: r.start && isFinite(r.start.lat) ? r.start : null,
      listId: typeof r.listId === 'string' ? r.listId : null,
      name: typeof r.name === 'string' ? r.name.slice(0, CRAWL_NAME_MAX) : '',
      at: +r.at || Date.now(),
      until: r.until,
      done: r.done || {},
      lastIn: r.lastIn || null,
      ended: !!r.ended,
      badge0: !!r.badge0,
      uid: typeof r.uid === 'string' ? r.uid : null,
    };
    crawlSave();
  }
  crawlPill();
  crawlFinRetry();
}
// Since when a check-in counts tonight: the last 6am in Hanoi, or the last 8
// hours if that's longer (as the database counts it).
function crawlNightFrom(now) {
  return Math.min(last6amHanoi(now), now - CHECKIN_WINDOW_MS);
}
// Stops checked into tonight count as done.
function crawlTonight() {
  const r = _run;
  if (!r || !_myCheckins) return;
  const since = crawlNightFrom(Date.now());
  let changed = false;
  r.ids.forEach((id) => {
    const t = _myCheckins[id];
    // Not one the database said it has no check-in for.
    if (t && Date.parse(t) >= since && !r.done[id] && !(r.missing && r.missing.includes(id))) {
      r.done[id] = 1;
      changed = true;
    }
  });
  if (changed) crawlSave();
}
function crawlCurIdx() {
  const r = _run;
  return r ? r.ids.findIndex((id) => !r.done[id]) : -1;
}
// Where the rules start from for the stop you're heading to now.
function crawlRunCtx(i) {
  const r = _run;
  const prev = i > 0 ? crawlSpot(r.ids[i - 1]) : null;
  return {
    start: prev ? { lat: prev.lat, lng: prev.lng } : r.start,
    firstKm: prev ? CRAWL_HOP_KM : r.start ? CRAWL_FIRST_KM : null,
    fixedFirst: false,
    now: Date.now(),
    also: r.ids.slice(0, i),
  };
}
function crawlCheckedN(r) {
  return r.ids.filter((id) => r.done[id]).length;
}
function crawlBarsHTML(r, i) {
  return `<div class="cw-bars" aria-hidden="true">${r.ids.map((sid, k) => `<span class="cw-bar ${r.done[sid] ? 'done' : k === i ? 'now' : ''}"></span>`).join('')}</div>`;
}
function crawlOnHeadHTML(r, i) {
  return (
    `<div class="cw-onhead"><span class="cw-step">${crawlCheckedN(r)} of ${r.ids.length} checked in</span>` +
    '<button type="button" class="add-link cw-end" onclick="crawlFinish()">End the crawl</button>' +
    `<button type="button" class="hub-x cw-x" onclick="crawlHide()" aria-label="Close">${ic('close')}</button></div>` +
    crawlBarsHTML(r, i)
  );
}
function crawlShowOn(first) {
  const r = crawlRunNow();
  if (!r) return crawlClose();
  crawlTonight();
  const i = crawlCurIdx();
  if (i < 0) return crawlComplete();
  r.ended = false;
  _cwView = 'on';
  if (_cwSub === 'closed' || _cwSub === 'choice') return crawlShowClosed(first);
  const id = r.ids[i];
  const s = crawlSpot(id);
  const x = crawlRunCtx(i);
  const st = crawlState(s, 0, x.now);
  const name = esc(s ? spotTitle(s) : 'This spot');
  const legKm = x.start && s ? dist(x.start.lat, x.start.lng, s.lat, s.lng) : 0;
  const walk = legKm > 0.02 ? crawlWalkMin(legKm) : 0;
  let sub = 'Check in when you get there.';
  if (walk) sub = (walk < 60 ? walk + (walk === 1 ? ' minute' : ' minutes') : crawlWalkText(legKm).replace(/^about /, 'About ').replace(/ walk$/, '')) + ' on foot. ' + sub;
  const hrs = st === 'open' || st === 'closed' ? crawlHoursNow(s) : st === 'unknown' ? 'We don’t know the hours yet' : '';
  const warn = {
    gone: 'This spot isn’t on the map any more.',
    lost: name + ' has closed for good.',
    shut: name + ' is closed for now.',
    hetbia: name + ' is marked Hết bia today.',
  }[st];
  const left = r.ids.filter((x2) => !r.done[x2]).length;
  const missing = r.missing && r.missing.includes(id) ? '<p class="cw-onsub cw-miss">Bác Hơi has no check-in from you here tonight. Check in when you’re there.</p>' : '';
  const ciOk = !!s && s.status === 'active';
  const last = r.lastIn && crawlSpot(r.lastIn);
  const gmaps = s ? `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}&travelmode=walking` : '#';
  crawlPanel(
    'cw-on',
    crawlOnHeadHTML(r, i) +
      `<h2 class="cw-title cw-onname" tabindex="-1">${s ? `<button type="button" class="cw-name" onclick="crawlOpenSpot('${jsStr(id)}')">${name}</button>` : name}</h2>` +
      `<p class="cw-onsub">${esc(sub)}${hrs ? ' ' + esc(hrs) + '.' : ''}</p>` +
      missing +
      (warn ? `<div class="cw-warn" role="alert">${ic('warning-full')}<span>${warn}</span></div>` + crawlChoiceHTML(r, i) : '') +
      // Hết bia: someone may already be sitting there, so they can still check in.
      (st === 'hetbia'
        ? '<div class="cw-acts">' +
          `<button type="button" class="btn-line cw-in" onclick="crawlCheckIn()">${ic('checkin')} Check in anyway</button>` +
          `<a class="btn-line cw-dir" href="${gmaps}" target="_blank" rel="noopener">${ic('directions')} Directions</a></div>`
        : '') +
      (warn
        ? ''
        : '<div class="cw-acts">' +
          (ciOk ? `<button type="button" class="btn-gold cw-in" onclick="crawlCheckIn()">${ic('checkin')} Check in</button>` : '') +
          `<a class="btn-line cw-dir" href="${gmaps}" target="_blank" rel="noopener">${ic('directions')} Directions</a></div>` +
          '<div class="cw-acts2">' +
          `<button type="button" class="rt-extra cw-closed" onclick="crawlClosedTap()">It’s closed</button>` +
          (left > 1 ? '<button type="button" class="rt-extra cw-later" onclick="crawlLater()">Do this one later</button>' : '') +
          '</div>') +
      (last && canRateSpot(last) ? `<button type="button" class="add-link cw-rate" onclick="crawlRateLast()">${ic('glass')} Rate the last one</button>` : ''),
    first ? '.cw-onname' : null,
  );
  crawlMapDraw(r.ids, { state: r.ids.map((sid, k) => (r.done[sid] ? 'done' : k === i ? 'now' : '')) });
  crawlRefresh(id);
}
// Swap it for another spot, Take it off (3 spots left), or with only 2 left,
// End the crawl.
function crawlChoiceHTML(r, i) {
  const alt = crawlNearbySwap(r.ids, i, Date.now());
  const n = r.ids.length - 1;
  return (
    '<div class="cw-choice">' +
    (alt ? '<button type="button" class="btn-gold cw-big" id="cwSwapOn" onclick="crawlSwapOn()">Swap it for another spot</button>' : '') +
    (r.ids.length > CRAWL_MIN
      ? `<button type="button" class="btn-line cw-big" id="cwTakeOff" onclick="crawlTakeOff()">Take it off, ${n} ${n === 1 ? 'spot' : 'spots'} left</button>`
      : '<button type="button" class="btn-line cw-big" onclick="crawlFinish()">End the crawl</button>') +
    '</div>'
  );
}
// It's closed: Not open right now (the hours) or Closed for good (the report).
function crawlClosedTap() {
  _cwSub = 'closed';
  _cwClosedSent = '';
  crawlShowClosed(true);
}
function crawlShowClosed(first) {
  const r = crawlRunNow();
  const i = crawlCurIdx();
  if (!r || i < 0) return crawlShowOn();
  const id = r.ids[i];
  const s = crawlSpot(id);
  const name = esc(s ? spotTitle(s) : 'This spot');
  let html;
  if (_cwSub === 'closed') {
    html =
      `<div class="cw-scroll cw-closedp"><h2 class="cw-title" tabindex="-1">${name} is closed?</h2>` +
      '<p class="cw-sub">Thanks for telling us. It helps the next person.</p>' +
      '<div class="cw-opts">' +
      `<button type="button" class="cw-card" id="cwNotNow" onclick="crawlClosedHow('hours')"><span class="cw-card-t"><b>Not open right now</b><span class="cw-card-sub">Help us with its opening hours</span></span>${ic('next', 'cw-card-go')}</button>` +
      `<button type="button" class="cw-card" id="cwForGood" onclick="crawlClosedHow('report')"><span class="cw-card-t"><b>Closed for good</b><span class="cw-card-sub">We’ll check it and take it off the map</span></span>${ic('next', 'cw-card-go')}</button>` +
      '</div><button type="button" class="btn-line cw-big" onclick="crawlClosedBack()">Back</button></div>';
  } else {
    const sent = _cwClosedSent;
    html =
      '<div class="cw-scroll cw-closedp"><div class="cw-added-head">' +
      (sent ? ic('success-full', 'cw-added-ic') : '') +
      `<div><h2 class="cw-title" tabindex="-1">${sent ? 'Sent, thank you' : 'What about your crawl?'}</h2>` +
      (sent ? '<p class="cw-sub">What about your crawl?</p>' : `<p class="cw-sub">${name} stays on your saved crawl. This only changes tonight’s.</p>`) +
      '</div></div>' +
      crawlChoiceHTML(r, i) +
      '</div>';
  }
  crawlPanel('cw-on', html, first ? '.cw-title' : null, 'crawl-closed');
  crawlMapDraw(r.ids, { state: r.ids.map((sid, k) => (r.done[sid] ? 'done' : k === i ? 'now' : '')) });
}
// Leaving It's closed for the stop: its Back entry becomes the crawl's. No
// history step here: one right after the hours or report sheet has closed
// (which takes its own step back) could let a real Back through.
function crawlSubLeft() {
  if (_navSig === 'crawl-closed') _navStack[_navStack.length - 1] = _navSig = 'crawl';
}
function crawlClosedBack() {
  _cwSub = '';
  crawlSubLeft();
  crawlShowOn(true);
}
// The choice shows under the form, so closing the form (sent or not) leaves it.
function crawlClosedHow(how) {
  const r = crawlRunNow();
  const i = crawlCurIdx();
  if (!r || i < 0) return;
  const id = r.ids[i];
  _cwSub = 'choice';
  crawlShowClosed(true);
  if (offlineBlock()) return;
  if (!cur) return joinPrompt(how === 'hours' ? 'hours' : 'report', id, 'crawl');
  if (how === 'hours') suggestHours(id);
  else reportSpot(id, 'Closed down');
}
// The report form says here when it was sent.
function crawlReportDid(id) {
  if (_cwView === 'on' && _cwSub && _run && _run.ids[crawlCurIdx()] === id) {
    _cwClosedSent = 'report';
    crawlShowOn();
    return true;
  }
  return false;
}
function crawlSwapOn() {
  const r = _run;
  const i = crawlCurIdx();
  if (!r || i < 0) return;
  const nx = crawlNearbySwap(r.ids, i, Date.now());
  if (!nx) return;
  r.ids[i] = nx;
  delete r.done[nx];
  crawlSave();
  crawlLeaveSub();
  crawlShowOn(true);
  const s = crawlSpot(nx);
  if (s) crawlSay('Stop ' + (i + 1) + ' is now ' + spotTitle(s) + '.');
}
function crawlTakeOff() {
  const r = _run;
  const i = crawlCurIdx();
  if (!r || i < 0 || r.ids.length <= CRAWL_MIN) return;
  r.ids.splice(i, 1);
  crawlSave();
  crawlLeaveSub();
  crawlShowOn(true);
}
function crawlLeaveSub() {
  _cwSub = '';
  _cwClosedSent = '';
  crawlSubLeft();
}
// Do this one later: the stop goes to the end of tonight's crawl.
function crawlLater() {
  const r = _run;
  const i = crawlCurIdx();
  if (!r || i < 0 || r.ids.filter((x) => !r.done[x]).length < 2) return;
  const [id] = r.ids.splice(i, 1);
  r.ids.push(id);
  crawlSave();
  crawlShowOn(true);
  const s = crawlSpot(id);
  if (s) crawlSay(spotTitle(s) + ' is now the last stop.');
}
// The stop you're heading to: read its state again (someone may have marked
// Hết bia, or closed or deleted it), at most once a minute. Offline, what's
// loaded stays.
function crawlRefresh(id) {
  if (!navigator.onLine || Date.now() - (_cwFresh[id] || 0) < 60000) return;
  _cwFresh[id] = Date.now();
  Promise.resolve(db.from('spots').select('status,het_bia_at,open_h,close_h').eq('id', id).maybeSingle()).then(
    ({ data, error }) => {
      const s = byId(id);
      if (error || !s) return;
      const was = [_cwGone.has(id), s.status, s.hetBiaAt || null, s.openH, s.closeH].join('|');
      if (!data) _cwGone.add(id);
      else Object.assign(s, { status: data.status, hetBiaAt: data.het_bia_at || null, openH: data.open_h, closeH: data.close_h });
      const now = [_cwGone.has(id), s.status, s.hetBiaAt || null, s.openH, s.closeH].join('|');
      if (was !== now && _cwView === 'on' && !_cwSub && _run && _run.ids[crawlCurIdx()] === id && crawlShown('cw-on')) crawlShowOn();
    },
    () => {},
  );
}
function crawlCheckIn() {
  const r = _run;
  const i = crawlCurIdx();
  if (!r || i < 0) return;
  checkIn(r.ids[i], 'crawl');
}
// A check-in at a stop (or "already checked in here"): that stop is done.
function crawlCheckedIn(id) {
  const r = crawlRunNow();
  if (!r || !r.ids.includes(id)) return;
  r.done[id] = 1;
  if (r.missing) r.missing = r.missing.filter((x) => x !== id);
  r.lastIn = id;
  if (cur) r.uid = cur.id; // whose check-ins they are
  crawlSave();
  crawlPill();
}
// Once the check-in's own moments have closed (the sheet, any rating, the
// stamp and badge cards): back to the crawl, unless something else was opened.
function crawlAfterCheckIn(id) {
  if (!crawlRunNow()) return;
  if (!document.querySelector(`#sidebarBody > .sv[data-spot="${id}"]`)) return crawlPill();
  if (_navSig === 'detail:' + id && _navStack[_navStack.length - 2] === 'crawl') navTrim(1);
  crawlShowOn(true);
}
function crawlRateLast() {
  const r = _run;
  if (!r || !r.lastIn) return;
  openRate(r.lastIn, null, () => {
    if (crawlShown('cw-on')) crawlShowOn();
  });
}
// Close the card: the crawl carries on, and the button on the map opens it.
function crawlHide() {
  _cwSub = '';
  closePage();
  crawlPill();
}
function crawlResume() {
  if (!crawlRunNow()) return crawlPill();
  _run.ended = false;
  crawlShowOn(true);
}

/* ── Complete, or not yet ──
   With a check-in at every stop of tonight's crawl, the database is asked
   (complete_crawl). Only "ok" and "already" show "Crawl complete!". "missing"
   goes back to the first stop without one. If it can't be reached, the finish
   is kept on this phone (bhCrawlFin) and tried again by itself (back online,
   back in view, every minute, the next start) for as long as the database
   would still count those check-ins. Ending early: "That was your crawl",
   with Carry on until 6am. */
const CRAWL_DAY = 86400000;
let _cwFinBusy = false;
async function crawlFinCall(ids, listId) {
  if (!cur) return { result: 'not signed in' };
  try {
    const { data, error } = await db.rpc('complete_crawl', { p_spot_ids: ids, p_list_id: listId || null });
    if (error) return { result: crawlMissing(error) ? 'not ready' : 'offline' };
    const res = data && typeof data === 'object' ? data : {};
    if (['ok', 'already', 'missing', 'bad crawl', 'not signed in'].includes(res.result))
      return { result: res.result, missing: Array.isArray(res.missing) ? res.missing.map(String) : [] };
    return { result: 'offline' };
  } catch (e) {
    return { result: 'offline' };
  }
}
// Until when the database still counts these check-ins: each one counts until
// the 6am after it, or for 8 hours if that's longer.
function crawlFinDeadline(times, now) {
  const ts = Object.values(times || {})
    .map((t) => Date.parse(t))
    .filter((t) => isFinite(t));
  if (!ts.length) return last6amHanoi(now) + CRAWL_DAY;
  return Math.min(...ts.map((t) => Math.max(last6amHanoi(t) + CRAWL_DAY, t + CHECKIN_WINDOW_MS)));
}
// The night a crawl counts for ('2026-12-28'): the Hanoi date, 6am to 6am.
function crawlNight(now) {
  return new Date(last6amHanoi(now) + 7 * 3600000).toISOString().slice(0, 10);
}
function crawlTimesOf(ids) {
  const out = {};
  ids.forEach((id) => (out[id] = (_myCheckins && _myCheckins[id]) || null));
  return out;
}
async function crawlComplete() {
  const r = crawlRunNow();
  if (!r) return crawlClose();
  const ids = r.ids.slice();
  _cwEnd = { state: 'wait', ids, times: crawlTimesOf(ids), done: Object.assign({}, r.done), name: r.name, listId: r.listId, kind: r.kind, badge0: r.badge0, at: r.at, uid: r.uid || (cur && cur.id) || null };
  _cwView = 'end';
  _cwSub = '';
  crawlShowEnd();
  const end = _cwEnd;
  const res = await crawlFinCall(ids, r.listId);
  if (_cwEnd !== end) return;
  crawlFinShow(res, end);
}
function crawlFinShow(res, end) {
  const r = _run;
  if (res.result === 'missing') {
    // The database has no check-in there tonight: what this phone remembered
    // doesn't count.
    res.missing.forEach((id) => _myCheckins && delete _myCheckins[id]);
    if (r) {
      res.missing.forEach((id) => delete r.done[id]);
      r.missing = res.missing.slice();
      // A stop the database says is missing goes first, in tonight's order.
      crawlSave();
    }
    _cwEnd = null;
    if (r && crawlCurIdx() >= 0) return crawlShowOn(true);
    end.state = 'missing';
    end.missing = res.missing;
    _cwEnd = end;
    return crawlShowEnd();
  }
  if (res.result === 'ok' || res.result === 'already') {
    end.state = 'complete';
    if (end.listId) _cwDoneOn[end.listId] = crawlNight(Date.now());
    crawlFinStore(null);
  } else if (res.result === 'offline' || res.result === 'not signed in') {
    end.state = res.result === 'offline' ? 'offline' : 'signin';
    // Kept with whose check-ins they are: it's sent only for that person.
    crawlFinStore({ ids: end.ids, listId: end.listId, times: end.times, name: end.name, uid: end.uid, deadline: crawlFinDeadline(end.times, Date.now()) });
  } else end.state = res.result === 'not ready' ? 'old' : 'bad';
  // Every stop checked in: nothing left to carry on with.
  if (_run && _run.ids.every((id) => _run.done[id])) {
    _run = null;
    crawlSave();
  }
  _cwEnd = end;
  if (_cwView === 'end') crawlShowEnd();
}
function crawlFinStore(f) {
  lsSet(CRAWL_FIN_KEY, f ? JSON.stringify(f) : null);
}
function crawlFinGet() {
  try {
    const f = JSON.parse(lsGet(CRAWL_FIN_KEY) || 'null');
    if (f && Array.isArray(f.ids) && f.ids.length >= CRAWL_MIN && f.ids.length <= CRAWL_MAX && typeof f.deadline === 'number' && typeof f.uid === 'string' && f.uid) return f;
  } catch (e) {}
  return null;
}
// A finish still owed: try again, quietly, while the database would accept it.
async function crawlFinRetry() {
  const f = crawlFinGet();
  if (!f || _cwFinBusy) return;
  if (Date.now() >= f.deadline) {
    crawlFinStore(null);
    if (!cur || cur.id !== f.uid) return; // not theirs to be told
    if (_cwEnd && _cwEnd.state === 'offline') {
      _cwEnd.state = 'late';
      if (_cwView === 'end' && crawlShown('cw-endp')) crawlShowEnd();
    } else showToast(esc('Your bia crawl couldn’t be finished: Bác Hơi couldn’t be reached in time.'), 6000);
    return;
  }
  if (navigator.onLine === false) return;
  _cwFinBusy = true;
  try {
    await Promise.resolve(_authP).catch(() => {});
    // Only for the person whose check-ins they are (it waits while someone
    // else, or nobody, is signed in).
    if (!cur || cur.id !== f.uid) return;
    const res = await crawlFinCall(f.ids, f.listId);
    if (res.result === 'offline' || res.result === 'not signed in' || res.result === 'not ready') return;
    crawlFinStore(null);
    const shown = _cwEnd && ['offline', 'signin'].includes(_cwEnd.state) && _cwEnd.ids.join() === f.ids.join() && _cwView === 'end' && crawlShown('cw-endp');
    if (res.result === 'ok' || res.result === 'already') {
      if (f.listId) _cwDoneOn[f.listId] = crawlNight(Date.now());
      if (shown) {
        _cwEnd.state = 'complete';
        crawlShowEnd();
      } else showToast(ic('checkin-full') + ' ' + esc((f.name ? f.name + ': ' : '') + 'crawl complete!'), 5000);
    } else if (res.result === 'missing') {
      if (shown) {
        _cwEnd.state = 'missing';
        _cwEnd.missing = res.missing;
        res.missing.forEach((id) => delete _cwEnd.done[id]);
        crawlShowEnd();
      } else showToast(esc('Your bia crawl couldn’t be completed: a check-in is missing.'), 6000);
    }
  } finally {
    _cwFinBusy = false;
  }
}
window.addEventListener('online', () => crawlFinRetry());
setInterval(() => {
  if (crawlFinGet()) crawlFinRetry();
}, 60000);
// End the crawl: with every stop checked in, it's finished; otherwise "That
// was your crawl", and Carry on until 6am.
function crawlFinish() {
  const r = crawlRunNow();
  if (!r) return crawlClose();
  crawlTonight();
  if (r.ids.every((id) => r.done[id])) return crawlComplete();
  r.ended = true;
  crawlSave();
  _cwSub = '';
  crawlSubLeft();
  _cwEnd = { state: 'partial', ids: r.ids.slice(), times: crawlTimesOf(r.ids), done: Object.assign({}, r.done), name: r.name, listId: r.listId, kind: r.kind, badge0: r.badge0, at: r.at };
  crawlShowEnd();
}
function crawlShowEnd() {
  const e = _cwEnd;
  if (!e) return crawlClose();
  _cwView = 'end';
  const n = e.ids.length;
  const got = e.ids.filter((id) => e.done[id]).length;
  const titles = { complete: 'Crawl complete!', wait: 'Finishing your crawl…' };
  const lines = {
    complete: 'You checked in at all ' + n + ' spots.',
    wait: '',
    offline: 'Saved on this phone. We’ll finish this when you’re back online.',
    signin: 'Sign in again to finish your crawl.',
    late: 'Bác Hơi couldn’t be reached in time, so this crawl couldn’t be finished.',
    old: 'You checked in at all ' + n + ' spots.',
    bad: 'This crawl couldn’t be completed.',
    partial:
      got === 0
        ? 'You didn’t check in anywhere this time. Check in at all of them to complete it.'
        : 'You checked in at ' + got + ' of ' + n + ' spots. Check in at all of them to complete it.',
    missing: 'You checked in at ' + got + ' of ' + n + ' spots. Check in at all of them to complete it.',
  };
  const list =
    e.state === 'wait'
      ? ''
      : '<ul class="cw-endlist">' +
        e.ids
          .map((id, i) => {
            const s = crawlSpot(id);
            const nm = esc(s ? spotTitle(s) : 'A spot');
            if (e.done[id]) {
              const t = e.times[id] ? crawlHanoiTime(e.times[id]) : '';
              return `<li class="cw-endrow">${ic('checkin-full', 'cw-endic')}<span class="cw-endname">${nm}</span><span class="cw-endtime">${t || 'Checked in'}</span></li>`;
            }
            return `<li class="cw-endrow cw-endmiss"><span class="cw-num" aria-hidden="true">${i + 1}</span><span class="cw-endname">${nm}</span><span class="cw-endtime">Not checked in</span></li>`;
          })
          .join('') +
        '</ul>';
  const badge = !e.badge0 && !!_badgeJustNow.bia_crawl && _badgeJustNow.bia_crawl >= e.at;
  const r = crawlRunNow();
  const carry = e.state === 'partial' && r && r.ended ? '<button type="button" class="btn-line cw-big cw-carry2" id="cwCarryOn" onclick="crawlCarryOn()">Carry on</button>' : '';
  const signin = e.state === 'signin' ? '<button type="button" class="btn-gold cw-big" onclick="openJoin(false)">Sign in</button>' : '';
  crawlPanel(
    'cw-endp',
    '<div class="cw-scroll"><div class="cw-head"><h2 class="cw-title" tabindex="-1">' +
      (titles[e.state] || 'That was your crawl') +
      '</h2>' +
      crawlXHTML('crawlDone()') +
      '</div>' +
      (e.state === 'wait'
        ? `<p class="cw-sub" role="status">${ic('wait', 'ic-spin')} Checking your check-ins…</p>`
        : `<p class="cw-endline" role="status">${esc(lines[e.state] || '')}</p>`) +
      list +
      (badge && e.state !== 'wait' ? `<p class="cw-badge">${ic('awards')} You earned the Bia Crawl badge.</p>` : '') +
      (e.state === 'wait' ? '' : '<p class="cw-endline cw-safe">Get home safe.</p>') +
      carry +
      signin +
      '</div><div class="cw-foot">' +
      crawlShareBtnHTML('end') +
      '<button type="button" class="btn-gold cw-go" onclick="crawlDone()">Done</button></div>',
    '.cw-title',
  );
  crawlMapDraw(e.ids, { state: e.ids.map((id) => (e.done[id] ? 'done' : '')) });
}
function crawlDone() {
  _cwEnd = null;
  _cw = null;
  _cwMine = null;
  _cwView = '';
  _cwSub = '';
  closePage();
  crawlPill();
}

/* ── Sharing a crawl ──
   A link, https://bachoi.app/?crawl=ID,ID,ID,ID, that opens the plan with
   exactly those stops in that order (after the 18+ card, signed in or not).
   It holds the spots and nothing else: no name, no position, nothing of who
   shared it. 2 to 8 spots the map knows, unknown or repeated ones left out;
   anything else opens the map as usual. Sharing a private crawl doesn't make
   it public. With it, a picture made here on the phone (nothing is
   uploaded): the crawl's name, the stops, the walking times and the numbered
   route on a plain background. A phone that can't share pictures shares the
   link; a computer gets Copy link and Save picture. */
function crawlLinkUrl(ids) {
  return 'https://bachoi.app/?crawl=' + ids.map((id) => encodeURIComponent(id)).join(',');
}
// The stops in a ?crawl= value, or null for anything that isn't 2 to 8 of them.
function crawlLinkIds(q) {
  if (typeof q !== 'string' || !q || q.length > 800) return null;
  const parts = q
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (!parts.length || parts.length > 24) return null;
  const out = [];
  parts.forEach((p) => {
    const s = byId(p);
    if (s && !out.includes(s.id)) out.push(s.id);
  });
  return out.length >= CRAWL_MIN && out.length <= CRAWL_MAX ? out : null;
}
function crawlFromLink(ids) {
  const ok = (ids || []).filter((id) => byId(id));
  if (ok.length < CRAWL_MIN) return;
  _cw = { kind: 'link', start: null, now: Date.now(), n: ok.length, plans: { [ok.length]: ok.slice() } };
  _cwCyc = {};
  _cwView = 'plan';
  crawlShowPlan();
}
function crawlShareIds(which) {
  if (which === 'end') return _cwEnd ? _cwEnd.ids : null;
  if (_cwView === 'mine' && _cwMine) return crawlWalkable(_cwMine.ids);
  return _cw && _cw.plans ? _cw.plans[_cw.n] : null;
}
function crawlShareName(which) {
  if (which === 'end') return (_cwEnd && _cwEnd.name) || '';
  if (_cwView === 'mine' && _cwMine) return _cwMine.name;
  return '';
}
function crawlShareTitle(ids, name) {
  if (name) return name;
  const a = crawlArea(ids);
  return a ? 'Bia crawl in ' + a : 'A bia crawl';
}
async function crawlShare(which) {
  const ids = crawlShareIds(which);
  if (!ids || ids.length < CRAWL_MIN) return;
  const name = crawlShareName(which);
  const url = crawlLinkUrl(ids);
  const title = crawlShareTitle(ids, name);
  const text = title + ': ' + crawlLine(ids) + '.';
  const desk = document.documentElement.classList.contains('lay-desk');
  if (!desk && navigator.share) {
    let file = null;
    try {
      const blob = await crawlCardBlob(ids, name);
      if (blob) file = new File([blob], 'bia-crawl.png', { type: 'image/png' });
    } catch (e) {}
    try {
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title, text: text + ' ' + url });
      else await navigator.share({ title, text, url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  crawlShareSheet(ids, url, title, name);
}
// A computer (or a phone that can't share): the picture, Copy link, Save picture.
async function crawlShareSheet(ids, url, title, name) {
  let src = '';
  try {
    const blob = await crawlCardBlob(ids, name);
    if (blob) src = URL.createObjectURL(blob);
  } catch (e) {}
  window._cwShare = { url, src };
  modal(
    `<h2 style="margin:0 0 10px">Share this crawl</h2>` +
      (src ? `<img class="cw-card-img" src="${src}" alt="${esc(title)}: the stops and the walk between them">` : '') +
      `<div class="cw-share-link">${esc(url)}</div>` +
      `<div class="cw-share-btns"><button type="button" class="btn-gold" onclick="crawlCopyLink()">${ic('link')} Copy link</button>` +
      (src ? `<a class="btn-line" href="${src}" download="bia-crawl.png" onclick="crawlSaved()">${ic('download')} Save picture</a>` : '') +
      '</div><button type="button" class="btn-line" style="width:100%;margin-top:8px" onclick="closeModal()">Close</button>',
  );
}
async function crawlCopyLink() {
  const u = window._cwShare && window._cwShare.url;
  if (!u) return;
  try {
    await navigator.clipboard.writeText(u);
    showToast(ic('link') + ' Link copied to clipboard!');
  } catch (e) {
    prompt('Copy this link:', u);
  }
}
function crawlSaved() {
  setTimeout(() => showToast(ic('download') + ' Picture saved.'), 300);
}
// The picture: 1080 px wide, drawn here. null if this browser can't draw it.
// The name takes up to two lines; each stop's name gets smaller, then is cut.
async function crawlCardBlob(ids, name) {
  const stops = ids.map((id) => crawlSpot(id)).filter(Boolean);
  if (!stops.length) return null;
  const FONT = "'Be Vietnam Pro', system-ui, sans-serif";
  try {
    if (document.fonts && document.fonts.load)
      await Promise.race([
        Promise.all([document.fonts.load('800 40px "Be Vietnam Pro"', 'Bác Hơi Đường'), document.fonts.load('500 40px "Be Vietnam Pro"', 'Bác Hơi Đường')]),
        new Promise((r) => setTimeout(r, 1200)),
      ]);
  } catch (e) {}
  const k = 1080 / 624;
  const px = (v) => Math.round(v * k);
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  if (!g) return null;
  const W = 1080;
  const L0 = px(38),
    R0 = W - px(38);
  // Fits text into a width: smaller first (down to min), then cut with an ellipsis.
  const fit = (t, weight, size, min, maxW) => {
    let s = size;
    g.font = `${weight} ${px(s)}px ${FONT}`;
    while (g.measureText(t).width > maxW && s > min) {
      s -= 1;
      g.font = `${weight} ${px(s)}px ${FONT}`;
    }
    if (g.measureText(t).width <= maxW) return t;
    let u = t;
    while (u.length > 1 && g.measureText(u + '…').width > maxW) u = u.slice(0, -1);
    return u.trimEnd() + '…';
  };
  // The title on one or two lines, at the largest size (44 down to 30) at
  // which it fits; still longer, the second line is cut with an ellipsis.
  const title = crawlShareTitle(ids, name);
  const split = (size) => {
    g.font = `800 ${px(size)}px ${FONT}`;
    const lines = [''];
    title.split(' ').forEach((w) => {
      const last = lines[lines.length - 1];
      const t = last ? last + ' ' + w : w;
      if (last && g.measureText(t).width > R0 - L0) lines.push(w);
      else lines[lines.length - 1] = t;
    });
    return lines;
  };
  const tooWide = (lines, size) => {
    g.font = `800 ${px(size)}px ${FONT}`;
    return lines.some((t) => g.measureText(t).width > R0 - L0);
  };
  let ts = 44,
    tl = split(ts);
  while (ts > 30 && (tl.length > 2 || tooWide(tl, ts))) tl = split((ts -= 2));
  if (tl.length > 2) tl = [tl[0], tl.slice(1).join(' ')];
  const lineH = Math.round(ts * 1.2);
  const extra = (tl.length - 1) * lineH;
  const rowsTop = 560 + extra,
    rowH = stops.length > 5 ? 58 : 67;
  const footY = rowsTop + stops.length * rowH + 100;
  const H = Math.round((footY + 56) * k);
  c.width = W;
  c.height = H;
  const BG = '#241b12',
    CREAM = '#f6f1e7',
    SOFT = '#cfc5b2',
    GOLD = '#f5b301',
    PAPER = '#efe7d7',
    INK = '#241b12';
  g.fillStyle = BG;
  g.fillRect(0, 0, W, H);
  g.textBaseline = 'alphabetic';
  g.fillStyle = GOLD;
  g.font = `800 ${px(24)}px ${FONT}`;
  g.fillText('Bác Hơi', L0, px(64));
  g.fillStyle = CREAM;
  tl.forEach((t, i) => g.fillText(fit(t, 800, ts, ts, R0 - L0), L0, px(124 + i * lineH)));
  g.fillStyle = SOFT;
  g.font = `500 ${px(23)}px ${FONT}`;
  g.fillText(crawlLine(stops.map((s) => s.id)), L0, px(166 + extra));
  // The route, on a plain background.
  const bx = L0,
    by = px(200 + extra),
    bw = R0 - L0,
    bh = px(305),
    rad = px(24);
  g.fillStyle = PAPER;
  g.beginPath();
  if (g.roundRect) g.roundRect(bx, by, bw, bh, rad);
  else g.rect(bx, by, bw, bh);
  g.fill();
  const lat0 = stops.reduce((a, s) => a + s.lat, 0) / stops.length;
  const cos = Math.cos((lat0 * Math.PI) / 180);
  const xs = stops.map((s) => s.lng * cos),
    ys = stops.map((s) => -s.lat);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minY = Math.min(...ys),
    maxY = Math.max(...ys);
  const pad = px(48);
  const span = Math.max(maxX - minX, ((maxY - minY) * (bw - 2 * pad)) / (bh - 2 * pad), 1e-9);
  const scale = (bw - 2 * pad) / span;
  const ox = bx + bw / 2 - ((minX + maxX) / 2) * scale,
    oy = by + bh / 2 - ((minY + maxY) / 2) * scale;
  const pts = stops.map((s, i) => [ox + xs[i] * scale, oy + ys[i] * scale]);
  // Stops right next to each other: nudged apart so every number shows
  // (smaller pins when there are many).
  const pinR = px(stops.length > 5 ? 19 : 26);
  nudgeApart(pts, pinR * 2 + px(4));
  pts.forEach((p) => {
    p[0] = Math.min(bx + bw - pinR - px(4), Math.max(bx + pinR + px(4), p[0]));
    p[1] = Math.min(by + bh - pinR - px(4), Math.max(by + pinR + px(4), p[1]));
  });
  g.strokeStyle = INK;
  g.lineWidth = px(5);
  g.lineCap = 'round';
  g.setLineDash([1, px(13)]);
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.stroke();
  g.setLineDash([]);
  const disc = (x, y, r, n, border) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = GOLD;
    g.fill();
    if (border) {
      g.lineWidth = px(4);
      g.strokeStyle = INK;
      g.stroke();
    }
    g.fillStyle = INK;
    g.font = `800 ${Math.round(r * 1.05)}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(n), x, y + px(1));
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
  };
  // The last stop first, so stop 1 sits on top.
  for (let i = pts.length - 1; i >= 0; i--) disc(pts[i][0], pts[i][1], pinR, i + 1, true);
  // The stops: number, name, walk from the one before.
  const legs = crawlLegs(
    stops.map((s) => s.id),
    null,
  );
  const rowR = px(rowH > 60 ? 24 : 21);
  stops.forEach((s, i) => {
    const y = px(rowsTop + i * rowH);
    disc(L0 + rowR, y, rowR, i + 1, false);
    const m = i ? crawlWalkMin(legs[i]) : 0;
    const right = i ? (m < 60 ? m + ' min' : crawlWalkText(legs[i]).replace(/^about | walk$/g, '')) : 'start';
    g.font = `500 ${px(21)}px ${FONT}`;
    const rw = g.measureText(right).width;
    g.fillStyle = SOFT;
    g.textBaseline = 'middle';
    g.fillText(right, R0 - rw, y);
    g.fillStyle = CREAM;
    // Every name at much the same size; a long one is cut with an ellipsis.
    const nm = fit(spotTitle(s), 800, rowH > 60 ? 28 : 25, 22, R0 - rw - px(24) - (L0 + px(68)));
    g.fillText(nm, L0 + px(68), y + px(1));
    g.textBaseline = 'alphabetic';
  });
  g.fillStyle = CREAM;
  g.font = `500 ${px(23)}px ${FONT}`;
  const lead = 'Open it on the map: ';
  g.fillText(lead, L0, px(footY));
  g.fillStyle = GOLD;
  g.font = `800 ${px(23)}px ${FONT}`;
  g.fillText('bachoi.app', L0 + g.measureText(lead).width + px(2), px(footY));
  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'));
}

/* ── The button on the map while a crawl runs ── */
// "Bia crawl · 1 of 4 checked in", top left under the zoom buttons: clear of
// Search, Near me (and its chip) and the bottom bar. Hidden while the crawl
// shows, while a spot is being picked, and once the crawl is ended.
function crawlPanelShown() {
  const body = document.getElementById('sidebarBody');
  if (!body || !body.querySelector(':scope > .crawl-panel')) return false;
  if (isPhoneLayout()) return document.getElementById('sidebar').classList.contains('open');
  return !document.documentElement.classList.contains('side-hidden');
}
function crawlPill() {
  let el = document.getElementById('crawlPill');
  const r = crawlRunNow();
  if (!r || r.ended || _cwPick || crawlPanelShown()) {
    if (el) el.hidden = true;
    return;
  }
  // A map control in the top left corner, so it sits under the zoom buttons.
  if (!el && typeof map !== 'undefined' && map) {
    const Pill = L.Control.extend({
      options: { position: 'topleft' },
      onAdd() {
        const b = L.DomUtil.create('button', 'crawl-pill');
        b.type = 'button';
        b.id = 'crawlPill';
        L.DomEvent.disableClickPropagation(b);
        L.DomEvent.disableScrollPropagation(b);
        b.addEventListener('click', crawlResume);
        return b;
      },
    });
    new Pill().addTo(map);
    el = document.getElementById('crawlPill');
  }
  if (!el) return;
  el.innerHTML = ic('directions') + '<span>Bia crawl · ' + crawlCheckedN(r) + ' of ' + r.ids.length + ' checked in</span>';
  el.hidden = false;
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && typeof spots !== 'undefined') {
    crawlPill();
    crawlFinRetry();
  }
});

/* ============================================================
   HELP FILL THE MAP: spots near you missing a photo, hours or a rating
   ============================================================
   Opened from Discover, and nowhere else: no pop-ups, numbers or dots ask
   anyone to do this. Nearest first, from where you are if you've already
   allowed it, otherwise from the middle of the map (with Use my location);
   10 spots, then Show more spots. Each spot shows only what it's missing, at
   most three buttons, in this order: Rate it (no rating at all) or Rate the
   food (rated, but no food score), Add a photo, Add a menu photo, Add the
   hours. Nothing you've done already (rated it, or hours you suggested that
   are still waiting), and nothing for the price, which only a check-in adds.
   Each button opens today's own screen; once it's done, "Done, thank you"
   (or "Sent, thank you" for hours an admin still checks) takes its place for
   this visit. At the foot, signed in: the photo or rating badge you're
   closest to, with the numbers from the badge list. */
const FILL_PAGE = 10;
const FILL_BTN = {
  rate: ['glass', 'Rate it'],
  food: ['bowl', 'Rate the food'],
  photo: ['photos', 'Add a photo'],
  menu: ['photos', 'Add a menu photo'],
  hours: ['hours', 'Add the hours'],
};
// The photo and rating badges, with what they count (one, more than one).
const FILL_BADGES = [
  ['photographer', 'photo', 'photos'],
  ['gallery_owner', 'photo', 'photos'],
  ['first_review', 'rating', 'ratings'],
  ['regular', 'rating', 'ratings'],
  ['critic', 'rating', 'ratings'],
  ['century_club', 'rating', 'ratings'],
  ['beer_sommelier', 'spot rated for beer', 'spots rated for beer'],
  ['foodie', 'spot rated for food', 'spots rated for food'],
];
let _fill = null; // { kind, start, shown, all: [{ id, d, needs }], did: { id: { kind: 'done' | 'sent' } }, pending }

// What a spot is missing that you could add, in order, at most three.
function fillNeeds(s, pending) {
  if (!s || s.status !== 'active') return [];
  const out = [];
  if (!(cur && myLatestReview(s))) {
    if (!ratingCount(s)) out.push('rate');
    else if (!catAvg(s, 'food')) out.push('food');
  }
  if (!(s.photos || []).length) out.push('photo');
  if (!(s.menuPhotos || []).length) out.push('menu');
  if (!crawlHoursKnown(s) && !(pending && pending.has(s.id))) out.push('hours');
  return out.slice(0, 3);
}
function showFillMap(then) {
  if (liveDown()) {
    hubPanel('fill', 'Help fill the map', liveNoteHTML('What spots are missing', 'showFillMap') + '<button type="button" class="btn-line btn-sm live-retry" onclick="dataRetry()">Try again</button>');
    return;
  }
  _fill = { kind: 'wait', shown: FILL_PAGE, did: {}, pending: new Set(), all: [] };
  fillPanel(
    '<p class="fill-sub" role="status">' + ic('wait', 'ic-spin') + ' Finding spots near you…</p>',
  );
  const f = _fill;
  // Hours you've suggested that are still waiting: no button for those.
  const pend = cur
    ? Promise.resolve(
        db.from('hours_suggestions').select('spot_id').eq('user_id', cur.id).eq('status', 'pending'),
      ).then(
        ({ data }) => new Set((data || []).map((r) => r.spot_id)),
        () => new Set(),
      )
    : Promise.resolve(new Set());
  Promise.all([crawlWhereQuiet(), pend]).then(([me, pending]) => {
    if (_fill !== f) return;
    f.pending = pending;
    fillFrom(me ? 'me' : 'map', me || crawlMapMiddle());
    if (typeof then === 'function') then();
  });
}
// Nearest first from a point.
function fillFrom(kind, start) {
  const f = _fill;
  if (!f) return;
  f.kind = kind;
  f.start = start;
  f.shown = FILL_PAGE;
  f.all = spots
    .filter((s) => s.status === 'active' && isFinite(+s.lat) && isFinite(+s.lng))
    .map((s) => ({ id: s.id, d: dist(start.lat, start.lng, s.lat, s.lng), needs: fillNeeds(s, f.pending) }))
    .filter((x) => x.needs.length)
    .sort((a, b) => a.d - b.d || crawlIdCmp(a.id, b.id));
  fillRender();
}
function fillUseMe() {
  if (!navigator.geolocation) return showToast('Location not available on this device.');
  showToast(ic('locate') + ' Finding you…', 4000);
  navigator.geolocation.getCurrentPosition(
    (p) => {
      if (!_fill || _navSig !== 'fill') return;
      fillFrom('me', { lat: p.coords.latitude, lng: p.coords.longitude });
    },
    () => showToast('Could not get your location. Please allow location access.', 3500),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
  );
}
function fillRender(keep, focusSel) {
  const f = _fill;
  if (!f || f.kind === 'wait') return;
  const me = f.kind === 'me';
  const items = f.all.slice(0, f.shown);
  const card = (x) => {
    const s = byId(x.id);
    if (!s) return '';
    const did = f.did[x.id] || {};
    const btns = x.needs
      .map((k) =>
        did[k]
          ? `<span class="fill-done" role="status">${ic('success-full')} ${did[k] === 'sent' ? 'Sent, thank you' : 'Done, thank you'}</span>`
          : `<button type="button" class="fill-btn" id="fb_${esc(x.id)}_${k}" onclick="fillGo('${x.id}','${k}')">${ic(FILL_BTN[k][0])} ${FILL_BTN[k][1]}</button>`,
      )
      .join('');
    return (
      `<li class="fill-card"><div class="fill-top"><button type="button" class="fill-name" onclick="fillOpenSpot('${x.id}')">${esc(spotTitle(s))}</button>` +
      `<span class="fill-dist">${fmtDist(x.d)}${me ? ' away' : ''}</span></div><div class="fill-btns">${btns}</div></li>`
    );
  };
  const more = f.all.length > f.shown ? '<button type="button" class="btn-line fill-more" onclick="fillMore()">Show more spots</button>' : '';
  const html =
    `<p class="fill-sub">${me ? 'Spots near you that are missing something.' : 'Spots on this part of the map that are missing something.'} Been to one?</p>` +
    (!me && navigator.geolocation
      ? `<button type="button" class="add-link cw-me fill-me" onclick="fillUseMe()">${ic('locate')} Use my location</button>`
      : '') +
    (items.length
      ? `<ul class="fill-list">${items.map(card).join('')}</ul>` + more
      : '<p class="fill-none">Nothing is missing at the spots near here. Thank you!</p>') +
    fillBadgeHTML();
  fillPanel(html, keep, focusSel);
}
function fillMore() {
  if (!_fill) return;
  const first = _fill.shown;
  _fill.shown += FILL_PAGE;
  const next = _fill.all[first];
  fillRender(true, next ? '.fill-card:nth-child(' + (first + 1) + ') .fill-name' : null);
}
// The page, in the side panel. keep: a redraw, so the scroll stays where it is.
function fillPanel(html, keep, focusSel) {
  const body = document.getElementById('sidebarBody');
  const again = keep && body.querySelector(':scope > .fill-panel');
  const top = again ? document.getElementById('sidebar').scrollTop : 0;
  const bodyTop = again ? body.scrollTop : 0;
  hubPanel('fill', 'Help fill the map', html);
  const pan = body.querySelector(':scope > .panel');
  if (pan) pan.classList.add('fill-panel');
  if (again) {
    document.getElementById('sidebar').scrollTop = top;
    body.scrollTop = bodyTop;
  }
  const f = focusSel && body.querySelector(focusSel);
  if (f) f.focus({ preventScroll: false });
}
function fillRestore() {
  if (_fill && _fill.kind !== 'wait') return fillRender(true);
  showFillMap();
}
function fillOpenSpot(id) {
  if (byId(id)) showDetail(id);
}
// A button: today's own screen. Signed out: the join card, then back here.
function fillGo(id, kind) {
  const s = byId(id);
  if (!s) return;
  if (!cur) {
    joinPrompt({ rate: 'rate', food: 'rate', photo: 'photo', menu: 'photo', hours: 'hours' }[kind], id, 'fill');
    window._joinNext.fill = kind;
    return;
  }
  if (kind === 'rate' || kind === 'food') openRate(id, null, () => fillDid(id, kind, 'done'));
  else if (kind === 'photo') uploadPhoto(id);
  else if (kind === 'menu') uploadMenuPhoto(id);
  else suggestHours(id);
}
// Something was added from one of today's screens. True when this page is on
// screen and has taken it (so the screen needn't open the spot).
function fillDid(id, kind, how) {
  const f = _fill;
  if (!f || !f.all) return false;
  const it = f.all.find((x) => x.id === id);
  if (!it) return false;
  const k = it.needs.includes(kind) ? kind : kind === 'rate' && it.needs.includes('food') ? 'food' : null;
  if (!k) return false;
  (f.did[id] = f.did[id] || {})[k] = how;
  const shown = !!document.querySelector('#sidebarBody > .fill-panel');
  if (shown) fillRender(true);
  return shown;
}
// After signing in from this page: back to it, and on with what was tapped.
function fillResume(id, kind) {
  showFillMap(() => {
    const it = _fill && _fill.all.find((x) => x.id === id);
    if (it && it.needs.includes(kind)) fillGo(id, kind);
  });
}
// Signed in: the photo or rating badge you're closest to, from the badge list.
function fillBadgeHTML() {
  if (!cur) return '';
  const c = badgeCounts(cur.id);
  const have = new Set(cur.badges || []);
  let best = null;
  FILL_BADGES.forEach(([id, one, many]) => {
    const b = BADGES.find((x) => x.id === id);
    const n = c[id];
    if (!b || !b.goal || n == null || have.has(id) || n >= b.goal) return;
    const share = n / b.goal;
    if (!best || share > best.share || (share === best.share && b.goal - n < best.b.goal - best.n)) best = { b, n, share, unit: b.goal === 1 ? one : many };
  });
  if (!best) return '';
  return (
    `<div class="fill-badge">${ic('awards')}<span>Photos and ratings count towards your badges. ` +
    `<b>${esc(best.b.name)}: ${best.n} of ${best.b.goal} ${best.unit}.</b></span></div>`
  );
}

/* ── BADGES / QUESTS: progress display (used within the add/edit spot form) ── */
function badgeProgressList(uid) {
  const c = badgeCounts(uid);
  // Include saved badges, so this agrees with the profile's "n / total" count.
  const holder = badgeHolder(uid);
  const earned = validBadgeIds([
    ...badgesFor(uid),
    ...((holder && holder.badges) || []),
  ]);
  c.legend = earned.filter((b) => b !== 'legend').length;
  return BADGES.map((b) => {
    const isEarned = earned.includes(b.id);
    if (!b.goal || c[b.id] == null)
      return {
        badge: b,
        isEarned,
        progress: isEarned ? 1 : 0,
        current: isEarned ? 1 : 0,
        total: 1,
        isCount: false,
      };
    const n = Math.min(c[b.id], b.goal);
    return {
      badge: b,
      isEarned,
      progress: n / b.goal,
      current: n,
      total: b.goal,
      isCount: true,
    };
  });
}

function incompleteQuestsHTML(uid) {
  const all = badgeProgressList(uid);
  const unearned = all.filter((x) => !x.isEarned);
  if (!unearned.length)
    return '<div style="color:var(--green);font-size:13px;padding:8px 0">' + ic('legend-full') + ' All badges earned!</div>';
  unearned.sort((a, b) => b.progress - a.progress);
  const top5 = unearned.slice(0, 5);
  const rest = unearned.slice(5);
  const inProg = rest.filter((x) => x.progress > 0);
  const notStarted = rest.filter((x) => x.progress === 0);
  const item = (x, bar) => {
    const pct = Math.round(x.progress * 100);
    const barHtml =
      bar && x.isCount && x.total > 1
        ? `<div class="qprog"><div class="qprog-fill" style="width:${pct}%"></div></div><div class="qi-num">${x.current} / ${x.total}</div>`
        : '';
    return `<div class="qitem"><button type="button" class="qi-icon qi-cap" data-bid="${x.badge.id}" data-uid="${esc(uid)}" onclick="openBadgeCard('${x.badge.id}','${esc(uid)}')" aria-label="About ${esc(x.badge.name)}">${badgeCapFor(x, 'cap-row')}</button><div class="qi-body"><div class="qi-name">${x.badge.name}</div><div class="qi-desc">${x.badge.desc}</div>${barHtml}</div></div>`;
  };
  let html = '';
  if (top5.length) {
    html +=
      '<div class="qsec">' + ic('popular-full') + ' Closest to earning</div>' +
      top5.map((x) => item(x, true)).join('');
  }
  if (inProg.length) {
    html +=
      '<div class="qsec">' + ic('hours-full') + ' In progress</div>' +
      inProg.map((x) => item(x, true)).join('');
  }
  if (notStarted.length) {
    html +=
      '<div class="qsec">' + ic('cap-full') + ' Not started</div>' +
      notStarted.map((x) => item(x, false)).join('');
  }
  return html;
}

function setFlair(badgeId) {
  if (!cur) return;
  if (badgeId === localStorage.getItem('bhFlair_' + cur.id)) {
    localStorage.removeItem('bhFlair_' + cur.id);
  } else {
    localStorage.setItem('bhFlair_' + cur.id, badgeId);
  }
  setUserLabel();
  showProfile(cur.id);
}

/* ============================================================
   PROFILES — user profile view
   ============================================================ */
function showSaved() {
  if (!cur) {
    joinPrompt('save');
    window._joinNext.kind = 'saved'; // back to the Saved tab after
    return;
  }
  navPush('saved');
  openSidebar();
  {
    var _tb = document.querySelector('.toolbar');
    if (_tb) _tb.style.display = 'none';
  }
  var bk = cur.bookmarks || [];
  var allSaved = spots.filter(function (s) {
    return bk.indexOf(s.id) >= 0;
  });
  var bkSpots = allSaved.filter(whereMatches);
  var html =
    '<div class="panel"><span class="back" onclick="bhBack()">' + ic('back') + ' All spots</span><div class="sec">' + ic('save-full') + ' Saved spots (' +
    bkSpots.length +
    ')</div>' +
    (allSaved.length ? whereChipHTML('saved') : '');
  if (!bkSpots.length && allSaved.length) {
    html += emptyStateHTML({
      icon: ic('pin'),
      title: 'No saved spots in ' + esc(whereName()),
      text: 'You have ' + allSaved.length + ' saved somewhere else.',
      cta: 'Show everywhere',
      onclick: "window._wpView='saved';wpApply(null)",
    });
  } else if (!bkSpots.length) {
    html += emptyStateHTML({
      icon: ic('glass'),
      title: 'No saved spots yet',
      text: 'Tap ' + ic('save-full') + ' Save on any spot to keep it here for your next round.',
      cta: 'Explore the map',
      onclick: 'bhBack()',
    });
  } else {
    html += bkSpots
      .map(function (s) {
        var th =
          s.photos && s.photos.length
            ? '<img class="list-thumb" ' +
              photoSrc(s.photos[0].url, 62, 62) +
              ' alt="">'
            : '<div class="list-thumb-ph">\u{1F37A}</div>';
        var av = spotAvg(s);
        var avHtml = av
          ? '<span style="background:var(--gold);color:#000;font-size:11px;font-weight:800;padding:1px 6px;border-radius:20px">' +
            av.toFixed(1) +
            ' \u{1F37A}</span>'
          : '';
        var rv = ratingCount(s) ? ' (' + ratingCount(s) + ')' : '';
        return (
          '<div class="list-item" onclick="showDetail(\'' +
          s.id +
          '\')">' +
          th +
          '<div class="list-text"><h3>' +
          spotTitleHTML(s) +
          (s.verified
            ? ' <span class="chip verified" style="font-size:10px">' + ic('confirm') + '</span>'
            : '') +
          '</h3><div class="meta"><span>' +
          avHtml +
          rv +
          '</span><span>' +
          esc(spotWhere(s)) +
          '</span></div></div></div>'
        );
      })
      .join('');
  }
  html += '</div>';
  document.getElementById('sidebarBody').innerHTML = html;
  staggerRows(document.getElementById('sidebarBody'));
  document.getElementById('sidebar').scrollTop = 0;
}
async function ensureFollowing() {
  if (!cur) {
    window._following = new Set();
    return window._following;
  }
  if (window._following) return window._following;
  // Read once; if it can't be read, it's read again next time.
  if (!ensureFollowing.p)
    ensureFollowing.p = (async () => {
      const next = new Set();
      try {
        const { data, error } = await db
          .from('follows')
          .select('following_id')
          .eq('follower_id', cur.id);
        if (error) return next;
        (data || []).forEach((r) => next.add(r.following_id));
        window._following = next;
      } catch (e) {}
      return next;
    })().finally(() => (ensureFollowing.p = null));
  return ensureFollowing.p;
}
async function toggleFollow(uid, ctx) {
  if (offlineBlock()) return;
  if (!cur) {
    authModal(false);
    return;
  }
  if (uid === cur.id) return;
  await ensureFollowing();
  if (window._following.has(uid)) {
    await db
      .from('follows')
      .delete()
      .eq('follower_id', cur.id)
      .eq('following_id', uid);
    window._following.delete(uid);
  } else {
    const { error } = await db
      .from('follows')
      .insert({ follower_id: cur.id, following_id: uid });
    if (error) {
      showToast('Could not follow.');
      return;
    }
    window._following.add(uid);
  }
  if (ctx === 'feed') {
    showWhatsNew();
  } else {
    showProfile(uid);
  }
}
// King / Queen only: which crown sits beside their name everywhere their title shows.
function crownPickerHTML(u) {
  const pick = u.crown_style === 'glass' ? 'glass' : 'cap';
  const opt = (v, icon, label) =>
    '<button type="button" class="crown-opt' +
    (pick === v ? ' on' : '') +
    '" aria-pressed="' +
    (pick === v) +
    '" onclick="setCrown(\'' +
    v +
    '\')">' +
    ic(icon) +
    '<span>' +
    label +
    '</span></button>';
  return (
    '<div class="crown-picker"><div class="sec" style="margin-top:0">Your crown</div>' +
    '<p class="crown-help">Only you can see this. Your pick shows beside your name everywhere your title does.</p>' +
    '<div class="crown-opts">' +
    opt('cap', 'crown', 'Cap crown') +
    opt('glass', 'crown-glass', 'Crowned glass') +
    '</div></div>'
  );
}
async function setCrown(v) {
  if (!cur || !hasCrownTitle(cur) || (v !== 'cap' && v !== 'glass')) return;
  if ((cur.crown_style || 'cap') === v) return;
  const { data, error } = await db
    .from('profiles')
    .update({ crown_style: v })
    .eq('id', cur.id)
    .select('crown_style')
    .maybeSingle();
  if (error || !data) return showToast("Couldn't save your crown. Please try again.", 3500);
  // The database has the final say (it keeps non-crown titles on the cap).
  cur.crown_style = data.crown_style;
  if (profilesCache[cur.id]) profilesCache[cur.id].crown_style = data.crown_style;
  showProfile(cur.id);
  showToast(ic('success-full') + ' Crown saved.');
}
function editBio() {
  if (!cur) return;
  modal(
    '<h2 style="margin:0 0 8px">Edit bio</h2><textarea id="bioInput" maxlength="160" style="width:100%;box-sizing:border-box;min-height:80px;padding:10px;border:1px solid var(--line);border-radius:8px;font-family:inherit;font-size:14px;background:var(--card);color:var(--ink);resize:vertical" placeholder="A short line about you (max 160 characters)">' +
      esc(cur.bio || '') +
      '</textarea><button class="btn-gold" style="width:100%;margin-top:10px" onclick="saveBio()">Save</button>',
  );
}
async function saveBio() {
  const v = ((document.getElementById('bioInput') || {}).value || '')
    .trim()
    .slice(0, 160);
  const { error } = await db
    .from('profiles')
    .update({ bio: v })
    .eq('id', cur.id);
  if (error) return showToast('Could not save bio.');
  cur.bio = v;
  if (profilesCache[cur.id]) profilesCache[cur.id].bio = v;
  closeModal();
  checkBadges();
  showProfile(cur.id);
  showToast(ic('success-full') + ' Bio updated.');
}
function _topCandidates() {
  const ids = new Set();
  spots.forEach((s) => {
    if (s.reviews.some((r) => r.userId === cur.id)) ids.add(s.id);
  });
  (cur.bookmarks || []).forEach((id) => ids.add(id));
  (window._topEdit || []).forEach((id) => ids.add(id));
  return [...ids].map((id) => byId(id)).filter(Boolean);
}
function editTopSpots() {
  if (!cur) return;
  window._topEdit = [...(cur.top_spots || [])]
    .filter((id) => byId(id))
    .slice(0, 5);
  modal(
    '<h2 style="margin:0 0 6px">My top spots</h2><p style="font-size:12px;color:var(--muted);margin:0 0 10px">Pick up to 5 to recommend. Tap to add in order; tap a chosen spot to remove.</p><div id="topEditBody"></div><button class="btn-gold" style="width:100%;margin-top:12px" onclick="saveTopSpots()">Save</button>',
  );
  renderTopEditor();
}
function renderTopEditor() {
  const body = document.getElementById('topEditBody');
  if (!body) return;
  const sel = window._topEdit || [];
  const selHtml = sel.length
    ? sel
        .map((id, i) => {
          const s = byId(id);
          return s
            ? '<div class="list-item" onclick="topRemove(\'' +
                id +
                '\')" style="cursor:pointer"><div style="width:22px;height:22px;border-radius:50%;background:var(--gold);color:#000;font-weight:800;display:flex;align-items:center;justify-content:center;font-size:12px;flex-shrink:0">' +
                (i + 1) +
                '</div><div class="list-text"><h3>' +
                spotTitleHTML(s) +
                '</h3><div class="meta"><span>' +
                esc(spotWhere(s)) +
                '</span><span style="color:var(--red)">Remove ' + ic('close') + '</span></div></div></div>'
            : '';
        })
        .join('')
    : '<div class="txt-muted" style="padding:4px 0 8px">Nothing chosen yet.</div>';
  const cand = _topCandidates().filter((s) => !sel.includes(s.id));
  const candHtml = cand.length
    ? cand
        .map(
          (s) =>
            '<div class="list-item" onclick="topAdd(\'' +
            s.id +
            '\')" style="cursor:pointer"><div class="list-thumb-ph">' + ic('glass-full') + '</div><div class="list-text"><h3>' +
            spotTitleHTML(s) +
            '</h3><div class="meta"><span>' +
            esc(spotWhere(s)) +
            '</span><span style="color:var(--gold-dark)">Add +</span></div></div></div>',
        )
        .join('')
    : '<div class="txt-muted" style="padding:4px 0">No spots you\'ve reviewed or saved yet.</div>';
  body.innerHTML =
    '<div style="font-size:12px;font-weight:700;color:var(--muted);margin:0 0 4px">Chosen (' +
    sel.length +
    '/5)</div>' +
    selHtml +
    '<div style="font-size:12px;font-weight:700;color:var(--muted);margin:12px 0 4px">Your spots</div><div class="scroll-fade" style="max-height:220px;overflow-y:auto">' +
    candHtml +
    '</div>';
}
function topAdd(id) {
  const s = window._topEdit || [];
  if (s.length >= 5) {
    showToast('Max 5 spots.');
    return;
  }
  if (!s.includes(id)) s.push(id);
  window._topEdit = s;
  renderTopEditor();
}
function topRemove(id) {
  window._topEdit = (window._topEdit || []).filter((x) => x !== id);
  renderTopEditor();
}
async function saveTopSpots() {
  const arr = (window._topEdit || []).slice(0, 5);
  const { error } = await db
    .from('profiles')
    .update({ top_spots: arr })
    .eq('id', cur.id);
  if (error) return showToast('Could not save.');
  cur.top_spots = arr;
  if (profilesCache[cur.id]) profilesCache[cur.id].top_spots = arr;
  closeModal();
  showProfile(cur.id);
  showToast(ic('success-full') + ' Top spots updated.');
}
// Profiles: the latest one opened. A late answer for an earlier one is dropped.
let _profSeq = 0;
// A profile while it loads: the name and picture if they're known, loading
// shapes for the rest.
function profileShellHTML(u, seq) {
  const sk = (w, h, more) => `<div class="sk" style="width:${w};height:${h}px;${more || ''}"></div>`;
  return `<div class="panel" data-prof-seq="${seq}" aria-busy="true" aria-label="Loading the profile">
    <span class="back" onclick="bhBack()">${ic('back')} All spots</span>
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">
      ${u ? avatarHTML(u, 'av-prof') : sk('64px', 64, 'border-radius:50%;flex-shrink:0')}
      <div style="min-width:0;flex:1">
        ${u ? `<h2 style="margin:0 0 6px">${u.title ? '<span style="color:var(--gold-dark)">' + titleIconFor(u) + '</span> ' : ''}${esc(u.name)}</h2>` : sk('60%', 20, 'margin-bottom:8px')}
        ${sk('45%', 12, 'margin-bottom:6px')}${sk('58%', 12)}
      </div>
    </div>
    ${sk('100%', 90, 'border-radius:var(--r-md);margin:12px 0')}
    ${sk('38%', 14, 'margin:18px 0 10px')}
    <div class="prof-sk-grid">${sk('100%', 70, 'border-radius:var(--r-md)').repeat(8)}</div>
  </div>`;
}
function profileFailHTML(uid) {
  return `<div class="panel"><span class="back" onclick="bhBack()">${ic('back')} All spots</span><div class="load-fail" role="alert">${ic('warning')}<p>Couldn't load this profile.</p><button type="button" class="btn-gold btn-sm" onclick="showProfile('${jsStr(uid)}')">Try again</button></div></div>`;
}
async function showProfile(uid) {
  navPush('profile:' + uid);
  if (!cur) {
    openSidebar();
    {
      var _tbg = document.querySelector('.toolbar');
      if (_tbg) _tbg.style.display = 'none';
    }
    document.getElementById('sidebarBody').innerHTML =
      '<div class="panel"><span class="back" onclick="bhBack()">' + ic('back') + ' All spots</span><div style="text-align:center;padding:44px 20px"><div class="es-ico" style="margin-bottom:10px">' + ic('private') + '</div><h2 style="margin:0 0 8px">Members only</h2><p style="color:var(--muted);font-size:14px;margin:0 0 18px">Sign in to view member profiles, contributions and badges.</p><button class="btn-gold" onclick="authModal(false)">Sign in</button></div></div>';
    document.getElementById('sidebar').scrollTop = 0;
    return;
  }
  // It opens at once with what's already known (name and picture) and a
  // loading shape for the rest; everything else is asked for at the same time.
  const seq = ++_profSeq;
  const known = userById(uid);
  openSidebar();
  {
    var _tb = document.querySelector('.toolbar');
    if (_tb) _tb.style.display = 'none';
  }
  if (known && isBlocked(uid)) {
    document.getElementById('sidebarBody').innerHTML = blockedProfileHTML(known);
    document.getElementById('sidebar').scrollTop = 0;
    return;
  }
  document.getElementById('sidebarBody').innerHTML = profileShellHTML(known, seq);
  document.getElementById('sidebar').scrollTop = 0;
  const isOwn = cur && cur.id === uid;
  const count = (col) =>
    db
      .from('follows')
      .select('*', { count: 'exact', head: true })
      .eq(col, uid)
      .then(
        (r) => r,
        (e) => ({ error: e }),
      );
  const [pr, , , fa, fb, profileLists, profileInvites, profileCrawls] = await Promise.all([
    db
      .from('profiles')
      .select('*')
      .eq('id', uid)
      .single()
      .then(
        (r) => r,
        (e) => ({ error: e }),
      ),
    ensureFollowing(),
    loadBadgeData(uid),
    count('following_id'),
    count('follower_id'),
    fetchListsFor(uid, isOwn),
    isOwn ? referralCount(uid) : 0,
    fetchCrawlsFor(uid, isOwn).catch(() => []),
  ]);
  // Another profile opened, or Back, meanwhile: this answer is too late, and
  // what's on screen stays.
  if (seq !== _profSeq || !document.querySelector('#sidebarBody [data-prof-seq="' + seq + '"]')) return;
  let u = pr.data || null;
  if (u) profilesCache[uid] = u;
  else u = known;
  // Couldn't be read (or isn't there): say so, with Try again.
  if (!u || dbDown(pr.error) || dbDown(fa.error) || dbDown(fb.error) || fetchListsFor.down) {
    document.getElementById('sidebarBody').innerHTML = profileFailHTML(uid);
    return;
  }
  if (isBlocked(uid)) {
    document.getElementById('sidebarBody').innerHTML = blockedProfileHTML(u);
    return;
  }
  const _followers = fa.count || 0,
    _flwing = fb.count || 0;
  const _isF = !!(window._following && window._following.has(uid));
  const added = spots.filter((s) => s.createdBy === uid);
  // Collect this user's reviews with their spot context
  const userReviews = [];
  spots.forEach((s) =>
    s.reviews.forEach((r) => {
      if (r.userId === uid)
        userReviews.push({ ...r, spotId: s.id, spotName: spotTitle(s) });
    }),
  );
  userReviews.sort((a, b) => (b.when || '').localeCompare(a.when || ''));
  const verified = spots.filter((s) => s.verifiedBy === uid).length;
  const isNewcomer = u.role === 'newcomer';
  const hasTitle = !!u.title;
  // Their photo, else their picture from the set (the same one shown everywhere).
  const profileThumb = avatarHTML(u, 'av-prof' + (hasTitle ? ' gold-anim' : ''));
  document.getElementById('sidebarBody').innerHTML = `<div class="panel">
    <span class="back" onclick="bhBack()">${ic('back')} All spots</span>
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
      <div style="display:flex;flex-direction:column;align-items:center;gap:4px">
        ${profileThumb}
        ${isOwn ? '<button class="vote" style="font-size:11px;margin-top:2px" onclick="changeAvatar()">' + ic('photos') + ' Change</button>' : ''}
      </div>
      <div style="min-width:0">
        <h2 style="margin:0 0 2px">${u.title ? '<span style="color:var(--gold-dark)">' + titleIconFor(u) + '</span> ' : ''}${esc(u.name)} ${rolePill(u.role)}</h2>
        ${u.title ? '<div style="font-size:12px;color:var(--gold-dark);font-weight:700;margin-bottom:2px">' + esc(titleText(u.title)) + '</div>' : ''}<div style="font-size:12px;color:var(--muted)">Member since ${u.since || '–'}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:2px"><b style="color:var(--ink)">${_followers}</b> followers · <b style="color:var(--ink)">${_flwing}</b> following</div>
        ${isOwn ? '<button class="vote" style="font-size:11px;margin-top:4px" onclick="editUsername()">' + ic('edit') + ' Edit name</button>' : '<div class="prof-acts"><button class="' + (_isF ? 'btn-line' : 'btn-gold') + ' btn-sm" onclick="toggleFollow(\'' + uid + '\')">' + (_isF ? ic('confirm') + ' Following' : ic('invite') + ' Follow') + '</button><button class="btn-line btn-sm prof-more" aria-label="More options" onclick="profileMoreMenu(\'' + uid + '\')">' + ic('more') + '</button></div>'}
      </div>
    </div>
    ${isOwn ? '<div class="prof-quick"><button type="button" class="btn-line btn-sm" onclick="showQuests()">' + ic('cap') + ' Badges &amp; quests</button><button type="button" class="btn-line btn-sm" onclick="showWrapped()">' + ic('wrapped') + ' Bia Hơi Wrapped</button></div>' : ''}
    ${u.bio || isOwn ? `<div style="margin:0 0 8px;font-size:13px;line-height:1.5">${u.bio ? esc(u.bio) : '<span style="color:var(--muted)">No bio yet.</span>'}${isOwn ? ' <button class="vote" style="font-size:11px" onclick="editBio()" aria-label="Edit bio">' + ic('edit') + '</button>' : ''}</div>` : ''}
    ${isOwn && hasCrownTitle(u) ? crownPickerHTML(u) : ''}
    <div class="factbox">
      <div class="factrow"><b>Spots added</b><span>${added.length}</span></div>
      <div class="factrow"><b>Reviews written</b><span>${userReviews.length}</span></div>
      <div class="factrow"><b>Spots verified</b><span>${verified}</span></div>
      ${isOwn ? `<div class="factrow"><b>Friends invited</b><span>${profileInvites}</span></div>` : ''}
    </div>
    ${isOwn ? passportHTML(uid) : ''}
    ${(() => {
      const ts = (u.top_spots || [])
        .map((id) => byId(id))
        .filter(Boolean)
        .slice(0, 5);
      if (!ts.length && !isOwn) return '';
      const head =
        '<div class="sec" style="display:flex;justify-content:space-between;align-items:center"><span>' + ic('topspots') + ' Top spots</span>' +
        (isOwn
          ? '<button class="btn-line btn-sm" style="font-size:12px" onclick="editTopSpots()">' + ic('edit') + ' Edit</button>'
          : '') +
        '</div>';
      if (!ts.length)
        return (
          head +
          '<div class="txt-muted" style="padding:6px 0">Pick up to 5 spots you recommend.</div>'
        );
      return (
        head +
        ts
          .map((s, i) => {
            const av = spotAvg(s);
            const avHtml = av
              ? '<span class="rate-pill">' + scoreGlass(av) + '</span>'
              : '';
            const th =
              s.photos && s.photos.length
                ? '<img class="list-thumb" ' +
                  photoSrc(s.photos[0].url, 62, 62) +
                  ' alt="">'
                : '<div class="list-thumb-ph">' + ic('glass') + '</div>';
            return (
              '<div class="list-item" onclick="showDetail(\'' +
              s.id +
              '\')"><div style="width:22px;height:22px;border-radius:50%;background:var(--gold);color:#000;font-weight:800;display:flex;align-items:center;justify-content:center;font-size:12px;flex-shrink:0;margin-right:2px">' +
              (i + 1) +
              '</div>' +
              th +
              '<div class="list-text"><h3>' +
              spotTitleHTML(s) +
              '</h3><div class="meta"><span>' +
              avHtml +
              (ratingCount(s) ? ' (' + ratingCount(s) + ')' : '') +
              '</span><span>' +
              esc(spotWhere(s)) +
              '</span></div></div></div>'
            );
          })
          .join('')
      );
    })()}
    ${(() => {
      if (!profileLists.length && !isOwn) return '';
      const listHead =
        '<div class="sec" style="display:flex;justify-content:space-between;align-items:center"><span>' + ic('lists') + ' Lists</span>' +
        (isOwn
          ? '<button class="btn-line btn-sm" style="font-size:12px" onclick="createList()">+ New</button>'
          : '') +
        '</div>';
      if (!profileLists.length)
        return (
          listHead +
          '<div class="txt-muted" style="padding:6px 0">No public lists yet.</div>'
        );
      return listHead + profileLists.map(listCardHTML).join('');
    })()}
    ${(() => {
      // Bia crawls: the ones others can see (all of mine on my own profile).
      if (!profileCrawls || !profileCrawls.length) return '';
      return (
        '<div class="sec"><span>' + ic('directions') + ' Crawls</span></div>' +
        profileCrawls
          .map((c) => crawlCardHTML(c, isOwn).replace('</b>', '</b>' + (isOwn && !c.is_public ? '<span class="cw-card-priv">' + ic('private') + ' Only you</span>' : '')))
          .join('')
      );
    })()}
    ${(() => {
      const earned = badgesFor(uid);
      const ub = u.badges || [];
      const allEarned = validBadgeIds([...earned, ...ub]);
      const earnedCount = allEarned.length;
      // Progress fill only where the counts can be read (badgeProgressList).
      const prog = {};
      badgeProgressList(uid).forEach((x) => (prog[x.badge.id] = x));
      // Tap for the badge card; hover or keyboard focus shows a tooltip on desktop.
      const item = (id, name, desc, capH, ok) =>
        `<button type="button" class="badge-item" data-bid="${id}" data-uid="${esc(uid)}" onclick="openBadgeCard('${id}','${esc(uid)}')" aria-label="${esc(name + (ok ? ', earned' : ', not earned yet'))}. About this badge">${capH}<span class="badge-name${ok ? '' : ' locked'}">${esc(name)}</span></button>`;
      // Hall of Fame: a special unlock, shown only to whoever has it.
      const fame =
        u.title || hallOfFameEarned(allEarned)
          ? item('hall_of_fame', 'Hall of Fame', HALL_OF_FAME_BADGE.desc, capHTML('hall_of_fame', 'earned'), true)
          : '';
      return `<div class="sec">Badges (${earnedCount}/${BADGES.length})</div><div class="badge-grid">${fame}${BADGES.map(
        (b) => {
          const ok = allEarned.includes(b.id);
          const x = prog[b.id];
          const capH = ok
            ? capHTML(b.id, 'earned')
            : x
              ? badgeCapFor(Object.assign({}, x, { isEarned: false }))
              : capHTML(b.id, 'locked');
          return item(b.id, b.name, b.desc, capH, ok);
        },
      ).join('')}</div>`;
    })()}
    ${(() => {
      const uCount = badgeProgressList(uid).filter((x) => !x.isEarned).length;
      return (
        '<details style="margin:10px 0"><summary style="cursor:pointer;font-size:13px;font-weight:700;color:var(--gold-dark);padding:8px 12px;background:var(--paper);border:1px solid var(--line);border-radius:8px;list-style:none;display:flex;justify-content:space-between;align-items:center"><span>' + ic('cap') + ' Badge Progress</span><span style="font-size:11px;color:var(--muted)">' +
        uCount +
        ' remaining</span></summary><div style="background:var(--paper);border:1px solid var(--line);border-top:none;border-radius:0 0 8px 8px;padding:10px 12px">' +
        incompleteQuestsHTML(uid) +
        '</div></details>'
      );
    })()}
    ${(() => {
      if (!isOwn) return '';
      const earned = [...new Set([...badgesFor(uid), ...(u.badges || [])])];
      if (!earned.length) return '';
      const curFlair = localStorage.getItem('bhFlair_' + uid) || '';
      const badges = BADGES.filter((b) => earned.includes(b.id));
      const items = badges
        .map(
          (b) =>
            `<button type="button" class="flair-pick${curFlair === b.id ? ' on' : ''}" title="${b.name}" aria-label="${b.name}" aria-pressed="${curFlair === b.id}" onclick="setFlair('${b.id}')">${capHTML(b.id, 'earned', 1, 'cap-md')}</button>`,
        )
        .join('');
      return (
        '<div class="sec">Display flair <span style="font-size:11px;color:var(--muted);font-weight:400;text-transform:none">(tap a badge to show it next to your name)</span></div><div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:4px">' +
        items +
        '</div>' +
        (curFlair
          ? '<div style="font-size:11px;color:var(--muted)">Tap again to remove.</div>'
          : '')
      );
    })()}
    ${(() => {
      const questLabel =
        u.role === 'newcomer'
          ? ic('areas') + ' Quest Progress'
          : ic('areas') + ' Quest Progress';
      return (
        '<details style="margin:10px 0"><summary style="cursor:pointer;font-size:13px;font-weight:700;color:var(--gold-dark);padding:8px 12px;background:var(--paper);border:1px solid var(--line);border-radius:8px;list-style:none;display:flex;justify-content:space-between;align-items:center">' +
        questLabel +
        '<span style="font-size:11px;color:var(--muted)">' +
        (u.role === 'newcomer' ? 'tap to view' : 'completed ' + ic('confirm')) +
        '</span></summary>' +
        questProgressHTML(uid, u.role) +
        '</details>'
      );
    })()}
    <details><summary class="sec" style="cursor:pointer;list-style:none">Spots added (${added.length}) ${ic('down')}</summary>
    ${
      added.length
        ? added
            .map((s) => {
              const thumb =
                s.photos && s.photos.length
                  ? `<img class="list-thumb" ${photoSrc(s.photos[0].url, 62, 62)} alt="">`
                  : `<div class="list-thumb-ph">${ic('glass')}</div>`;
              return `<div class="list-item" onclick="showDetail('${s.id}')">${thumb}
        <div class="list-text"><h3>${spotTitleHTML(s)}${s.verified ? ' <span class="chip verified" style="font-size:10px" aria-label="Verified">' + ic('verified-cut') + '</span>' : ''}</h3>
        <div class="meta"><span>${(() => {
          const a = spotAvg(s);
          return a
            ? `<span class="rate-pill">${scoreGlass(a)}</span>`
            : '';
        })()}&nbsp;${ratingCount(s) ? '(' + ratingCount(s) + ')' : ''}</span><span>${esc(spotWhere(s))}</span></div></div></div>`;
            })
            .join('')
        : isOwn
          ? emptyStateHTML({
              icon: ic('pin'),
              title: "You haven't added a spot yet",
              text: "Know a bia hơi that's missing? Put it on the map and help the community grow.",
              cta: 'Add a spot',
              onclick: 'startAdd()',
            })
          : '<div class="txt-muted" style="padding:6px 0">None yet.</div>'
    }
    </details>
    <details><summary class="sec" style="cursor:pointer;list-style:none">Reviews written (${userReviews.length}) ${ic('down')}</summary>
    ${
      userReviews.length
        ? userReviews
            .map(
              (r) => `
      <div class="review" style="cursor:pointer" onclick="showDetail('${r.spotId}')">
        <div class="who"><a style="color:var(--gold-dark);font-weight:700">${esc(r.spotName)}</a>
          <span style="font-size:11px;color:var(--muted)">${whenHTML(r.when)}</span></div>
        <div style="margin:3px 0">${(() => {
          const a = revAvg(r);
          return a
            ? `<span class="rate-pill">${scoreGlass(a)}</span>`
            : '';
        })()}</div>
        ${r.txt ? `<div class="txt">${esc(r.txt.length > 120 ? r.txt.slice(0, 120) + '…' : r.txt)}</div>` : ''}
      </div>`,
            )
            .join('')
        : '<div class="txt-muted" style="padding:6px 0">No reviews yet.</div>'
    }
    </details>
    ${(() => {
      if (!isOwn || (cur.bookmarks || []).length === 0) return '';
      const bkSpots = spots.filter((s) => (cur.bookmarks || []).includes(s.id));
      if (!bkSpots.length) return '';
      return (
        '<div class="sec">Saved spots (' +
        bkSpots.length +
        ')</div>' +
        bkSpots
          .map((s) => {
            const th =
              s.photos && s.photos.length
                ? '<img class="list-thumb" ' +
                  photoSrc(s.photos[0].url, 62, 62) +
                  ' alt="">'
                : '<div class="list-thumb-ph">\u{1F37A}</div>';
            const av = spotAvg(s);
            const avHtml = av
              ? '<span style="background:var(--gold);color:#000;font-size:11px;font-weight:800;padding:1px 6px;border-radius:20px">' +
                av.toFixed(1) +
                ' \u{1F37A}</span>'
              : '';
            const rv = ratingCount(s) ? ' (' + ratingCount(s) + ')' : '';
            const dt = esc(spotWhere(s));
            return (
              '<div class="list-item" onclick="showDetail(\'' +
              s.id +
              "')\"><div style='position:relative;flex-shrink:0'>" +
              (s.verified
                ? "<span style='position:absolute;top:2px;left:2px;font-size:10px;background:var(--gold);color:var(--nav-bg);border-radius:3px;padding:0 3px;font-weight:700'>" + ic('confirm') + "</span>"
                : '') +
              th +
              '</div><div class="list-text"><h3>' +
              spotTitleHTML(s) +
              '</h3><div class="meta"><span>' +
              avHtml +
              rv +
              '</span><span>' +
              dt +
              '</span></div></div></div>'
            );
          })
          .join('')
      );
    })()}
  </div>`;
  document.getElementById('sidebar').scrollTop = 0;
}

async function editUsername() {
  if (!cur) return;
  const name = (prompt('New display name:', cur.name) || '').trim();
  if (!name || name === cur.name) return;
  if (name.length > 40) return showToast('Name too long (max 40 characters).');
  const _ni = await nameIssue(name, cur.id);
  if (_ni) return showToast(_ni);
  const { error } = await db.from('profiles').update({ name }).eq('id', cur.id);
  if (error) return showToast(nameErrorMessage(error));
  await db.from('reviews').update({ who: name }).eq('user_id', cur.id);
  cur.name = name;
  if (profilesCache[cur.id]) profilesCache[cur.id].name = name;
  spots.forEach((s) =>
    s.reviews.forEach((r) => {
      if (r.userId === cur.id) r.who = name;
    }),
  );
  setUserLabel();
  showProfile(cur.id);
  showToast(ic('success-full') + ' Name updated.');
}
async function changeAvatar() {
  if (!cur) return;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/'))
      return showToast('Please choose an image file.');
    if (file.size > 25 * 1024 * 1024)
      return showToast('That image is very large. Please pick a smaller one.');
    showToast(ic('wait', 'ic-spin') + ' Optimising photo…', 6000);
    let up;
    try {
      up = await compressImage(file, 400, 0.82, 200);
    } catch (err) {
      return showToast('Could not process that image. Please try another.');
    }
    const oldPath =
      cur.avatar_url && cur.avatar_url.includes('/spot-photos/avatars/')
        ? cur.avatar_url.split('/spot-photos/')[1].split('?')[0]
        : null;
    const fpath = 'avatars/' + cur.id + '_' + Date.now() + '.jpg';
    const { error: upErr } = await db.storage
      .from('spot-photos')
      .upload(fpath, up, { contentType: 'image/jpeg', upsert: false, cacheControl: PHOTO_CACHE });
    if (upErr) return showToast('Upload failed: ' + upErr.message);
    const {
      data: { publicUrl },
    } = db.storage.from('spot-photos').getPublicUrl(fpath);
    const { error: dbErr } = await db
      .from('profiles')
      .update({ avatar_url: publicUrl })
      .eq('id', cur.id);
    if (dbErr) return showToast('Save failed: ' + dbErr.message);
    cur.avatar_url = publicUrl;
    profilesCache[cur.id] = cur;
    setUserLabel();
    checkBadges();
    showProfile(cur.id);
    showToast(ic('success-full') + ' Profile photo updated!');
    if (oldPath) {
      try {
        await db.storage.from('spot-photos').remove([oldPath]);
      } catch (e) {}
    }
  };
  input.click();
}

/* ============================================================
   AUTH — sign up, login, logout
   ============================================================ */
// Supabase → Authentication is set to the same minimum.
const PW_MIN = 8;
const PW_RULE = `At least ${PW_MIN} characters.`;
// With hint set, the password rule shows under the field before anyone types.
function pwField(id, placeholder, mb = '10px', autocomplete = 'new-password', hint = false) {
  return `<div style="position:relative;margin-bottom:${hint ? '0' : mb}">
    <input id="${id}" type="password" autocomplete="${autocomplete}" placeholder="${placeholder}"${hint ? ` minlength="${PW_MIN}" aria-describedby="${id}_hint"` : ''} style="width:100%;padding:8px 58px 8px 8px;border:1px solid var(--line-2);border-radius:var(--r-sm)">
    <button type="button" class="pw-toggle" onclick="togglePw('${id}')" id="${id}_eye" aria-label="Show password" aria-pressed="false">Show</button>
  </div>${hint ? `<div class="pw-hint" id="${id}_hint" style="margin-bottom:${mb}">${PW_RULE}</div>` : ''}`;
}
function togglePw(id) {
  const el = document.getElementById(id);
  el.type = el.type === 'password' ? 'text' : 'password';
  const b = document.getElementById(id + '_eye');
  if (b) {
    const shown = el.type === 'text';
    b.textContent = shown ? 'Hide' : 'Show';
    b.setAttribute('aria-label', shown ? 'Hide password' : 'Show password');
    b.setAttribute('aria-pressed', shown ? 'true' : 'false');
  }
}
function showAuthError(msg, action) {
  const el = document.getElementById('authErr');
  if (!el) return;
  el.textContent = msg;
  el.style.color = '';
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'auth-err-action';
    b.textContent = action.label;
    b.onclick = action.run;
    el.append(' ', b);
  }
}
// Turns a Supabase auth error into a message that says what actually went wrong.
function authErrorMessage(error, fallback) {
  const code = error.code || '',
    msg = (error.message || '').toLowerCase();
  if (code === 'captcha_failed' || msg.includes('captcha'))
    return 'The security check failed or expired. Please wait for it to finish, then try again.';
  if (code === 'invalid_credentials' || msg.includes('invalid login credentials'))
    return 'Wrong email or password.';
  if (code === 'email_not_confirmed' || msg.includes('email not confirmed'))
    return 'Please confirm your email first. Check your inbox and spam folder.';
  if (error.status === 429 || code.includes('rate_limit') || msg.includes('rate limit'))
    return 'Too many attempts. Please wait a few minutes and try again.';
  if (
    error.name === 'AuthRetryableFetchError' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    navigator.onLine === false
  )
    return "Couldn't reach the server. Check your connection and try again.";
  if (code === 'user_already_exists' || code === 'email_exists')
    return 'An account with this email already exists. Try signing in instead.';
  // A sign-up the database refused, most likely a name taken in the last moment.
  if (msg.includes('database error saving new user'))
    return "Couldn't create your account with that display name. Please try a different one.";
  if (code === 'email_address_invalid' || msg.includes('validate email'))
    return 'Please enter a valid email address.';
  if (code === 'weak_password' || msg.includes('password should be'))
    return `Password must be at least ${PW_MIN} characters.`;
  return fallback;
}
function isUnconfirmedEmail(error) {
  return (
    error.code === 'email_not_confirmed' ||
    (error.message || '').toLowerCase().includes('email not confirmed')
  );
}
async function resendConfirmation() {
  const email = val('a_email').toLowerCase();
  if (captchaPending()) return showAuthError(CAPTCHA_PENDING_MSG);
  const { error } = await db.auth.resend({
    type: 'signup',
    email,
    options: { captchaToken: getCaptchaToken() },
  });
  resetCaptcha();
  if (error) return showAuthError(authErrorMessage(error, error.message));
  showAuthError('Confirmation email sent to ' + email + '. Check your spam folder too.');
  document.getElementById('authErr').style.color = 'var(--green)';
}
// Arrived from a friend's ?ref= link (kept until sign-up). Their name is never shown.
function hasInviteRef() {
  try {
    return !!localStorage.getItem('bhRefCode');
  } catch (e) {
    return false;
  }
}
function authModal(signup) {
  if (signup) return signupModal();
  const field = 'width:100%;padding:8px;border:1px solid var(--line-2);border-radius:var(--r-sm);margin-bottom:6px';
  modal(`<h2>Welcome back ${ic('glass-full')}</h2>
   <p style="margin-bottom:6px">Sign in to your account.</p>
   <p class="auth-switch">New here? <a onclick="authModal(true)">Create a free account</a></p>
   <form class="auth-form" novalidate onsubmit="doLogin();return false">
     <input id="a_email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="Email" style="${field}">
     ${pwField('a_pw', 'Password', '6px', 'current-password')}
     <div id="cfTurnstile" style="margin:8px 0;display:flex;justify-content:center"></div>
     <button type="submit" class="btn-gold" style="width:100%;margin-bottom:8px">Sign in</button>
     <div id="authErr" class="auth-err" role="alert"></div>
     <p style="text-align:center;margin:6px 0 0;font-size:13px"><a style="color:var(--tone-gold);cursor:pointer" onclick="forgotPasswordModal()">Forgot password?</a></p>
     <p style="text-align:center;margin:9px 0 0;font-size:11px;color:var(--muted)">By continuing you agree to our <a style="color:var(--muted);cursor:pointer;text-decoration:underline" onclick="showTerms()">Terms</a> and <a style="color:var(--muted);cursor:pointer;text-decoration:underline" onclick="showPrivacy()">Privacy Policy</a>.</p>
   </form>`);
  renderCaptcha();
}
// Create a free account: a name, an email and one password (with Show), each
// with its label above the box. The password reset form keeps its second box.
function signupModal() {
  modal(`<h2>Create a free account</h2>
   <p class="auth-lead">Rate spots, add new ones and save your favourites.</p>
   ${hasInviteRef() ? `<p class="auth-friend">${ic('invite-full')} A friend invited you. You're all set.</p>` : ''}
   <form class="auth-form auth-labelled" novalidate onsubmit="doSignup();return false">
     <label for="a_name">Display name</label>
     <input id="a_name" type="text" autocomplete="nickname" placeholder="What people will see">
     <label for="a_email">Email</label>
     <input id="a_email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="you@example.com">
     <label for="a_pw">Password</label>
     ${pwField('a_pw', '', '6px', 'new-password', true)}
     <div id="cfTurnstile" style="margin:8px 0;display:flex;justify-content:center"></div>
     <button type="submit" class="btn-gold auth-go">Create account</button>
     <div id="authErr" class="auth-err" role="alert"></div>
     <p class="auth-switch auth-switch-foot">Have an account? <a onclick="authModal(false)">Sign in</a></p>
     <p class="auth-legal">For people aged 18 and over. By continuing you agree to our <a onclick="showTerms()">Terms</a> and <a onclick="showPrivacy()">Privacy Policy</a>.</p>
   </form>`);
  renderCaptcha();
}

/* ── Joining from a signed-out tap ──
   Add, Save, Check in, Rate, a review or a photo, signed out: one short card,
   worded for what they tapped, with Create a free account and Sign in. Only ever
   on a tap. After signing in (or confirming the email), they're taken back. */
const JOIN_TITLES = {
  add: 'Create a free account to add spots',
  save: 'Create a free account to save spots',
  checkin: 'Create a free account to check in',
  rate: 'Create a free account to rate spots',
  review: 'Create a free account to write a review',
  photo: 'Create a free account to add photos',
  hours: 'Create a free account to add hours',
  report: 'Create a free account to report a spot',
  crawl: 'Create a free account to make crawls',
  crawlnew: 'Create a free account to make crawls',
  crawlsave: 'Create a free account to save crawls',
};
// Where to go back to: { kind, spot }. Kept on this device for half a day, so the
// email confirmation link (often a new tab) can pick it up too.
const JOIN_RESUME_MS = 12 * 3600 * 1000;
function joinResumeSet(r) {
  lsSet('bhResume', r ? JSON.stringify(Object.assign({}, r, { t: Date.now() })) : null);
}
// The header's Join free, the menu and the welcome card: a fresh start.
function openJoin(signup) {
  joinResumeSet(null);
  authModal(!!signup);
}
// back: where to go after signing in, if not the spot ('crawl': the Bia crawl).
// extra: more to remember (the Bia crawl's Save keeps the crawl's stops).
function joinPrompt(kind, spotId, back, extra) {
  window._joinNext = Object.assign({ kind, spot: spotId || null, back: back || null }, extra || {});
  modal(
    '<div class="join-card"><div class="es-ico">' +
      ic('glass-full') +
      '</div><h2>' +
      (JOIN_TITLES[kind] || JOIN_TITLES.save) +
      '</h2><p>It\'s free and takes a minute. You can keep looking around without one.</p>' +
      '<button type="button" class="btn-gold" onclick="joinGo(true)">Create a free account</button>' +
      '<button type="button" class="btn-line" onclick="joinGo(false)">Sign in</button></div>',
  );
}
function joinGo(signup, kind, spotId) {
  joinResumeSet(kind ? { kind, spot: spotId || null } : window._joinNext);
  authModal(!!signup);
}
// Called once someone has really signed in.
function joinResumeRun(tries) {
  let r = null;
  try {
    r = JSON.parse(lsGet('bhResume') || 'null');
  } catch (e) {}
  if (!r || !cur) return;
  if (!r.t || Date.now() - r.t > JOIN_RESUME_MS) return joinResumeSet(null);
  // A confirmation link signs in while the spots are still loading: wait for them.
  if (r.spot && !byId(r.spot)) {
    if ((tries || 0) < 40) setTimeout(() => joinResumeRun((tries || 0) + 1), 300);
    else joinResumeSet(null);
    return;
  }
  // A Bia crawl being saved: wait for its stops too (then go on with those known).
  const cwIds = r.crawl && Array.isArray(r.crawl.ids) ? r.crawl.ids : [];
  if (cwIds.some((id) => !byId(id)) && (tries || 0) < 40) {
    setTimeout(() => joinResumeRun((tries || 0) + 1), 300);
    return;
  }
  joinResumeSet(null);
  if (r.back === 'crawl') return crawlAfterJoin(r.kind, r);
  if (r.back === 'fill') return fillResume(r.spot, r.fill);
  if (r.kind === 'add') return startAdd();
  if (r.kind === 'saved') return showSaved();
  const s = r.spot && byId(r.spot);
  if (!s) return;
  map.setView([s.lat, s.lng], Math.max(map.getZoom(), 16), { animate: false });
  Promise.resolve(showDetail(s.id)).then(() => {
    if (r.kind === 'save' && !(cur.bookmarks || []).includes(s.id)) toggleBookmark(s.id);
    else if (r.kind === 'rate' || r.kind === 'review') openRate(s.id);
    else if (r.kind === 'photo') uploadPhoto(s.id);
    else if (r.kind === 'menuphoto') uploadMenuPhoto(s.id);
    else if (r.kind === 'crawl') crawlAddSheet(s.id);
  });
}

const TURNSTILE_SITEKEY = '0x4AAAAAADyihgbkjaSQ4Co_';
let _cfWidgetId = null;
function showCaptchaError() {
  const el = document.getElementById('cfTurnstile');
  if (!el || document.getElementById('cfError')) return;
  el.insertAdjacentHTML(
    'afterend',
    `<div id="cfError" class="auth-err" role="alert">Verification failed. Tap retry, or try another browser or turn off your VPN.
      <button type="button" class="btn-line" style="display:block;width:100%;margin:8px 0" onclick="retryCaptcha()">Retry verification</button>
      <span style="font-weight:400;color:var(--muted)">Still stuck? <a href="mailto:contact@bachoi.app" style="color:inherit;text-decoration:underline">contact@bachoi.app</a></span>
    </div>`,
  );
}
function hideCaptchaError() {
  const box = document.getElementById('cfError');
  if (box) box.remove();
}
function retryCaptcha() {
  hideCaptchaError();
  if (window.turnstile && _cfWidgetId !== null) resetCaptcha();
  else renderCaptcha();
}
function renderCaptcha(attempt = 0) {
  const el = document.getElementById('cfTurnstile');
  if (!el) return;
  if (window.turnstile && !el.dataset.rendered) {
    try {
      // Each modal builds a new container, so drop the widget from the last one.
      if (_cfWidgetId !== null) {
        try {
          window.turnstile.remove(_cfWidgetId);
        } catch (e) {}
        _cfWidgetId = null;
      }
      _cfWidgetId = window.turnstile.render(el, {
        sitekey: TURNSTILE_SITEKEY,
        theme: 'light',
        callback: hideCaptchaError,
        'error-callback': () => {
          showCaptchaError();
          return true; // tells Turnstile the app has handled this error
        },
      });
      el.dataset.rendered = '1';
    } catch (e) {
      showCaptchaError();
    }
  } else if (!window.turnstile) {
    // The script may be blocked; after ~10s say so, but keep waiting in case it loads.
    if (attempt === 33) showCaptchaError();
    setTimeout(() => renderCaptcha(attempt + 1), 300);
  }
}
function getCaptchaToken() {
  try {
    return window.turnstile && _cfWidgetId !== null
      ? window.turnstile.getResponse(_cfWidgetId) || ''
      : '';
  } catch (e) {
    return '';
  }
}
// Tokens are single-use, so get a fresh one after every attempt that spent it.
function resetCaptcha() {
  try {
    if (window.turnstile && _cfWidgetId !== null)
      window.turnstile.reset(_cfWidgetId);
  } catch (e) {}
}
// True while the widget is on screen but hasn't produced a token yet.
function captchaPending() {
  return window.turnstile && _cfWidgetId !== null && !getCaptchaToken();
}
const CAPTCHA_PENDING_MSG =
  'Still running the security check. Please try again in a moment.';

const RESERVED_NAMES = [
  'admin',
  'administrator',
  'moderator',
  'mod',
  'official',
  'support',
  'staff',
  'system',
  'root',
  'anonymous',
  'anon',
  'biahoi',
  'bachoi',
  'bac hoi',
  'bác hơi',
  'null',
  'undefined',
];
/* ── Name rules (nicknames and display names) ────────────────────────
   The same rules as name_is_allowed() in the database, which has the final say.
   No word filter, by choice: it's an 18+ app. */
// Spaces trimmed and collapsed, curly apostrophes made straight.
function nameTidy(t) {
  return String(t || '')
    .normalize('NFC')
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
// Comparison key: no case, accents, spaces or punctuation.
function nameKey(t) {
  return areaKey(t).replace(/[^\p{L}\p{N}]/gu, '');
}
// Returns '' when the name is fine, else a code (see NAME_RULE_MESSAGES).
// kind: 'nickname' (2-30 characters) or 'display' (length checked by nameIssue).
// For a nickname, spot is the spot it's for (or the sign name being typed), so it
// can't match the sign name or another open spot's nickname.
function nameRuleCode(name, kind, spotId, signName) {
  const v = nameTidy(name);
  if (kind === 'nickname') {
    if ([...v].length < 2) return 'too_short';
    if ([...v].length > 30) return 'too_long';
  }
  if (
    /(https?:|www\.|[\p{L}0-9_.-]+@[\p{L}0-9-]+\.\p{L}|[\p{L}0-9-]\.(com|net|org|vn|io|app|me|co|info|biz|xyz|link|ly|gg|tv)(?!\p{L}))/iu.test(
      v,
    )
  )
    return 'link';
  if (/[0-9]([ .-]?[0-9]){8,}/.test(v)) return 'phone';
  const chars =
    kind === 'nickname' ? /^[\p{L}0-9 '&.,-]+$/u : /^[\p{L}0-9 '&.,_-]*$/u;
  if (!chars.test(v)) return 'bad_chars';
  if (kind === 'nickname') {
    const k = nameKey(v);
    if (signName && nameKey(signName) === k) return 'same_as_sign';
    if (
      spots.some(
        (s) =>
          s.id !== spotId &&
          s.status !== 'perm_closed' &&
          s.nickname &&
          nameKey(s.nickname) === k,
      )
    )
      return 'taken';
  }
  return '';
}
const NAME_RULE_MESSAGES = {
  too_short: 'A nickname needs at least 2 characters.',
  too_long: 'A nickname can be 30 characters at most.',
  bad_chars: "Use only letters, numbers, spaces and ' - & . ,",
  link: 'No links or email addresses, please.',
  phone: 'No phone numbers, please.',
  same_as_sign: "That's the name on the sign. A nickname is what regulars call it.",
  taken: 'Another spot already has that nickname.',
  current: 'That is already its nickname.',
};
function nameRuleIssue(name, kind, spotId, signName) {
  const code = nameRuleCode(name, kind, spotId, signName);
  if (!code) return '';
  if (kind === 'display') {
    if (code === 'bad_chars')
      return "Use only letters, numbers, spaces and ' - & . , _";
  }
  return NAME_RULE_MESSAGES[code] || '';
}
// The database refuses a nickname with "nickname_<code>". Readable message, or ''.
function nicknameErrorMessage(error) {
  const m = ((error && error.message) || '').match(/nickname_([a-z_]+)/);
  return m ? NAME_RULE_MESSAGES[m[1]] || '' : '';
}

// The database also checks names. Turns its refusals into something readable.
function nameErrorMessage(error) {
  const msg = (error && error.message) || '';
  if (error && error.code === '23505')
    return 'That display name is already taken. Please choose another.';
  if (msg.includes('name_reserved'))
    return 'That name is reserved. Please choose another.';
  if (msg.includes('name_too_long'))
    return 'That name is too long (40 characters at most).';
  if (msg.includes('name_blank')) return 'Please enter a display name.';
  if (msg.includes('name_bad_chars'))
    return "Use only letters, numbers, spaces and ' - & . , _";
  if (msg.includes('name_link')) return NAME_RULE_MESSAGES.link;
  if (msg.includes('name_phone')) return NAME_RULE_MESSAGES.phone;
  return 'Could not update name: ' + msg;
}
async function nameIssue(name, excludeId) {
  const low = (name || '').trim().toLowerCase();
  if (!low) return 'Please enter a display name.';
  if (low.length > 40) return 'That name is too long (40 characters at most).';
  if (RESERVED_NAMES.includes(low))
    return 'That name is reserved. Please choose another.';
  const rule = nameRuleIssue(name, 'display');
  if (rule) return rule;
  try {
    const { data, error } = await db
      .from('profiles')
      .select('id,name')
      .ilike('name', name.trim())
      .limit(50);
    if (
      !error &&
      data &&
      data.some(
        (r) =>
          r.id !== excludeId && (r.name || '').trim().toLowerCase() === low,
      )
    )
      return 'That display name is already taken. Please choose another.';
  } catch (e) {}
  return '';
}
// Disables the submit button and shows progress while an auth request runs.
async function withAuthBusy(label, run) {
  const btn = document.querySelector('.auth-form button[type="submit"]');
  if (!btn || btn.disabled) return;
  const idle = btn.textContent;
  btn.disabled = true;
  btn.textContent = label;
  try {
    await run();
  } catch (e) {
    resetCaptcha();
    showAuthError(authErrorMessage(e, 'Something went wrong. Please try again.'));
  } finally {
    btn.disabled = false;
    btn.textContent = idle;
  }
}
function doSignup() {
  return withAuthBusy('Creating account…', submitSignup);
}
async function submitSignup() {
  const name = val('a_name'),
    email = val('a_email').toLowerCase(),
    pw = val('a_pw');
  showAuthError('');
  if (!name || !email || !pw) {
    const gap = document.getElementById(!name ? 'a_name' : !email ? 'a_email' : 'a_pw');
    if (gap) gap.focus();
    return showAuthError('Please fill in name, email, and password.');
  }
  if (pw.length < PW_MIN)
    return showAuthError(`Password must be at least ${PW_MIN} characters.`);
  const _ni = await nameIssue(name, null);
  if (_ni) return showAuthError(_ni);
  if (captchaPending()) return showAuthError(CAPTCHA_PENDING_MSG);
  const ref = localStorage.getItem('bhRefCode') || '';
  const data = { name, ref };
  const { error } = await db.auth.signUp({
    email,
    password: pw,
    options: { data, captchaToken: getCaptchaToken() },
  });
  if (error) {
    resetCaptcha();
    return showAuthError(authErrorMessage(error, error.message));
  }
  closeModal();
  modal(`<h2>Welcome, ${esc(name)}! ${ic('glass-full')}</h2>
    <p style="margin:0 0 12px"><b>One more step:</b> confirm your email address.</p>
    <ol class="next-steps">
      <li>We've sent an email to <b>${esc(email)}</b>. It can take a few minutes to arrive.</li>
      <li><b>Not in your inbox? Check your spam or junk folder</b> (and Promotions in Gmail).</li>
      <li>Tap the link in the email. It opens Bác Hơi and signs you in, ready to add, rate and save spots.</li>
    </ol>
    <p class="small" style="font-size:12px;color:var(--muted);margin:0 0 12px">Opened the link on another phone or browser? Come back here and sign in. No email after 10 minutes? Tap Sign in and we'll offer to send it again.</p>
    <button class="btn-gold" style="width:100%" onclick="closeModal()">Got it</button>`);
}

function doLogin() {
  return withAuthBusy('Signing in…', submitLogin);
}
async function submitLogin() {
  const email = val('a_email').toLowerCase(),
    pw = val('a_pw');
  showAuthError('');
  if (!email || !pw) return showAuthError('Enter your email and password.');
  if (captchaPending()) return showAuthError(CAPTCHA_PENDING_MSG);
  const { error } = await db.auth.signInWithPassword({
    email,
    password: pw,
    options: { captchaToken: getCaptchaToken() },
  });
  if (error) {
    resetCaptcha();
    return showAuthError(
      authErrorMessage(error, "Couldn't sign you in. Please try again."),
      isUnconfirmedEmail(error)
        ? { label: 'Resend link', run: resendConfirmation }
        : null,
    );
  }
  closeModal();
}

function forgotPasswordModal() {
  modal(
    '<h2 style="margin:0 0 6px">Reset your password ' + ic('key-full') + '</h2>' +
      '<p style="font-size:13px;color:var(--muted);margin:0 0 12px">Enter your email and we\'ll send you a link to set a new password.</p>' +
      '<form class="auth-form" novalidate onsubmit="sendReset();return false">' +
      '<input id="fp_email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="Email" style="width:100%;box-sizing:border-box;padding:9px;border:1px solid var(--line-2);border-radius:var(--r-sm);margin-bottom:8px;font-family:inherit;background:var(--card);color:var(--ink)">' +
      '<div id="cfTurnstile" style="margin:8px 0;display:flex;justify-content:center"></div>' +
      '<button type="submit" class="btn-gold" style="width:100%">Send reset link</button>' +
      '<div id="authErr" class="auth-err" role="alert"></div>' +
      '<button type="button" class="btn-line" style="width:100%;margin-top:8px" onclick="authModal(false)">Back to sign in</button>' +
      '</form>',
  );
  renderCaptcha();
}
function sendReset() {
  return withAuthBusy('Sending…', submitReset);
}
async function submitReset() {
  const email = (val('fp_email') || '').toLowerCase().trim();
  showAuthError('');
  if (!email) return showAuthError('Please enter your email.');
  if (captchaPending()) return showAuthError(CAPTCHA_PENDING_MSG);
  const { error } = await db.auth.resetPasswordForEmail(email, {
    redirectTo: location.origin + location.pathname,
    captchaToken: getCaptchaToken(),
  });
  if (error) {
    resetCaptcha();
    return showAuthError(authErrorMessage(error, error.message));
  }
  closeModal();
  modal(
    '<h2 style="margin:0 0 8px">Check your email ' + ic('email-full') + '</h2>' +
      '<p style="font-size:14px">If an account exists for <b>' +
      esc(email) +
      '</b>, we\'ve sent a link to reset your password. Open it on this device to set a new one.</p>' +
      '<button class="btn-gold" style="width:100%;margin-top:10px" onclick="closeModal()">Got it</button>',
  );
}
function setNewPasswordModal() {
  modal(
    '<h2 style="margin:0 0 6px">Set a new password ' + ic('private-full') + '</h2>' +
      '<p style="font-size:13px;color:var(--muted);margin:0 0 12px">Enter a new password for your account.</p>' +
      '<form class="auth-form" novalidate onsubmit="savePassword();return false">' +
      pwField('np_pw', 'New password', '8px', 'new-password', true) +
      pwField('np_pw2', 'Confirm new password', '8px') +
      '<button type="submit" class="btn-gold" style="width:100%">Update password</button>' +
      '<div id="authErr" class="auth-err" role="alert"></div>' +
      '</form>',
  );
}
function savePassword() {
  return withAuthBusy('Updating…', submitNewPassword);
}
async function submitNewPassword() {
  const pw = val('np_pw'),
    pw2 = val('np_pw2');
  showAuthError('');
  if (!pw || pw.length < PW_MIN)
    return showAuthError(`Password must be at least ${PW_MIN} characters.`);
  if (pw !== pw2) return showAuthError("Passwords don't match.");
  const { error } = await db.auth.updateUser({ password: pw });
  if (error) return showAuthError(authErrorMessage(error, error.message));
  closeModal();
  showToast(ic('success-full') + " Password updated. You're signed in.");
}

async function logout() {
  await db.auth.signOut();
  cur = null;
  window._following = null;
  blockedIds = new Set();
  applyBlockedPhotos();
  setUserLabel();
  renderList();
}

/* ── MENU: the push-over drawer ──
   The avatar (top right) opens one short menu; Discover, Settings and Help &
   about hold the rest. The app slides left, shrinks and tilts to reveal it on
   the right. Back, Escape, ✕ or a tap on the app closes it. */
/* Members without a photo get one of these pictures instead of their initial
   (an initial in a circle could read as a button: an X looked like Close).
   Picked from their user id, so it's the same everywhere and never changes,
   with nothing stored. 'light' backgrounds take dark lines and a cream beer. */
const AVATAR_SET = [
  ['glass', '#11706c'],
  ['stool', '#b3452f'],
  ['nonla', '#3d7a57'],
  ['cap', '#2f5b8c'],
  ['tap', '#6a3f8f'],
  ['peanuts', '#c9602a'],
  ['icebucket', '#2e2f5c'],
  ['cards', '#7b4b2a'],
  ['squid', '#1d1a16'],
  ['toothpicks', '#6f6c66'],
  ['pitcher', '#f5b301', 'light'],
  ['bowl', '#c4844d', 'light'],
];
function avFail(img) {
  const cls = img.className.replace(/\s*av-img/, '');
  img.outerHTML = avatarHTML({ id: img.getAttribute('data-av') || '' }, cls);
}
function avatarPick(id) {
  // FNV-1a: small and stable across browsers.
  let h = 2166136261;
  const str = String(id || '');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return AVATAR_SET[(h >>> 0) % AVATAR_SET.length];
}
// u: a profile ({ id, avatar_url }) or just an id. No id (a former member, or
// Anonymous) gets a plain grey figure.
function avatarHTML(u, cls) {
  if (typeof u === 'string') u = profilesCache[u] || { id: u };
  // A photo that fails to load (deleted, or a broken link) swaps itself for the
  // member's picture from the set, so there's never an empty gap.
  if (u && u.avatar_url)
    return (
      '<img class="' +
      cls +
      ' av-img" src="' +
      esc(u.avatar_url) +
      '" alt="" data-av="' +
      esc(u.id || '') +
      '" onerror="avFail(this)">'
    );
  if (!u || !isPerson(u.id))
    return '<span class="' + cls + ' av-gen av-none" aria-hidden="true">' + ic('profile') + '</span>';
  const a = avatarPick(u.id);
  return (
    '<span class="' +
    cls +
    ' av-gen' +
    (a[2] ? ' av-light' : '') +
    '" style="--av-bg:' +
    a[1] +
    '" aria-hidden="true">' +
    ic(a[0]) +
    '</span>'
  );
}
function setUserLabel() {
  checkBackupReminder();
  loadMyCheckins();
  const el = document.getElementById('userLabel');
  if (!cur) {
    el.innerHTML =
      '<button type="button" class="btn-gold btn-sm hdr-join" onclick="openJoin(true)">Join free</button>' +
      '<button type="button" class="hdr-round" id="userMenuBtn" onclick="openDrawer()" aria-label="Menu" aria-haspopup="true" aria-expanded="false" aria-controls="drawer">' +
      ic('menu') +
      '</button>';
    renderDrawerIfOpen();
    return;
  }
  const _flair = localStorage.getItem('bhFlair_' + cur.id);
  const _flairB = _flair ? BADGES.find((b) => b.id === _flair) : null;
  const _flairIcon = _flairB ? capHTML(_flairB.id, 'earned', 1, 'cap-sm') : '';
  el.innerHTML =
    '<button type="button" class="hdr-av-btn" id="userMenuBtn" onclick="openDrawer()" aria-label="Menu" aria-haspopup="true" aria-expanded="false" aria-controls="drawer">' +
    '<span class="user-meta"><span class="user-name">' +
    esc(cur.name) +
    '</span>' +
    (_flairIcon
      ? ' <span class="flair" title="' + esc(_flairB.name) + '">' + _flairIcon + '</span>'
      : ' ' + rolePill(cur.role)) +
    '</span>' +
    '<span class="hdr-round hdr-menu">' +
    ic('menu') +
    '<span id="avNotifDot" class="av-dot" style="display:none"></span></span>' +
    '</button>';
  renderDrawerIfOpen();
  updateBell();
}
// id: for rows the menu updates in place (the Discover dot, the unread number).
function drawerItem(icon, label, action, extra, id) {
  return (
    '<button type="button" class="dr-item"' +
    (id ? ' id="' + id + '"' : '') +
    ' onclick="drawerGo(function(){' +
    action +
    '})">' +
    // Help and Admin hold a "?" or a mark inside a full glass. Lines are gold in
    // the menu, so the mark is drawn in the menu colour, cut out of the beer.
    ic(icon, ['help', 'info', 'blocked'].includes(icon) ? 'ic-cut' : '') +
    '<span class="dr-lbl">' +
    label +
    '</span>' +
    (extra || '') +
    '</button>'
  );
}
/* ── The menu: one short list, nothing folds ──
   Signed in: your picture and name (opens your profile), Dark mode, Admin panel
   for admins, Notifications, My lists, Discover, Invite friends, Settings,
   Install app until it's installed, Help & about. Signed out: Join free and
   Sign in, then Dark mode, Discover, Invite friends, Settings, Install app,
   Help & about. The rest lives on the Discover, Settings and Help pages. */
// The menu used to fold into sections, remembered on the device. That setting
// is no longer read; this clears it from phones that still have it.
try {
  localStorage.removeItem('bhMenuSecs');
} catch (e) {}
// The red dot on Discover (and on Lost spots inside it): lost spots added since
// you last opened Lost spots. Unread notifications show as a number.
function menuDots() {
  const on = lostNewCount() > 0;
  ['drDiscover', 'dcLost'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('has-new', on);
  });
}
// A dot read out as "new" by screen readers.
function newDotHTML() {
  return '<span class="dr-dot" aria-hidden="true"></span><span class="sr-only dr-dot-sr">, new</span>';
}
const LOST_SEEN_KEY = 'bhLostSeen';
function lostIds() {
  return spots.filter((s) => s.status === 'perm_closed').map((s) => String(s.id));
}
// Lost spots not seen yet. The first time, everything already lost counts as seen.
function lostNewCount() {
  if (!spots.length) return 0;
  const ids = lostIds();
  let seen = null;
  try {
    seen = JSON.parse(localStorage.getItem(LOST_SEEN_KEY) || 'null');
  } catch (e) {}
  if (!Array.isArray(seen)) {
    lostMarkSeen();
    return 0;
  }
  const s = new Set(seen);
  return ids.filter((id) => !s.has(id)).length;
}
function lostMarkSeen() {
  if (!spots.length) return;
  try {
    localStorage.setItem(LOST_SEEN_KEY, JSON.stringify(lostIds()));
  } catch (e) {}
}
// The Dark mode switch at the top of the menu: changes the theme at once and
// keeps focus on the switch.
function menuDarkToggle() {
  toggleDark();
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  const b = document.getElementById('drDark');
  if (!b) return;
  b.setAttribute('aria-checked', dark ? 'true' : 'false');
  const old = b.querySelector('.ic');
  if (old) old.outerHTML = ic(dark ? 'dark' : 'light');
}
function renderDrawer() {
  const d = document.getElementById('drawer');
  if (!d) return;
  const admin = cur && cur.role === 'admin';
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  let h =
    '<button type="button" class="dr-close" onclick="closeDrawer()" aria-label="Close menu">' +
    ic('close') +
    '</button><div class="dr-panel">';
  if (cur)
    h +=
      '<button type="button" class="dr-head dr-me" onclick="drawerGo(function(){showProfile(cur.id)})">' +
      avatarHTML(cur, 'dr-av') +
      '<span class="dr-who"><span class="dr-name">' +
      esc(cur.name) +
      '</span><span class="dr-sub">Profile and badges</span></span></button>';
  else
    h +=
      '<div class="dr-head dr-head-out"><div class="dr-who"><div class="dr-name">Bác Hơi</div><div class="dr-note">Create a free account to add spots, write reviews and save your favourites.</div>' +
      '<div class="dr-join"><button type="button" class="btn-gold btn-sm dr-signin" onclick="drawerGo(function(){openJoin(true)})">Join free</button>' +
      '<button type="button" class="btn-ghost btn-sm dr-signin" onclick="drawerGo(function(){openJoin(false)})">Sign in</button></div></div></div>';
  h +=
    '<button type="button" class="dr-item dr-dark" id="drDark" onclick="menuDarkToggle()" role="switch" aria-checked="' +
    dark +
    '">' +
    ic(dark ? 'dark' : 'light') +
    '<span class="dr-lbl">Dark mode</span><span class="dm-switch' +
    (dark ? ' on' : '') +
    '" id="dmSwitch" aria-hidden="true"></span></button>';
  if (admin) h += drawerItem('admin', 'Admin panel', 'openAdmin()');
  if (cur)
    h +=
      drawerItem(
        'bell',
        'Notifications',
        'openInbox()',
        '<span class="dr-count" id="menuNotifCount" style="display:none"></span>',
      ) + drawerItem('lists', 'My lists', 'showLists(cur.id)');
  h +=
    drawerItem('featured', 'Discover', 'showDiscover()', newDotHTML(), 'drDiscover') +
    drawerItem('invite', 'Invite friends', 'inviteFriends()') +
    drawerItem('settings', 'Settings', 'showSettings()');
  if (window.bhCanInstall && window.bhCanInstall()) h += drawerItem('install', itx('menu'), 'bhInstall()');
  h += drawerItem('help', 'Help &amp; about', 'showHelp()');
  h += '<div class="dr-foot"><span>Bác Hơi v' + APP_VERSION + '</span></div></div>';
  d.innerHTML = h;
  // Rows trail the panel in, one after another (styles.css, --i).
  d.querySelectorAll('.dr-head, .dr-item, .dr-foot').forEach((el, i) => el.style.setProperty('--i', Math.min(i, 14)));
  updateBell();
}
// Settings → Appearance: Animations and Layout, both kept on this device.
function showAppearance() {
  settingsPanel(
    'appearance',
    '<h2 class="set-title">Appearance</h2>' +
      '<p class="set-note">Dark mode is at the top of the menu. These are saved on this device.</p>' +
      '<div class="set-rows">' +
      motionMenuHTML() +
      layoutMenuHTML() +
      '</div>',
  );
}
// Settings → Privacy & account: Blocked people and Delete account.
function showPrivacyAccount() {
  if (!cur) return authModal(false);
  const row = (icon, label, sub, action) =>
    '<button type="button" class="set-item" onclick="' +
    action +
    '">' +
    ic(icon) +
    '<span class="set-item-txt"><b>' +
    label +
    '</b><span>' +
    sub +
    '</span></span>' +
    ic('next', 'set-item-go') +
    '</button>';
  settingsPanel(
    'privacy-account',
    '<h2 class="set-title">Privacy &amp; account</h2><div class="set-list">' +
      row('blocked', 'Blocked people', 'See who you’ve blocked, and unblock them', 'showBlocked()') +
      row('delete', 'Delete account', 'Delete your account and your data', 'showDeleteAccount()') +
      '</div><p class="set-note">How we use your data: <a onclick="showPrivacy()">Privacy Policy</a></p>',
  );
}
/* ── Discover, Settings, Help & about: pages the menu opens ──
   Each opens in the side panel with its title and a Close button (back to the
   map). A page opened from one of them shows "← Discover" (or Settings, Help &
   about), and Back returns there before the map (the popstate handler). */
const NAV_NAMES = {
  discover: 'Discover',
  settings: 'Settings',
  help: 'Help & about',
  'privacy-account': 'Privacy & account',
};
// The words on a page's Back link: the page underneath when it's one of the
// above, else def.
function backLbl(def) {
  const under = _navStack[_navStack.length - 2] || '';
  if (cur && under === 'profile:' + cur.id) return 'Your profile';
  return NAV_NAMES[under] ? esc(NAV_NAMES[under]) : def;
}
// Close on these pages: straight back to the map, every page in between gone.
function closePage() {
  closeSidebar();
  navTrim(_navStack.length);
  renderList();
}
function hubPanel(sig, title, html) {
  navPush(sig);
  openSidebar();
  const tb = document.querySelector('.toolbar');
  if (tb) tb.style.display = 'none';
  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel hub"><div class="hub-head"><h2 class="hub-title" tabindex="-1">' +
    title +
    '</h2><button type="button" class="hub-x" onclick="closePage()" aria-label="Close">' +
    ic('close') +
    '</button></div>' +
    html +
    '</div>';
  document.getElementById('sidebar').scrollTop = 0;
  // Keyboard and screen reader users land on the page they opened.
  const t = document.querySelector('#sidebarBody .hub-title');
  if (t) t.focus({ preventScroll: true });
}
// One row on these pages: a button (go: code to run) or a link (href). Optional:
// id, meta (a short note before the arrow), dot (the "new" dot).
function hubRowHTML(r) {
  const inner =
    ic(r.icon) +
    '<span class="set-item-txt"><b>' +
    r.t +
    '</b><span>' +
    r.sub +
    '</span></span>' +
    (r.meta ? '<span class="hub-meta">' + r.meta + '</span>' : '') +
    (r.dot ? newDotHTML() : '') +
    ic('next', 'set-item-go');
  const id = r.id ? ' id="' + r.id + '"' : '';
  return r.href
    ? '<a class="set-item" href="' + r.href + '"' + id + '>' + inner + '</a>'
    : '<button type="button" class="set-item"' + id + ' onclick="' + r.go + '">' + inner + '</button>';
}
/* Discover: groups of rows. To add a row, add an entry; show() hides it when it
   returns false. Bia crawl and Help fill the map join the first group later. */
const DISCOVER_GROUPS = [
  {
    rows: [
      { icon: 'directions', t: 'Bia crawl', sub: 'Find one near you, or make your own', go: 'crawlFromDiscover()' },
      {
        icon: 'community',
        t: 'Help fill the map',
        sub: 'Spots near you missing a photo, hours or a rating',
        go: 'showFillMap()',
      },
      { icon: 'featured', t: 'Featured lists', sub: 'Hand-picked spots to try', go: 'showFeaturedLists()' },
      {
        icon: 'leaderboard',
        t: 'Leaderboard',
        sub: 'Who has added the most',
        go: 'showLeaderboard()',
        show: () => !!cur,
      },
      {
        id: 'dcLost',
        icon: 'candle',
        t: 'Lost spots',
        sub: 'Gone, not forgotten',
        go: 'showLostSpots()',
        meta: () => lostIds().length + ' lost',
        dot: true,
      },
      { icon: 'games', t: 'Games', sub: 'For the table', go: 'openGames()' },
    ],
  },
  {
    title: 'New to bia hơi?',
    rows: [
      { icon: 'glass', t: 'What is bia hơi?', sub: 'The short story', href: '/guide/what-is-bia-hoi/' },
      { icon: 'bowl', t: 'How to order', sub: 'Beer, food and the bill', href: '/guide/how-to-order/' },
      { icon: 'pin', t: 'All spots', sub: 'The full list by area', href: '/spots/' },
    ],
  },
];
function showDiscover() {
  const groups = DISCOVER_GROUPS.map((g) => {
    const rows = g.rows
      .filter((r) => !r.show || r.show())
      .map((r) => hubRowHTML(Object.assign({}, r, { meta: r.meta ? r.meta() : '' })))
      .join('');
    if (!rows) return '';
    return (g.title ? '<h3 class="hub-sec">' + esc(g.title) + '</h3>' : '') + '<div class="set-list">' + rows + '</div>';
  }).join('');
  hubPanel('discover', 'Discover', groups);
  menuDots();
}
// Settings. Signed out, Appearance is all there is, so it opens straight away.
function showSettings() {
  if (!cur) return showAppearance();
  const sug = distSuggestOn();
  hubPanel(
    'settings',
    'Settings',
    '<div class="set-list">' +
      hubRowHTML({ icon: 'layout', t: 'Appearance', sub: 'Animations and layout', go: 'showAppearance()' }) +
      '<button type="button" class="set-item" id="setSuggest" role="switch" aria-checked="' +
      sug +
      '" onclick="toggleDistSuggest()">' +
      ic('areas') +
      '<span class="set-item-txt"><b>Area suggestions</b><span>Areas you haven’t tried yet</span></span>' +
      '<span class="dm-switch' +
      (sug ? ' on' : '') +
      '" aria-hidden="true"></span></button>' +
      hubRowHTML({
        icon: 'private',
        t: 'Privacy &amp; account',
        sub: 'Your data and blocked people',
        go: 'showPrivacyAccount()',
      }) +
      hubRowHTML({ icon: 'signout', t: 'Sign out', sub: 'You can sign back in any time', go: 'settingsSignOut()' }) +
      '</div>',
  );
}
function settingsSignOut() {
  closePage();
  logout();
}
/* Help & about: eight questions that open one at a time, then how to reach us,
   About, Terms and Privacy. The install answer shows the steps for this phone
   and browser (the same steps as Install app). */
const HELP_QA = [
  [
    'How do I add a spot?',
    () =>
      'Tap Add, find the place or drop a pin, type the name on the sign, then save it. You can also paste a Google Maps link. On Android, with Bác Hơi installed from Chrome, you can also tap Share in Google Maps and pick Bác Hơi.',
  ],
  [
    'How do ratings work?',
    () =>
      'Tap Rate on a spot. Score the beer, the food or both, and anything else you noticed. You can change it any time.',
  ],
  [
    'What does Hết bia mean?',
    () =>
      'The beer has run out for today. If it runs out while you are there, sign in, open the spot and mark it under “Has the beer run out here?” It clears at 6am, or when someone says the beer’s back.',
  ],
  [
    'Why can’t I check in?',
    () =>
      'You need to be signed in and close to the spot, with location turned on for Bác Hơi. You can check in at the same spot once every 8 hours.',
  ],
  ['Something is wrong or closed?', () => 'Open the spot, tap More, then report it. We look at every report.'],
  [
    'How do I get badges?',
    () => 'Add spots, rate, check in and add photos. Your profile shows what you have and what is next.',
  ],
  [
    'How do I put it on my phone?',
    () =>
      '<p class="inst-why">' +
      esc(itx('why')) +
      '</p>' +
      installStepsHTML(installEnv()) +
      '<button type="button" class="inst-other" onclick="showInstall();installPicker()">' +
      esc(itx('another')) +
      '</button>',
  ],
  [
    'How do I delete my account?',
    () =>
      cur
        ? 'Settings, then Privacy &amp; account.'
        : 'Sign in first, then go to Settings, Privacy &amp; account. Or use <a href="/delete-account/">bachoi.app/delete-account</a>.',
  ],
];
function showHelp() {
  hubPanel(
    'help',
    'Help &amp; about',
    '<div class="set-list hq-list">' +
      HELP_QA.map(
        ([q, a], i) =>
          '<details class="hq" ontoggle="helpOne(this)"><summary class="hq-q">' +
          '<span>' +
          q +
          '</span>' +
          ic('next', 'hq-chev') +
          '</summary><div class="hq-a">' +
          (i === 6 ? a() : '<p>' + a() + '</p>') +
          '</div></details>',
      ).join('') +
      '</div>' +
      '<p class="help-contact">Still stuck? <a href="mailto:contact@bachoi.app">contact@bachoi.app</a></p>' +
      '<p class="help-links"><button type="button" class="help-link" onclick="showAbout()">About Bác Hơi</button> · ' +
      '<button type="button" class="help-link" onclick="showTerms()">Terms</button> · ' +
      '<button type="button" class="help-link" onclick="showPrivacy()">Privacy</button></p>',
  );
  installQR(); // on a computer, the install answer's QR code
}
// The "← Back" links in the side panel are drawn in many places as spans: each
// one is made a button for the keyboard (Tab, Enter, Space) and screen readers.
(function () {
  const body = document.getElementById('sidebarBody');
  if (!body || !window.MutationObserver) return;
  new MutationObserver(() =>
    body.querySelectorAll('span.back:not([role])').forEach((b) => {
      b.setAttribute('role', 'button');
      b.tabIndex = 0;
    }),
  ).observe(body, { childList: true });
  body.addEventListener('keydown', (e) => {
    const t = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && t.matches && t.matches('span.back[role="button"]')) {
      e.preventDefault();
      t.click();
    }
  });
})();
// One question open at a time.
function helpOne(d) {
  if (!d.open) return;
  document.querySelectorAll('#sidebarBody details.hq[open]').forEach((o) => {
    if (o !== d) o.open = false;
  });
}
function drawerIsOpen() {
  return document.documentElement.classList.contains('drawer-on');
}
function renderDrawerIfOpen() {
  if (drawerIsOpen()) renderDrawer();
}
function openDrawer() {
  if (drawerIsOpen()) return;
  renderDrawer();
  const d = document.getElementById('drawer');
  clearTimeout(window._drawerT);
  d.hidden = false;
  void d.offsetWidth; // start the slide from the closed position
  document.documentElement.classList.add('drawer-on');
  const b = document.getElementById('userMenuBtn');
  if (b) b.setAttribute('aria-expanded', 'true');
  navPush('drawer');
  const x = d.querySelector('.dr-close');
  if (x) x.focus({ preventScroll: true });
}
// Closes it on screen only; drawerGo also tidies the history entry.
function closeDrawerUI() {
  const h = document.documentElement;
  if (!h.classList.contains('drawer-on')) return;
  h.classList.remove('drawer-on');
  const b = document.getElementById('userMenuBtn');
  if (b) {
    b.setAttribute('aria-expanded', 'false');
    b.focus({ preventScroll: true });
  }
  clearTimeout(window._drawerT);
  window._drawerT = setTimeout(
    () => {
      if (!drawerIsOpen()) document.getElementById('drawer').hidden = true;
    },
    motionReduced() ? 0 : 260,
  );
}
// Closes the drawer, drops its history entry, then runs fn (a menu item's action).
// The action waits for the Back to finish, so a view it opens keeps its own entry.
function drawerGo(fn) {
  closeDrawerUI();
  navLeave('drawer', fn);
}
// Closes the modal and drops its history entry, then runs fn (a modal button
// that opens another view, so Back doesn't land on the closed modal).
function modalGo(fn) {
  modalRemove();
  navLeave('modal', fn);
}
// Drops the history entry for sig (if it's on top), then runs fn once it's gone.
function navLeave(sig, fn) {
  const run = () => {
    if (typeof fn === 'function') fn();
  };
  if (_navSig !== sig || !_navStack.length) return run();
  _navStack.pop();
  _navSig = _navStack.length ? _navStack[_navStack.length - 1] : '';
  window._navSkipPop = true;
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    window.removeEventListener('popstate', go);
    setTimeout(run, 0);
  };
  window.addEventListener('popstate', go);
  setTimeout(go, 400);
  history.back();
}
function closeDrawer() {
  drawerGo(null);
}
/* Popovers grow out of their trigger (transform-origin in styles.css) and
   shrink back into it on close. Closing waits for the animation; with motion
   off it is instant. A menu that is closing counts as closed. */
function popIsOpen(el) {
  return !!el && getComputedStyle(el).display !== 'none' && !el.classList.contains('pop-out');
}
function popShow(el, show) {
  if (!el) return;
  if (el._popDone) {
    el.removeEventListener('animationend', el._popDone);
    clearTimeout(el._popT);
    el._popDone = null;
  }
  el.classList.remove('pop-out');
  if (show) show();
  else el.style.display = 'block';
}
function popHide(el, hide) {
  hide = hide || (() => (el.style.display = 'none'));
  if (!el || el.classList.contains('pop-out')) return;
  // Already hidden (or hidden by its container): nothing to animate.
  if (getComputedStyle(el).display === 'none') {
    hide();
    return;
  }
  if (motionReduced()) {
    hide();
    return;
  }
  el.classList.add('pop-out');
  const done = (e) => {
    if (e && e.target !== el) return;
    el.removeEventListener('animationend', done);
    clearTimeout(el._popT);
    el._popDone = null;
    if (!el.classList.contains('pop-out')) return;
    el.classList.remove('pop-out');
    hide();
  };
  el._popDone = done;
  el.addEventListener('animationend', done);
  el._popT = setTimeout(done, cssMs('--t-state', 200) + 150);
}
/* ── ARCHIVE: lost spots, ghost pins ── */
function toggleGhosts() {
  window._showGhosts = !window._showGhosts;
  try {
    localStorage.setItem('bhGhosts', window._showGhosts ? '1' : '');
  } catch (e) {}
  const g = document.getElementById('ghostSwitch');
  if (g) g.classList.toggle('on', !!window._showGhosts);
  const gb = document.getElementById('ghostToggle');
  if (gb) gb.setAttribute('aria-checked', window._showGhosts ? 'true' : 'false');
  drawMarkers();
  showToast(
    window._showGhosts
      ? ic('ghost-full') + ' Ghost pins on: closed spots show faintly on the map'
      : 'Ghost pins off',
  );
}
function ghostIcon() {
  return L.divIcon({
    className: '',
    html: '<div class="bia-pin ghost">' + PIN_GLYPH + '</div>',
    iconSize: [40, 40],
    iconAnchor: [20, 40],
  });
}
function showLostSpots() {
  lostMarkSeen(); // clears the dot on Discover (in the menu) and on its Lost spots row
  navPush('lost');
  openSidebar();
  {
    var _tb = document.querySelector('.toolbar');
    if (_tb) _tb.style.display = 'none';
  }
  const lost = spots
    .filter((s) => s.status === 'perm_closed')
    .sort((a, b) => (b.closedAt || '').localeCompare(a.closedAt || ''));
  const body = document.getElementById('sidebarBody');
  let html =
    '<div class="panel"><span class="back" onclick="bhBack()">' + ic('back') + ' ' + backLbl('All spots') + '</span>' +
    '<h2 style="margin:0 0 4px">' + ic('candle-full') + ' Lost spots</h2>' +
    '<p style="font-size:13px;color:var(--muted);margin:0 0 14px">Spots that have closed, kept here so they\'re never forgotten.</p>' +
    '<button type="button" class="ghost-toggle" id="ghostToggle" role="switch" aria-checked="' +
    (window._showGhosts ? 'true' : 'false') +
    '" onclick="toggleGhosts()"><span>' + ic('ghost-full') + ' Show them on the map as ghost pins</span><span class="dm-switch' +
    (window._showGhosts ? ' on' : '') +
    '" id="ghostSwitch" aria-hidden="true"></span></button>';
  if (!lost.length) {
    html +=
      '<div class="txt-muted" style="padding:10px 0">No lost spots recorded yet. Long may they pour. ' + ic('glass-full') + '</div>';
  } else {
    html += lost
      .map((s) => {
        const th =
          coverUrl(s) || (s.photos && s.photos.length ? s.photos[0].url : '');
        const thumb = th
          ? '<img class="list-thumb" ' +
            photoSrc(th, 62, 62) +
            ' alt="" style="filter:grayscale(1)">'
          : '<div class="list-thumb-ph">' + ic('candle-full') + '</div>';
        const best = [...(s.reviews || [])]
          .filter((r) => r.txt)
          .sort((a, b) => revAvg(b) - revAvg(a))[0];
        const epitaph = s.closedNote
          ? esc(s.closedNote)
          : best && best.txt
            ? '“' +
              esc(best.txt.slice(0, 80)) +
              (best.txt.length > 80 ? '…' : '') +
              '”'
            : '';
        return (
          '<div class="list-item" onclick="showDetail(\'' +
          s.id +
          '\')">' +
          thumb +
          '<div class="list-text"><h3>' +
          spotTitleHTML(s) +
          '</h3>' +
          '<div style="font-size:11px;color:var(--muted)">Closed' +
          (s.closedAt ? ' · ' + s.closedAt : '') +
          (spotWhere(s) ? ' · ' + esc(spotWhere(s)) : '') +
          '</div>' +
          (epitaph
            ? '<div style="font-size:12px;color:var(--muted);margin-top:2px;font-style:italic">' +
              epitaph +
              '</div>'
            : '') +
          '</div></div>'
        );
      })
      .join('');
  }
  html += '</div>';
  body.innerHTML = html;
  document.getElementById('sidebar').scrollTop = 0;
}
/* ── Games (table games) ──
   The ☰ menu's Games: the shared scoring box and a card per game, a page per
   game with its diagrams drawn as inline SVG, and the forfeit sheet. Players
   win and lose toothpicks and the loser does a forfeit. Nobody is told to
   drink anything. */
const FORFEITS = [
  { t: 'Rate this hơi in Bác Hơi, right now, out loud.', i: 'review', act: 'rate' },
  {
    t: 'Pick the next spot from the app, and everyone goes there next time.',
    i: 'random',
    act: 'random',
  },
  { t: 'Pour trà đá for the whole table.', i: 'glass' },
  { t: 'Order the next plate of snacks for the table.', i: 'stool' },
  { t: 'Learn one Vietnamese phrase from the next table and use it.', i: 'community' },
  { t: 'Lead the next toast, loudly: “Một, hai, ba, dô!”', i: 'announce' },
  { t: 'Tell the table your worst travel story.', i: 'directions' },
  { t: 'Wave at the next passer-by until one waves back.', i: 'invite' },
];
// ── Drawing helpers. Colours that follow the theme come from .gd-* classes in
// styles.css; playing cards and the game art keep their own colours.
function gmSvg(vb, body, cls, slice) {
  return (
    '<svg class="' +
    (cls || '') +
    '" viewBox="' +
    vb +
    '"' +
    (slice ? ' preserveAspectRatio="xMidYMid slice"' : '') +
    ' aria-hidden="true" focusable="false">' +
    body +
    '</svg>'
  );
}
const GM_SUITS = {
  s: { c: '#241d14', d: 'M0 -10C-10 -2 -11 5 -5 6C-3 6.3-1.5 5.3-1 4L-3 10H3L1 4C1.5 5.3 3 6.3 5 6C11 5 10-2 0-10Z' },
  h: { c: '#c0392b', d: 'M0 9C-12 0-10-10-4.5-9C-2-8.6 0-6.5 0-5C0-6.5 2-8.6 4.5-9C10-10 12 0 0 9Z' },
  d: { c: '#c0392b', d: 'M0-10L8 0L0 10L-8 0Z' },
  c: {
    c: '#241d14',
    d: 'M0-9.5A4.5 4.5 0 1 1 0-0.5A4.5 4.5 0 1 1 0-9.5ZM-5-2.5A4.5 4.5 0 1 1-5 6.5A4.5 4.5 0 1 1-5-2.5ZM5-2.5A4.5 4.5 0 1 1 5 6.5A4.5 4.5 0 1 1 5-2.5ZM-1.5 3L-3 10H3L1.5 3Z',
  },
};
function gmSuit(s, x, y, k) {
  return (
    '<path transform="translate(' + x + ' ' + y + ') scale(' + k + ')" fill="' +
    GM_SUITS[s].c + '" d="' + GM_SUITS[s].d + '"/>'
  );
}
// A face-up playing card centred on (x, y).
function gmCard(x, y, w, h, rank, s) {
  const l = x - w / 2;
  const t = y - h / 2;
  return (
    '<rect x="' + l + '" y="' + t + '" width="' + w + '" height="' + h + '" rx="' + w / 8 +
    '" fill="#fff" stroke="#2b2420" stroke-width="1.2"/>' +
    '<text x="' + (l + w * 0.12) + '" y="' + (t + h * 0.26) + '" font-size="' + h * 0.22 +
    '" font-weight="800" fill="' + GM_SUITS[s].c + '">' + rank + '</text>' +
    gmSuit(s, x, y + h * 0.1, h / 52)
  );
}
// A face-down card: the fences in Horse Racing.
function gmBack(x, y, w, h) {
  return (
    '<rect x="' + (x - w / 2) + '" y="' + (y - h / 2) + '" width="' + w + '" height="' + h +
    '" rx="3" fill="#1f4d36" stroke="#16382a"/>' +
    '<rect x="' + (x - w / 2 + 3.5) + '" y="' + (y - h / 2 + 3.5) + '" width="' + (w - 7) +
    '" height="' + (h - 7) + '" rx="1.5" fill="none" stroke="#f5b301" stroke-width="1" stroke-dasharray="1.5 2"/>'
  );
}
// A face round the table. hot: rings it in red (the two who met eyes).
function gmFace(cx, cy, r, ring, open, hot) {
  const e = r * 0.36;
  const ey = cy - r * 0.05;
  const eyes = open
    ? '<circle cx="' + (cx - e) + '" cy="' + ey + '" r="' + r * 0.13 + '" fill="#241d14"/>' +
      '<circle cx="' + (cx + e) + '" cy="' + ey + '" r="' + r * 0.13 + '" fill="#241d14"/>'
    : '<path d="M' + (cx - e - r * 0.16) + ' ' + ey + 'h' + r * 0.32 + 'M' + (cx + e - r * 0.16) + ' ' +
      ey + 'h' + r * 0.32 + '" stroke="#241d14" stroke-width="' + r * 0.11 + '" stroke-linecap="round"/>';
  return (
    (hot ? '<circle cx="' + cx + '" cy="' + cy + '" r="' + r * 1.3 + '" fill="none" stroke="#c0392b" stroke-width="2.2"/>' : '') +
    '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + ring + '"/>' +
    '<circle cx="' + cx + '" cy="' + (cy + r * 0.08) + '" r="' + r * 0.74 + '" fill="#f6d2ad"/>' +
    eyes
  );
}
const GM_RINGS = ['#e07a5f', '#f5b301', '#8a6fd1', '#7fae8f', '#e89a9a'];
function gmTablePoints(cx, cy, rad) {
  return [-90, -18, 54, 126, 198].map((a) => [
    Math.round(cx + rad * Math.cos((a * Math.PI) / 180)),
    Math.round(cy + rad * Math.sin((a * Math.PI) / 180)),
  ]);
}
// n toothpicks, drawn small enough to sit in a line of text.
function gmPicks(n) {
  let b = '';
  for (let k = 0; k < n; k++)
    b += '<path d="M' + (3 + k * 6) + ' 2.5V13.5" stroke="#d29a4a" stroke-width="2.4" stroke-linecap="round"/>';
  return gmSvg('0 0 ' + (n * 6) + ' 16', b, 'gm-picks');
}
// ── The art at the top of each game, also cropped square on the cards.
const GM_ART = {
  spot: () =>
    '<rect width="320" height="160" fill="#3f5a48"/>' +
    '<rect x="14" y="44" width="52" height="70" fill="#6f8455"/><rect x="92" y="26" width="56" height="88" fill="#869a62"/>' +
    '<rect x="156" y="46" width="42" height="68" fill="#6f8455"/><rect x="246" y="34" width="50" height="80" fill="#869a62"/>' +
    '<circle cx="222" cy="30" r="12" fill="#e8a800"/>' +
    '<rect y="112" width="320" height="48" fill="#2b2420"/>' +
    '<path d="M0 134H320" stroke="#f3e3bf" stroke-width="3" stroke-dasharray="14 9"/>' +
    '<path d="M140 134L152 117H172L182 134" stroke="#c0392b" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<circle cx="140" cy="134" r="9" fill="none" stroke="#f3e3bf" stroke-width="3.5"/>' +
    '<circle cx="182" cy="134" r="9" fill="none" stroke="#f3e3bf" stroke-width="3.5"/>' +
    [142, 152, 162, 172]
      .map(
        (x, k) =>
          '<rect x="' + (x - 5) + '" y="97" width="10" height="21" rx="4" fill="' +
          ['#7fae8f', '#8a6fd1', '#f5b301', '#e07a5f'][k] + '"/><circle cx="' + x + '" cy="90" r="6" fill="#f6d2ad"/>',
      )
      .join(''),
  horse: () =>
    '<rect width="320" height="160" fill="#e8b84a"/>' +
    ['s', 'h', 'd', 'c']
      .map(
        (s, k) =>
          '<g transform="rotate(' + [-21, -7, 7, 21][k] + ' 160 190)">' +
          '<rect x="133" y="36" width="56" height="78" rx="7" fill="#1f4d36" transform="translate(-2 -3)"/>' +
          gmCard(160, 78, 54, 76, 'A', s) +
          '</g>',
      )
      .join(''),
  lookup: () =>
    '<rect width="320" height="160" fill="#3b8dbd"/>' +
    '<circle cx="160" cy="80" r="30" fill="#8a5a2e" stroke="#5e3c1e" stroke-width="3"/>' +
    '<path d="M180 125H140" stroke="#fff" stroke-width="2.5" stroke-dasharray="4 4"/>' +
    gmTablePoints(160, 80, 52)
      .map((p, k) => gmFace(p[0], p[1], 15, GM_RINGS[k], true, false))
      .join(''),
  sevens: () =>
    '<rect width="320" height="160" fill="#9b72d0"/>' +
    '<text x="148" y="56" font-size="26" font-weight="800" fill="#d6c4f0" text-anchor="middle" letter-spacing="6">5 6</text>' +
    '<text x="182" y="132" font-size="26" font-weight="800" fill="#d6c4f0" text-anchor="middle" letter-spacing="6">8 9</text>' +
    '<rect x="106" y="62" width="108" height="42" rx="10" fill="#f5b301"/>' +
    '<path d="M128 102L122 118L144 102Z" fill="#f5b301"/>' +
    '<text x="160" y="92" font-size="27" font-weight="800" fill="#241d14" text-anchor="middle">Dô!</text>',
};
function gmArt(id, cls) {
  return gmSvg('0 0 320 160', GM_ART[id](), cls, true);
}
// ── Diagrams inside the game pages.
function gmScoreFig() {
  let b = '';
  for (let k = 0; k < 10; k++)
    b +=
      '<rect x="' + k * 30 + '" y="0" width="28" height="12" rx="' +
      (k === 0 || k === 9 ? 6 : 2) + '" class="' + (k < 7 ? 'gd-goldfill' : 'gd-tile') + '"/>';
  return (
    '<div class="gm-fig gm-score">' +
    '<div class="gm-score-top"><span>Linh: 7</span><span>10 wins</span></div>' +
    gmSvg('0 0 298 12', b, 'gm-bar') +
    '<p class="gm-cap">First to 10 toothpicks wins and leads the toast. Fewest does a forfeit.</p>' +
    '</div>'
  );
}
function gmHorseFig() {
  const ys = [52, 92, 132, 172, 212, 252];
  let b =
    '<text x="34" y="18" class="gd-muted" font-size="10" font-weight="700" text-anchor="middle">fences</text>' +
    '<rect x="74" y="8" width="218" height="280" rx="12" class="gd-track"/>' +
    '<text x="183" y="26" class="gd-green" font-size="10" font-weight="800" text-anchor="middle" letter-spacing="1">FINISH</text>' +
    ys.map((y) => '<path d="M84 ' + y + 'H282" class="gd-dash"/>').join('') +
    ys.slice(0, 5).map((y) => gmBack(34, y, 24, 32)).join('') +
    gmCard(34, 252, 24, 32, '7', 'd') +
    '<text x="52" y="256" class="gd-red" font-size="10" font-weight="800">flipped</text>' +
    '<text x="34" y="306" class="gd-muted" font-size="10" font-weight="700" text-anchor="middle">START</text>' +
    '<text x="112" y="146" class="gd-ink" font-size="10" font-weight="800" text-anchor="middle">leading</text>' +
    gmCard(112, 172, 26, 36, 'A', 's') +
    gmCard(160, 212, 26, 36, 'A', 'h') +
    gmCard(262, 212, 26, 36, 'A', 'c') +
    '<rect x="199" y="194" width="26" height="36" rx="3" fill="none" class="gd-ghost"/>' +
    '<path d="M228 204C246 214 244 234 232 244" fill="none" class="gd-arrow"/>' +
    '<path d="M229 236L231 246L240 241" fill="none" class="gd-arrow"/>' +
    gmCard(212, 252, 26, 36, 'A', 'd') +
    '<text x="232" y="283" class="gd-red" font-size="10" font-weight="800">back one</text>';
  return (
    '<figure class="gm-fig">' +
    gmSvg('0 0 300 316', b, 'gm-diag') +
    '<figcaption class="gm-cap">Flip the deck one card at a time: that suit’s ace steps forward. Once all four have passed a fence, flip it. Here it’s a diamond, so the diamond ace steps back one.</figcaption>' +
    '</figure>'
  );
}
function gmLookFig() {
  const L = gmTablePoints(70, 62, 44);
  const R = gmTablePoints(230, 62, 44);
  const line = (a, b, cls) =>
    '<path d="M' + a[0] + ' ' + a[1] + 'L' + b[0] + ' ' + b[1] + '" class="' + cls + '"/>';
  const b =
    '<circle cx="70" cy="62" r="25" fill="#c8996a"/>' +
    L.map((p, k) => gmFace(p[0], p[1], 11, GM_RINGS[k], false, false)).join('') +
    '<path d="M138 62H160M153 55L160 62L153 69" fill="none" class="gd-arrowgold"/>' +
    '<circle cx="230" cy="62" r="25" fill="#c8996a"/>' +
    line(R[4], R[1], 'gd-gaze') +
    line(R[3], R[4], 'gd-gaze') +
    line(R[0], R[2], 'gd-meet') +
    R.map((p, k) => gmFace(p[0], p[1], 11, GM_RINGS[k], true, k === 0 || k === 2)).join('') +
    '<text x="70" y="140" class="gd-muted" font-size="11" text-anchor="middle">Heads down</text>' +
    '<text x="230" y="140" class="gd-muted" font-size="11" text-anchor="middle">“Ba!” Heads up</text>';
  return (
    '<figure class="gm-fig">' +
    gmSvg('0 0 300 148', b, 'gm-diag') +
    '<figcaption class="gm-cap">The two in red looked straight at each other: both put a toothpick ' +
    gmPicks(1) +
    ' in the middle. Everyone else got away with it.</figcaption>' +
    '</figure>'
  );
}
function gmSevensFig() {
  let b = '';
  for (let n = 1; n <= 22; n++) {
    const x = ((n - 1) % 8) * 37;
    const y = Math.floor((n - 1) / 8) * 37;
    const hit = n % 7 === 0 || String(n).includes('7');
    b +=
      '<rect x="' + x + '" y="' + y + '" width="32" height="32" rx="7" class="' +
      (hit ? 'gd-goldfill' : 'gd-tile') + '"/>' +
      (hit
        ? '<text x="' + (x + 16) + '" y="' + (y + 17) + '" font-size="11" font-weight="800" fill="#241d14" text-anchor="middle">Dô!</text>' +
          '<text x="' + (x + 16) + '" y="' + (y + 27) + '" font-size="7.5" font-weight="700" fill="#6b4a00" text-anchor="middle">' + n + '</text>'
        : '<text x="' + (x + 16) + '" y="' + (y + 21) + '" font-size="13" font-weight="700" class="gd-ink" text-anchor="middle">' + n + '</text>');
  }
  return (
    '<figure class="gm-fig">' +
    gmSvg('0 0 291 106', b, 'gm-diag') +
    '<figcaption class="gm-cap">7, 14, 17 and 21 are all “Dô!”. Next up: 27 and 28.</figcaption>' +
    '</figure>'
  );
}
// ── The four games. Words follow the games spec.
function gmSteps(items, from) {
  return (
    '<ol class="gm-steps">' +
    items.map((s, k) => '<li><span class="gm-n" aria-hidden="true">' + (from + k) + '</span><div>' + s + '</div></li>').join('') +
    '</ol>'
  );
}
function gmTier(n, cls, items) {
  return (
    '<section class="gm-tier ' + cls + '"><div class="gm-tier-h"><h3>' + n + ' toothpick' + (n > 1 ? 's' : '') +
    ' if you spot:</h3>' + gmPicks(n) + '</div><ul>' +
    items.map((s) => '<li>' + s + '</li>').join('') +
    '</ul></section>'
  );
}
const GAMES = [
  {
    id: 'spot',
    name: 'Một Hai Ba Dô',
    blurb: 'Spot the street’s best moments first.',
    chips: [['No props'], ['2+ players'], ['15 min']],
    intro: 'Everyone watches the street. First to shout out what they see scores.',
    body: () =>
      gmTier(1, 'gm-t1', [
        '4 on a bike',
        'A Tây riding without a helmet',
        'An uncle cycling against the traffic',
        'A couple in matching helmets',
        'A shipper on a big bike',
      ]) +
      gmTier(2, 'gm-t2', [
        '5 or more on a bike',
        'A couple in matching outfits',
        'A loudspeaker cart selling the same thing on a loop',
        'Anything with 4 wheels or more going against the traffic',
      ]) +
      gmTier(3, 'gm-t3', [
        'A whole animal on the back of a bike',
        'Foreigners who look very lost',
        'A ninja lead (a rider covered head to toe)',
      ]) +
      gmScoreFig() +
      '<div class="gm-bonus"><h3>Bonus: the wave</h3><p>Dare someone to wave at a passer-by. Wave back: they take 2 from you. No wave: you take 2 from them.</p></div>',
  },
  {
    id: 'horse',
    name: 'Horse Racing',
    blurb: 'Bet toothpicks on four aces.',
    chips: [['Deck of cards', 'cards'], ['3+ players'], ['10 min']],
    intro: 'Needs a deck of cards. Most hơis have one, or a shop nearby sells them cheap.',
    body: () =>
      '<h3 class="gm-h">How to play</h3>' +
      gmSteps(
        [
          '<b>Set up:</b> take out the 4 aces and lay them in a row. These are the horses.',
          '<b>The track:</b> deal 6 cards face down in a line going away from the start. These are the fences.',
          '<b>Bet:</b> everyone puts 1 to 3 toothpicks ' + gmPicks(3) + ' on a horse.',
        ],
        1,
      ) +
      gmHorseFig() +
      gmSteps(
        [
          '<b>Race:</b> flip the deck one card at a time. That suit’s horse steps forward.',
          '<b>Fences:</b> once all 4 horses have passed a fence, flip it. That suit’s horse steps back one.',
          '<b>Finish:</b> first ace past the last fence wins. Its backers split the pot. Backers of the horse in last place do a forfeit.',
        ],
        4,
      ),
  },
  {
    id: 'lookup',
    name: 'Look Up',
    blurb: 'Heads up on “ba!” Don’t meet anyone’s eyes.',
    chips: [['No props'], ['4+ players'], ['Best when loud']],
    intro: 'Pure chaos, best with 4 or more.',
    body: () =>
      '<h3 class="gm-h">How to play</h3>' +
      gmSteps(['Everyone puts their head down.', 'Someone counts: <b>“Một… hai… ba!”</b>'], 1) +
      gmLookFig() +
      gmSteps(
        [
          'On <b>“ba!”</b>, everyone snaps their head up and stares at one other person.',
          'Two people looking right at each other: both put a toothpick in the middle.',
          'Heads down, go again, faster. Out of toothpicks: forfeit.',
        ],
        3,
      ),
  },
  {
    id: 'sevens',
    name: 'Sevens',
    blurb: 'Count round the table. Say “Dô!” on the sevens.',
    chips: [['No props'], ['3+ players'], ['Scrambles your brain']],
    intro: 'A counting game that scrambles your brain.',
    body: () =>
      '<h3 class="gm-h">How to play</h3>' +
      gmSteps(
        [
          'Go round the table counting up: 1, 2, 3…',
          'Any multiple of 7 (7, 14, 21…) or number with a 7 in it (17, 27…): say <b>“Dô!”</b> instead.',
        ],
        1,
      ) +
      gmSevensFig() +
      gmSteps(
        [
          'Say the number, hesitate, or “Dô!” at the wrong time: put a toothpick ' + gmPicks(1) + ' in the middle and start again from 1.',
          'Speed up each round. Out of toothpicks: forfeit.',
        ],
        3,
      ),
  },
];
function gmChips(chips, tag) {
  tag = tag || 'div';
  return (
    '<' + tag + ' class="gm-chips">' +
    chips.map((c) => '<span class="gm-chip">' + (c[1] ? ic(c[1]) + ' ' : '') + c[0] + '</span>').join('') +
    '</' + tag + '>'
  );
}
function gmShow(html) {
  openSidebar();
  {
    var _tb = document.querySelector('.toolbar');
    if (_tb) _tb.style.display = 'none';
  }
  document.getElementById('sidebarBody').innerHTML = html;
  document.getElementById('sidebar').scrollTop = 0;
}
function openGames() {
  navPush('games');
  gamesListRender();
}
function gamesListRender() {
  const sticks = gmSvg(
    '0 0 120 72',
    [0, 1, 2, 3, 4]
      .map(
        (k) =>
          '<path d="M' + (31 + k * 15) + ' 10L' + (27 + k * 15) + ' 52" stroke="#d29a4a" stroke-width="3.5" stroke-linecap="round"/>' +
          '<path d="M' + (31 + k * 15) + ' 10l-.4 4M' + (27 + k * 15) + ' 52l.4-4" stroke="#9c6a22" stroke-width="3.5" stroke-linecap="round"/>',
      )
      .join('') +
      '<text x="60" y="66" font-size="8.5" font-weight="700" class="gd-muted" text-anchor="middle">You start with 5</text>',
    'gm-sticks',
  );
  gmShow(
    '<div class="panel gm">' +
      '<div class="gm-head"><button type="button" class="gm-backbtn" onclick="bhBack()" aria-label="' +
      (backLbl('') ? 'Back to ' + backLbl('') : 'Back') +
      '">' + ic('back') + '</button>' +
      '<h2>Games at the Hơi</h2></div>' +
      '<p class="gm-sub">Table games for the whole table, whether you’re on beer, trà đá or Coke.</p>' +
      '<section class="gm-box">' +
      '<h3>How scoring works</h3>' +
      '<div class="gm-box-row">' + sticks +
      '<ul><li><b>Lose a round:</b> one to the middle</li><li><b>Win:</b> take one</li><li><b>Run out:</b> do a forfeit</li></ul></div>' +
      '<p>Every bia hơi table has a pot of toothpicks. Peanuts work too, if you don’t mind them getting eaten.</p>' +
      '<button type="button" class="gm-link" onclick="openForfeit()">' + ic('games') + ' See the forfeits</button>' +
      '</section>' +
      GAMES.map(
        (g, k) =>
          '<button type="button" class="gm-card" onclick="openGame(' + k + ')">' +
          '<span class="gm-thumb">' + gmArt(g.id) + '</span>' +
          '<span class="gm-card-txt"><span class="gm-card-t">' + g.name + '</span>' +
          '<span class="gm-card-d">' + g.blurb + '</span>' +
          gmChips(g.chips.slice(0, 2), 'span') +
          '</span></button>',
      ).join('') +
      '<p class="gm-pace">Bia hơi is light and goes down fast. Pace yourselves, and order trà đá alongside.</p>' +
      '</div>',
  );
}
function openGame(i) {
  const g = GAMES[i];
  if (!g) return;
  navPush('game:' + i);
  gmShow(
    '<div class="panel gm">' +
      '<div class="gm-head"><button type="button" class="gm-backbtn" onclick="bhBack()" aria-label="Back to Games">' + ic('back') + '</button>' +
      '<h2>' + g.name + '</h2></div>' +
      '<div class="gm-hero">' + gmArt(g.id) + '</div>' +
      gmChips(g.chips) +
      '<p class="gm-intro">' + g.intro + '</p>' +
      g.body() +
      '<button type="button" class="btn-gold gm-cta" onclick="openForfeit()">Who’s out? Pick a forfeit</button>' +
      '</div>',
  );
}
// ── The forfeit sheet: deals one at random. "Rate it now" only shows when it can
// open a spot to rate; "Pick the next spot" opens Random.
function forfeitRateSpot() {
  if (!cur) return null;
  const ok = (s) => s && s.status !== 'perm_closed';
  // Where you are (Near me), within check-in distance of a spot.
  if (window._me) {
    let best = null;
    let bestD = 0.25;
    spots.forEach((s) => {
      if (!ok(s)) return;
      const d = dist(window._me[0], window._me[1], s.lat, s.lng);
      if (d <= bestD) {
        best = s;
        bestD = d;
      }
    });
    if (best) return best;
  }
  // Else the spot you checked in at most recently, in the last few hours.
  const ids = Object.keys(_myCheckins || {})
    .filter((id) => checkedInRecently(id) && ok(byId(id)))
    .sort((a, b) => Date.parse(_myCheckins[b]) - Date.parse(_myCheckins[a]));
  return ids.length ? byId(ids[0]) : null;
}
function openForfeit() {
  window._ffIdx = Math.floor(Math.random() * FORFEITS.length);
  modal('<div id="ffBody"></div>');
  const m = document.getElementById('modal');
  if (m) m.classList.add('as-sheet');
  ffRender(false);
}
function ffRender(swap) {
  const el = document.getElementById('ffBody');
  if (!el) return;
  const i = window._ffIdx;
  const f = FORFEITS[i];
  let primary = '<button type="button" class="btn-gold" onclick="bhBack()">Done</button>';
  if (f.act === 'rate') {
    const s = forfeitRateSpot();
    if (s)
      primary =
        '<button type="button" class="btn-gold" onclick="forfeitRate(\'' + esc(s.id) + '\')">Rate it now</button>';
  } else if (f.act === 'random') {
    primary =
      '<button type="button" class="btn-gold" onclick="modalGo(surpriseSpot)">Pick the next spot</button>';
  }
  el.innerHTML =
    '<div class="ff-grab" aria-hidden="true"></div>' +
    '<h2 class="ff-title">Out of toothpicks</h2>' +
    '<div class="ff-card' + (swap ? ' ff-in' : '') + '" aria-live="polite">' +
    '<div class="ff-kick">' + ic('games') + ' Your forfeit</div>' +
    '<p class="ff-text">' + f.t + '</p>' +
    '<div class="ff-btns">' + primary +
    '<button type="button" class="ff-deal" onclick="ffDeal()">Deal another</button></div>' +
    '</div>' +
    '<div class="ff-or">Or pick one yourself</div>' +
    '<div class="ff-list">' +
    FORFEITS.map((x, k) =>
      k === i
        ? ''
        : '<button type="button" class="ff-row" onclick="ffPick(' + k + ')">' + ic(x.i) + '<span>' + x.t + '</span></button>',
    ).join('') +
    '</div>';
}
function ffDeal() {
  let n = window._ffIdx;
  while (n === window._ffIdx) n = Math.floor(Math.random() * FORFEITS.length);
  window._ffIdx = n;
  ffRender(true);
}
function ffPick(k) {
  window._ffIdx = k;
  ffRender(true);
  const m = document.querySelector('#modal .modal');
  if (m) m.scrollTop = 0;
}
function forfeitRate(id) {
  modalGo(() => {
    const s = byId(id);
    if (!s) return;
    if (typeof map !== 'undefined' && map && map.setView) map.setView([s.lat, s.lng], 16);
    Promise.resolve(showDetail(id)).then(() => openRate(id));
  });
}
/* ── Invite friends (the menu item) ──
   Signed in: the Invite friends page (showInvite), with your own invite link
   (bachoi.app/?ref=YOURCODE) as a QR code, Share and Copy link, so friends who
   join from it count as your invites. Signed out: this plain share card. */
function inviteUrl(code) {
  return 'https://bachoi.app/?ref=' + encodeURIComponent(code);
}
function plainShareUrl() {
  return location.origin + location.pathname;
}
function inviteFriends() {
  if (cur) showInvite();
  else openShare();
}
function openShare() {
  if (cur) return showInvite();
  const nativeBtn = navigator.share
    ? `<button class="btn-gold" style="width:100%;margin-top:12px" onclick="nativeShare()">Share via…</button>`
    : '';
  modal(`<h2 style="margin:0 0 6px">${ic('invite-full')} Invite friends</h2>
    <p style="font-size:13px;color:var(--muted);margin:0 0 12px">Show this QR for someone to scan, or copy the link.</p>
    <div id="qrBox" style="display:flex;justify-content:center;min-height:170px;align-items:center"></div>
    ${nativeBtn}
    <button class="btn-line" style="width:100%;margin-top:6px" onclick="copyShareLink()">Copy link</button>
    <button class="btn-line" style="width:100%;margin-top:6px" onclick="closeModal()">Close</button>`);
  renderShareQR();
}
// Sharing your invite link counts toward the "Share your invite link" step.
function markInviteShared() {
  if (lsGet('bhInviteShared')) return;
  lsSet('bhInviteShared', '1');
  checkBadges();
}
function nativeShare() {
  if (navigator.share)
    navigator
      .share({ title: 'Bác Hơi', text: 'Find the best bia hơi in Vietnam 🍺', url: plainShareUrl() })
      .catch(function () {});
}
function renderShareQR() {
  const box = document.getElementById('qrBox');
  if (box) renderQR(box, plainShareUrl());
}
// A QR code for url in box (Invite friends, and Install on a computer).
function renderQR(box, url) {
  const go = () => {
    box.innerHTML = '';
    try {
      new QRCode(box, {
        text: url,
        width: 170,
        height: 170,
        colorDark: '#1f1a12',
        colorLight: '#ffffff',
      });
    } catch (e) {
      box.innerHTML = '<a href="' + esc(url) + '" style="word-break:break-all">' + esc(url) + '</a>';
    }
  };
  if (window.QRCode) {
    go();
    return;
  }
  box.innerHTML = '<span style="color:var(--muted);font-size:12px">Loading QR…</span>';
  const sc = document.createElement('script');
  sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
  sc.onload = go;
  sc.onerror = () => {
    box.innerHTML = '<a href="' + esc(url) + '" style="word-break:break-all">' + esc(url) + '</a>';
  };
  document.head.appendChild(sc);
}
function copyShareLink() {
  const url = plainShareUrl();
  if (navigator.clipboard && navigator.clipboard.writeText)
    navigator.clipboard.writeText(url).then(
      function () {
        showToast(ic('link') + ' Link copied!');
      },
      function () {
        showToast(url);
      },
    );
  else showToast(url);
}
/* ── TAB BAR (mobile): Latest · Saved · Add · Nearby · Search ──
   Tab icons stay full; the open tab shows by colour and its label. Nearby is the
   one toggle: its beer fills when Near me goes on and drains when it goes off. */
function setTabActive(tab) {
  document.querySelectorAll('.fi-btn').forEach((b) => {
    if (b.id === 'fi-near') return; // Nearby shows its own on/off state
    const on = !!tab && b.id === 'fi-' + tab;
    b.classList.toggle('fi-active', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (tab !== 'search') {
    const sb = document.getElementById('sidebar');
    if (sb) sb.classList.remove('search-mode');
  }
}
function fiNav(tab) {
  if (tab === 'near') {
    nearMe();
    return;
  }
  if (tab === 'saved' && !cur) {
    showSaved(); // asks them to sign in
    return;
  }
  setTabActive(tab);
  if (tab === 'new') {
    markLatestSeen();
    navPush('new');
    openSidebar();
    showWhatsNew();
  } else if (tab === 'search') {
    openSearchTab();
  } else if (tab === 'saved') {
    showSaved();
  }
}
// Drops the history entry a view pushed, when it closes some other way than Back.
function navDrop(sig) {
  if (_navSig !== sig || !_navStack.length) return;
  navTrim(1);
}

/* The bar shrinks to an icons-only pill while the map is dragged or a list
   scrolls, and comes back about a second after. A tap that lands just as a drag
   or scroll ends is ignored, so a tab doesn't open by accident. */
const FI_REST_MS = 1000;
const FI_TAP_GUARD_MS = 350;
function fiBusy(e) {
  // A scroll the app made itself (opening a sheet at the top) isn't someone scrolling.
  if (e && e.type === 'scroll' && Date.now() < (window._fiQuietUntil || 0)) return;
  window._fiMoveAt = Date.now();
  const isl = document.getElementById('floatingIsland');
  if (!isl) return;
  isl.classList.add('fi-mini');
  clearTimeout(window._fiRestT);
  window._fiRestT = setTimeout(() => isl.classList.remove('fi-mini'), FI_REST_MS);
}
(function () {
  map.on('dragstart drag dragend', fiBusy);
  document.addEventListener(
    'scroll',
    (e) => {
      const t = e.target;
      if (t && t.closest && t.closest('#sidebar')) fiBusy(e);
    },
    true,
  );
  const isl = document.getElementById('floatingIsland');
  if (isl)
    isl.addEventListener(
      'click',
      (e) => {
        if (Date.now() - (window._fiMoveAt || 0) < FI_TAP_GUARD_MS) {
          e.stopPropagation();
          e.preventDefault();
        }
      },
      true,
    );
})();

/* A dot on Latest when someone else has added something since you last looked.
   The time you last looked stays on this device. */
function latestActivityTime() {
  const me = cur && cur.id;
  const t = (x) => (x ? new Date(x).getTime() || 0 : 0);
  let max = 0;
  spots.forEach((s) => {
    if (s.createdBy !== me) max = Math.max(max, t(s.createdAt));
    (s.reviews || []).forEach((r) => {
      if (r.userId !== me) max = Math.max(max, t(r.createdAt || r.when));
    });
    allPhotos(s).forEach((p) => {
      if (p && p.uploaded_by !== me) max = Math.max(max, t(p.created_at));
    });
  });
  return Math.min(max, Date.now());
}
function updateLatestDot() {
  const dot = document.getElementById('fiLatestDot');
  if (!dot || !spots.length) return;
  let seen = 0;
  try {
    seen = +localStorage.getItem('bhLatestSeen') || 0;
  } catch (e) {}
  const t = latestActivityTime();
  if (!seen) {
    // First visit: everything is new, so start counting from now.
    try {
      localStorage.setItem('bhLatestSeen', String(Date.now()));
    } catch (e) {}
    dot.hidden = true;
    return;
  }
  dot.hidden = !(t > seen);
}
function markLatestSeen() {
  try {
    localStorage.setItem('bhLatestSeen', String(Date.now()));
  } catch (e) {}
  const dot = document.getElementById('fiLatestDot');
  if (dot) dot.hidden = true;
}

/* ── SEARCH TAB ──
   Opens the list with the keyboard up, quick chips and recent searches. Typing
   shows spot results (the forgiving matcher), then up to 3 Places from Photon,
   the same lookup as "Where is it?" in the add-a-spot form. Tapping a place moves
   the map there and lists the nearest spots. */
const RECENT_KEY = 'bhRecentSearches';
const RECENT_MAX = 5;
function openSearchTab() {
  const sb = document.getElementById('sidebar');
  sb.classList.add('search-mode');
  setTabActive('search');
  navPush('search');
  openSidebar();
  sb.scrollTop = 0;
  renderList();
  // Focus straight away (not after a delay) so phones raise the keyboard.
  const box = document.getElementById('searchBox');
  if (box) {
    box.placeholder = 'Search or paste a map link';
    try {
      box.focus({ preventScroll: true });
    } catch (e) {
      box.focus();
    }
  }
}
// Older code paths (and the desktop) still call this.
function openExplore() {
  if (isCompactLayout()) return openSearchTab();
  navPush('list');
  openSidebar();
  renderList();
  const s = document.getElementById('searchBox');
  if (s) s.focus();
}
function searchCancel() {
  const box = document.getElementById('searchBox');
  if (box) {
    box.value = '';
    box.blur();
  }
  const clr = document.getElementById('searchClear');
  if (clr) clr.classList.remove('show');
  placesReset();
  _sl = null;
  msSync();
  closeSidebar();
  navDrop('search');
  renderList();
}
function searchQuery() {
  return ((document.getElementById('searchBox') || {}).value || '').trim();
}
function searchModeOn() {
  const sb = document.getElementById('sidebar');
  return !!sb && sb.classList.contains('search-mode') && isPhoneLayout();
}
function recentSearches() {
  try {
    const a = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(a)
      ? a.filter((x) => typeof x === 'string' && !/https?:\/\//i.test(x)).slice(0, RECENT_MAX)
      : [];
  } catch (e) {
    return [];
  }
}
function addRecentSearch(q) {
  q = String(q || '').trim();
  if (hasMapLink(q) || /https?:\/\//i.test(q)) return; // links are never kept
  q = q.slice(0, 60);
  if (q.length < 2) return;
  const k = searchFold(q);
  const list = [q].concat(recentSearches().filter((x) => searchFold(x) !== k)).slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch (e) {}
}
function clearRecentSearches() {
  try {
    localStorage.removeItem(RECENT_KEY);
  } catch (e) {}
  renderList();
}
function useRecent(i) {
  const q = recentSearches()[i];
  const box = document.getElementById('searchBox');
  if (!q || !box) return;
  box.value = q;
  onSearch();
}
// Quick chips switch the matching filter on and off.
function searchChip(kind) {
  const el = (id) => document.getElementById(id);
  if (kind === 'open') el('fOpen').checked = !el('fOpen').checked;
  else if (kind === 'top') el('fRating').value = +el('fRating').value >= 4 ? '0' : '4';
  else if (kind === 'cheap')
    el('fPrice').value = +el('fPrice').value === 15000 ? '0' : '15000';
  saveFilters();
  renderList();
}
function searchExtrasHTML(q) {
  const el = (id) => document.getElementById(id) || {};
  const n = activeFilterNames().length;
  const chip = (kind, label, on) =>
    `<button type="button" class="sx-chip${on ? ' on' : ''}" aria-pressed="${on}" onclick="searchChip('${kind}')">${label}</button>`;
  let h =
    '<div class="sx-chips">' +
    chip('open', ic('opennow') + ' Open now', !!el('fOpen').checked) +
    chip('top', ic('glass') + ' Top rated', +el('fRating').value >= 4) +
    chip('cheap', 'Under 15k', +el('fPrice').value === 15000) +
    `<button type="button" class="sx-chip${n ? ' on' : ''}" onclick="toggleFilters()">${ic(n ? 'filters-full' : 'filters')} Filters${n ? ' · ' + n : ''}</button>` +
    '</div>';
  const rec = recentSearches();
  if (!q && rec.length)
    h +=
      '<div class="sx-sec"><span>Recent</span><button type="button" class="sx-clear" onclick="clearRecentSearches()">Clear</button></div><div class="sx-recent">' +
      rec
        .map(
          (r, i) =>
            `<button type="button" class="sx-chip sx-rec" onclick="useRecent(${i})">${ic('hours')} ${esc(r)}</button>`,
        )
        .join('') +
      '</div>';
  return h;
}
function searchKey(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const q = searchQuery();
  if (!q) return;
  if (searchLinkQ()) {
    if (_sl && _sl.q === q && _sl.state === 'net') searchLinkRetry();
    e.target.blur();
    return;
  }
  addRecentSearch(q);
  // Photon found nothing: one wider search, only on Enter (Nominatim's rules).
  if (_places.q === q && _places.state === 'none' && !_places.wide) placesWide(q);
  e.target.blur(); // puts the keyboard away so the results show
}
// Remember a search when someone opens one of its results.
document.getElementById('sidebarBody').addEventListener(
  'click',
  (e) => {
    if (searchModeOn() && searchQuery() && e.target.closest && e.target.closest('.list-item'))
      addRecentSearch(searchQuery());
  },
  true,
);

/* ── SEARCH: A MAP LINK ──
   A map link in the box (alone, or with the name and address Google Maps shares
   with it) isn't searched as words: it opens like Share to Bác Hơi (linkPlace,
   then shareFound): the spot if it's on the map, Add a spot if not; with only a
   name and address, "Is it one of these?" first. The box empties once the place
   opens. Changing or
   clearing the box, Cancel, or leaving the list drops an answer still on its way;
   coming back to a link still in the box opens it again. */
function searchLinkQ() {
  const q = searchQuery();
  return q && hasMapLink(q) ? q : '';
}
function searchLinkOnScreen() {
  const sb = document.getElementById('sidebar');
  if (msOn()) return true; // Search on the map (the panel is hidden)
  return listShowing() && (!isPhoneLayout() || (!!sb && sb.classList.contains('open')));
}
// The link's state changed: the panel's list and Search on the map show it.
function searchLinkRepaint() {
  if (listShowing()) renderListBody();
  msRefresh();
}
// Draws the link's state in place of the list; false when the box holds no link.
function searchLinkPaint() {
  const q = searchLinkQ();
  if (!q) return false;
  const sb = document.getElementById('sidebar');
  if (!_sl || _sl.q !== q) {
    if (isPhoneLayout() && !(sb && sb.classList.contains('open'))) return false;
    searchLinkGo(q);
  }
  showResultBar(0, 0);
  const body = document.getElementById('sidebarBody');
  body.innerHTML =
    '<div class="sl-note" role="status">' +
    (_sl.state === 'opening'
      ? ic('wait', 'ic-spin') + ' <span>' + LINK_OPENING + '</span>'
      : '<span>' + esc(_sl.state === 'net' ? LINK_NET_MSG : LINK_NONE_MSG) + '</span>' +
        (_sl.state === 'net'
          ? '<button type="button" class="btn-line btn-sm" onclick="searchLinkRetry()">Try again</button>'
          : '') +
        (_sl.pl
          ? '<button type="button" class="btn-line btn-sm" onclick="searchLinkDrop()">Drop a pin myself</button>'
          : '')) +
    '</div>';
  return true;
}
async function searchLinkGo(q) {
  const seq = ++_slSeq;
  _sl = { q, state: 'opening', seq };
  const mine = () => !!_sl && _sl.seq === seq;
  const still = () => mine() && searchQuery() === q && searchLinkOnScreen();
  const haveSpots = await spotsReady; // pasted during start-up: wait for the spots
  if (!still()) {
    if (mine()) _sl = null;
    return;
  }
  // The spots never came: without them a spot already on the map can't be found.
  if (!haveSpots) {
    _sl.state = 'net';
    searchLinkRepaint();
    return;
  }
  const r = await linkPlace({ title: '', text: q, url: '' }, still);
  if (!r || !still()) {
    if (mine()) _sl = null; // the box changed or the list went: drop it, start again if it comes back
    return;
  }
  if (r.fail) {
    _sl.state = r.fail === 'net' ? 'net' : 'none';
    searchLinkRepaint();
    return;
  }
  // Found: empty the box (no link kept anywhere) just before the place opens.
  // A link with no position may still look up its address (shareFound).
  const res = await shareFound({ title: '', text: q, url: '', t: Date.now() }, r, still, searchLinkDone);
  if (res === null || (res && !still())) {
    if (mine()) _sl = null;
    return;
  }
  if (res) {
    _sl.state = res.fail === 'net' ? 'net' : 'none';
    _sl.pl = res.pl; // for "Drop a pin myself"
    searchLinkRepaint();
  }
}
function searchLinkDone() {
  _sl = null;
  const box = document.getElementById('searchBox');
  if (box) {
    box.value = '';
    box.blur();
  }
  const clr = document.getElementById('searchClear');
  if (clr) clr.classList.remove('show');
  msSync();
  searchLinkRepaint();
}
// The link's address couldn't be found: Add a spot with its name and address.
function searchLinkDrop() {
  const pl = _sl && _sl.pl;
  if (!pl) return;
  searchLinkDone();
  shareDropPin(pl);
}
function searchLinkRetry() {
  const q = searchLinkQ();
  if (!q) return;
  _sl = null;
  searchLinkRepaint();
}
/* Places: Photon as you type (300 ms after typing stops, from 3 characters, older
   requests cancelled, results cached), biased to the map, or Hanoi when the map
   is elsewhere. Nominatim only on Enter when Photon finds nothing. */
const PLACES_MAX = 3;
const HANOI_CENTER = { lat: 21.0285, lng: 105.8542 };
let _places = { q: '', items: [], state: '', wide: false },
  _placesTimer = null,
  _placesCtl = null;
function placesBias() {
  const c = map.getCenter();
  return inVietnam(c.lat, c.lng) ? c : HANOI_CENTER;
}
function placesSchedule(q) {
  clearTimeout(_placesTimer);
  if (_placesCtl) _placesCtl.abort();
  if (!(searchModeOn() || msOn()) || q.length < 3 || /^https?:\/\//i.test(q) || hasMapLink(q)) {
    _places = { q: '', items: [], state: '', wide: false };
    placesPaint();
    return;
  }
  if (_places.q !== q) placesPaint(); // clears the old query's places while typing
  _placesTimer = setTimeout(() => placesLookup(q), 300);
}
async function placesLookup(q) {
  if (!navigator.onLine) return placesSet(q, [], 'offline');
  _placesCtl = new AbortController();
  try {
    const found = await photonPlaces(q, placesBias(), _placesCtl.signal);
    if (searchQuery() !== q) return;
    const items = await placesKeep(found);
    if (searchQuery() !== q) return;
    placesSet(q, items.slice(0, PLACES_MAX), items.length ? 'ok' : 'none');
  } catch (e) {
    if (e.name === 'AbortError') return;
    placesSet(q, [], 'error');
  }
}
async function placesWide(q) {
  _places.wide = true;
  placesSet(q, [], 'wide');
  try {
    const found = await nominatimPlaces(q, placesBias());
    if (searchQuery() !== q) return;
    const items = await placesKeep(found);
    if (searchQuery() !== q) return;
    placesSet(q, items.slice(0, PLACES_MAX), items.length ? 'ok' : 'none');
  } catch (e) {
    placesSet(q, [], 'error');
  }
}
/* Bars and cafes from the map data that are already on Bác Hơi are left out:
   a spot of ours within about 50 m, or one "Is it one of these?" would offer
   for the name and address (spotMatches). A name of only general words
   ("Bia Hơi") can't be told apart, so one of ours within 100 m, or on the same
   street within 1 km, counts too. Without our spots (start-up failed) none are
   listed: when it isn't clear, leave it out rather than list a duplicate. */
async function placesKeep(items) {
  if (!items.some((it) => it.venue)) return items;
  const have = await spotsReady;
  return items.filter((it) => !it.venue || (have && !venueKnown(it)));
}
function venueAddr(it) {
  return [[it.hn, it.road].filter(Boolean).join(' '), it.area, it.city].filter(Boolean).join(', ');
}
function venueKnown(it) {
  const live = spots.filter((s) => s.status !== 'perm_closed');
  const km = (s) => dist(it.lat, it.lng, s.lat, s.lng);
  if (live.some((s) => km(s) <= 0.05)) return true;
  const name = it.nm || it.title;
  if (spotMatches({ name, addr: venueAddr(it) }).length) return true;
  if (nameCore(name).length) return false;
  const key = it.road ? streetKey(it.road) : '';
  return live.some(
    (s) => km(s) <= 0.1 || (!!key && km(s) <= 1 && (' ' + searchFold(s.address || '') + ' ').includes(' ' + key + ' ')),
  );
}
function placesSet(q, items, state) {
  const wide = _places.q === q && _places.wide;
  _places = { q, items, state, wide };
  placesPaint();
}
function placesReset() {
  clearTimeout(_placesTimer);
  if (_placesCtl) _placesCtl.abort();
  _places = { q: '', items: [], state: '', wide: false };
}
function placesPaint() {
  const el = document.getElementById('placesSec');
  if (el) el.innerHTML = placesHTML();
  msRefresh();
}
function placesHTML() {
  const q = searchQuery();
  if (!searchModeOn() || !q || _places.q !== q || !_places.state) return '';
  const head = '<div class="sx-sec"><span>Places</span></div>';
  const note = (t) => head + '<div class="places-note">' + t + '</div>';
  if (_places.state === 'offline') return note('Place search needs an internet connection.');
  if (_places.state === 'error') return note("Place search isn't working right now.");
  if (_places.state === 'wide') return note('Searching more widely…');
  if (_places.state === 'none')
    return note(_places.wide ? 'No places found.' : 'No places found. Press Enter to search more widely.');
  const row = (it, i) =>
    it.venue
      ? `<button type="button" class="place-row" onclick="venuePick(${i})"><span class="place-ic">${ic('addspot')}</span><span class="place-txt"><b>${esc(it.title)}</b>${it.sub ? `<span>${esc(it.sub)}</span>` : ''}</span><span class="place-side">Add it</span></button>`
      : `<button type="button" class="place-row" onclick="placePick(${i})"><span class="place-ic">${ic('pin')}</span><span class="place-txt"><b>${esc(it.title)}</b>${it.sub ? `<span>${esc(it.sub)}</span>` : ''}</span></button>`;
  const all = _places.items.map(row);
  const plain = all.filter((h, i) => !_places.items[i].venue);
  const venues = all.filter((h, i) => _places.items[i].venue);
  return (
    (plain.length ? head + plain.join('') : '') +
    (venues.length ? '<div class="sx-sec"><span>Not on Bác Hơi yet</span></div>' + venues.join('') : '') +
    '<div class="places-credit">© OpenStreetMap contributors</div>'
  );
}
function placePick(i) {
  const it = _places.items[i];
  if (!it) return;
  addRecentSearch(searchQuery());
  const box = document.getElementById('searchBox');
  if (box) {
    box.value = '';
    box.blur();
  }
  const clr = document.getElementById('searchClear');
  if (clr) clr.classList.remove('show');
  placesReset();
  npClear();
  window._placeOrigin = { lat: it.lat, lng: it.lng, title: it.title };
  msSync(); // the map's Search box shows the place, with its x
  if (window._placeMarker) window._placeMarker.remove();
  window._placeMarker = L.marker([it.lat, it.lng], {
    icon: L.divIcon({
      className: 'place-pin',
      html: '<span>' + ic('pin-full') + '</span>',
      iconSize: [34, 34],
      iconAnchor: [17, 32],
    }),
    keyboard: false,
    interactive: false,
  }).addTo(map);
  // Move there, then keep the place in the strip of map above the list.
  const z = Math.max(map.getZoom(), 16);
  map.setView([it.lat, it.lng], z, { animate: !motionReduced() });
  setTimeout(() => {
    if (!window._placeOrigin) return;
    const pt = map.latLngToContainerPoint([it.lat, it.lng]);
    const ty = isPhoneLayout() ? window.innerHeight * 0.14 : pt.y;
    if (Math.abs(pt.y - ty) > 20) map.panBy([0, pt.y - ty], { animate: !motionReduced(), duration: 0.3 });
  }, motionReduced() ? 0 : 300);
  renderList();
  const sc = document.getElementById('sidebar');
  if (sc) sc.scrollTop = 0;
}
// The picked place goes: its pin, "Nearest to" in the panel and its name in the
// map's Search box, together. The map stays where it is.
function placeClear(noRender) {
  if (!window._placeOrigin && !window._placeMarker) return;
  window._placeOrigin = null;
  if (window._placeMarker) {
    window._placeMarker.remove();
    window._placeMarker = null;
  }
  msSync();
  if (!noRender) renderList();
}

/* ── NOT ON BÁC HƠI YET ──
   A bar or cafe from the map data (OpenStreetMap) that isn't on Bác Hơi. Picked
   in Search, the map moves there with a pin, and one small card at the bottom
   of the map says so, with "Add it" and an x. Card and pin always go together
   (both hide while a pin is being placed: CSS). The data can be out of date, so
   nothing here says the place is open or worth a visit. */
let _np = null;
function venuePick(i, keys) {
  const it = _places.items[i];
  if (!it || !it.venue) return;
  addRecentSearch(searchQuery());
  const box = document.getElementById('searchBox');
  if (box) {
    box.value = '';
    box.blur();
  }
  const clr = document.getElementById('searchClear');
  if (clr) clr.classList.remove('show');
  placesReset();
  placeClear(true);
  msSync();
  // Phones: the Search sheet closes, so the map, the pin and the card show.
  if (isPhoneLayout() && document.getElementById('sidebar').classList.contains('open')) {
    closeSidebar();
    navDrop('search');
  }
  renderList();
  npShow(it);
  if (keys) {
    const add = document.querySelector('#npCard .np-add');
    if (add) add.focus({ preventScroll: true });
  }
}
function npShow(it) {
  npClear();
  const marker = L.marker([it.lat, it.lng], {
    icon: L.divIcon({
      className: 'place-pin np-pin',
      html: '<span>' + ic('pin-full') + '</span>',
      iconSize: [34, 34],
      iconAnchor: [17, 32],
    }),
    keyboard: false,
    interactive: false,
  }).addTo(map);
  _np = { it, marker };
  const card = document.getElementById('npCard');
  if (card) {
    card.innerHTML =
      `<span class="place-ic">${ic('addspot')}</span>` +
      `<span class="np-txt"><b id="npName">${esc(it.title)}</b><span id="npNote">This isn't on Bác Hơi yet.</span></span>` +
      '<button type="button" class="btn-gold np-add" onclick="npAdd()">Add it</button>' +
      `<button type="button" class="np-x" onclick="npClear(true)" aria-label="Remove ${esc(it.title)} from the map">${ic('close')}</button>`;
    card.hidden = false;
  }
  map.setView([it.lat, it.lng], Math.max(map.getZoom(), 17), { animate: !motionReduced() });
}
function npClear(back) {
  if (!_np) return;
  _np.marker.remove();
  _np = null;
  const card = document.getElementById('npCard');
  if (card) {
    card.hidden = true;
    card.innerHTML = '';
  }
  // The x was pressed: the keyboard goes back to the map's Search box.
  const box = document.getElementById('msBox');
  if (back && box && msOn()) box.focus();
}
function npKey(e) {
  if (e.key !== 'Escape') return;
  e.preventDefault();
  e.stopPropagation();
  npClear(true);
}
// Add a spot with the pin, name and address filled in, as for a map link
// (signed out: "Add this place to Bác Hơi?", kept through signing in).
function npAdd() {
  if (!_np) return;
  const it = _np.it;
  shareGo({
    title: '',
    text: '',
    url: '',
    t: Date.now(),
    lat: it.lat,
    lng: it.lng,
    name: it.nm || it.title,
    addr: viAddress({ road: it.road, suburb: it.area, city: it.city }),
    checked: true, // already checked against our spots (venueKnown)
    from: 'map',
  });
}

/* ── SEARCH ON THE MAP (desktop, side panel hidden) ──
   With the panel hidden, a Search box and Near me sit at the top left of the
   map, next to the zoom buttons; with it shown they go (the same two are at
   the top of the panel). The box is a mirror of the panel's #searchBox: typing
   here fills that box and runs its search (onSearch, visibleSpots, listOrder,
   the Places lookup and the map-link code), so both always hold the same words.
   Results drop down: up to 5 spots, up to 3 places, then "Open the full list".
   A spot opens the panel on it; a place moves the map and the panel stays
   closed. A picked place then shows in the box (the panel's "Nearest to"),
   and the box's x or Escape removes it. Hidden while a pin is being placed (CSS). */
const MS_SPOTS = 5;
let _msOpen = false,
  _msItems = [],
  _msActive = -1,
  _msPaintT = null,
  _msLiveT = null;
function msOn() {
  return !isPhoneLayout() && document.documentElement.classList.contains('side-hidden');
}
// The panel's box changed (typed there, cleared, a place or link opened): copy it.
// With nothing typed, a picked place shows by name (msPlaced), as "Nearest to"
// does in the panel. The text is copied exactly, spaces included (never val(),
// which trims): the box being typed in already holds it, so it's never
// rewritten under the cursor. Only the search itself ignores the spaces.
function msRaw() {
  return (document.getElementById('searchBox') || {}).value || '';
}
function msPlaced() {
  return !msRaw() && window._placeOrigin ? window._placeOrigin.title : '';
}
function msSync() {
  const box = document.getElementById('msBox');
  const q = msRaw();
  if (!box) return;
  const place = msPlaced();
  const v = q || place;
  if (box.value !== v) box.value = v;
  box.classList.toggle('ms-placed', !!place);
  const clr = document.getElementById('msClear');
  if (clr) {
    clr.hidden = !v;
    clr.setAttribute('aria-label', place ? 'Remove ' + place + ' from the map' : 'Clear search');
  }
  if (!q.trim()) msClose();
  else if (_msOpen) msPaintSoon();
}
function msInput() {
  const box = document.getElementById('msBox');
  const sb = document.getElementById('searchBox');
  if (!box || !sb) return;
  // Typing over a picked place replaces it (onSearch); emptying the box removes it.
  if (!box.value && msPlaced()) return placeClear();
  sb.value = box.value;
  onSearch();
  const clr = document.getElementById('msClear');
  if (clr) clr.hidden = !box.value;
  _msOpen = !!box.value.trim();
  _msActive = -1;
  if (_msOpen) msPaintSoon();
  else msClose();
}
function msFocus() {
  // A picked place is never searched again by itself: its name is selected, so
  // typing replaces it (a click on it selects it too: msMouseUp).
  if (msPlaced()) {
    const box = document.getElementById('msBox');
    if (box) box.select();
    return;
  }
  if (searchQuery() && !_msOpen) {
    _msOpen = true;
    msPaint();
  }
}
function msMouseUp(e) {
  if (!msPlaced()) return;
  e.preventDefault();
  e.target.select();
}
function msClear() {
  placeClear(); // the x on a picked place removes it; the map stays
  clearSearch();
  placesReset();
  _sl = null;
  msSync();
  const box = document.getElementById('msBox');
  if (box) box.focus();
}
function msClose() {
  _msOpen = false;
  _msItems = [];
  _msActive = -1;
  const drop = document.getElementById('msDrop');
  if (drop) {
    drop.hidden = true;
    drop.innerHTML = '';
  }
  const box = document.getElementById('msBox');
  if (box) {
    box.setAttribute('aria-expanded', 'false');
    box.removeAttribute('aria-activedescendant');
  }
}
function msPaintSoon() {
  clearTimeout(_msPaintT);
  _msPaintT = setTimeout(msPaint, 120);
}
// Places and the map link answer later: repaint if the results are showing.
function msRefresh() {
  if (_msOpen && msOn()) msPaint();
}
function msPaint() {
  clearTimeout(_msPaintT);
  const drop = document.getElementById('msDrop');
  const box = document.getElementById('msBox');
  const q = searchQuery();
  if (!drop || !box || !_msOpen || !q || !msOn()) return msClose();
  _msItems = [];
  let h = '';
  let say = '';
  if (searchLinkQ()) {
    // A map link opens the way it does in the panel (SEARCH: A MAP LINK).
    if (!_sl || _sl.q !== q) searchLinkGo(q);
    const st = _sl ? _sl.state : 'opening';
    h =
      '<div class="ms-note">' +
      (st === 'opening'
        ? ic('wait', 'ic-spin') + ' <span>' + LINK_OPENING + '</span>'
        : '<span>' + esc(st === 'net' ? LINK_NET_MSG : LINK_NONE_MSG) + '</span>' +
          '<span class="ms-note-btns">' +
          (st === 'net'
            ? '<button type="button" class="btn-line btn-sm" onclick="searchLinkRetry()">Try again</button>'
            : '') +
          (_sl && _sl.pl
            ? '<button type="button" class="btn-line btn-sm" onclick="searchLinkDrop()">Drop a pin myself</button>'
            : '') +
          '</span>') +
      '</div>';
    say = st === 'opening' ? LINK_OPENING : st === 'net' ? LINK_NET_MSG : LINK_NONE_MSG;
  } else {
    // The panel's own search and order, so the first rows match its list.
    if (!listShowing()) drawMarkers(); // the panel holds something else: keep the map in step
    const place = window._placeOrigin;
    const origin = place ? [place.lat, place.lng] : window._me || null;
    const found = listOrder(visibleSpots(), origin, place).list;
    const closest = !!(window._search && window._search.mode === 'closest');
    const spotsHere = found.slice(0, MS_SPOTS);
    const places = _places.q === q && _places.state === 'ok' ? _places.items : [];
    const placesWait = q.length >= 3 && (_places.q !== q || !_places.state || _places.state === 'wide');
    const plain = [],
      venues = [];
    places.forEach((it, i) => (it.venue ? venues : plain).push({ it, i }));
    spotsHere.forEach((s) => _msItems.push({ kind: 'spot', id: s.id }));
    plain.forEach((x) => _msItems.push({ kind: 'place', i: x.i }));
    venues.forEach((x) => _msItems.push({ kind: 'venue', i: x.i }));
    const row = (n, icon, title, sub, side) =>
      `<div class="ms-opt" role="option" id="msOpt${n}" aria-selected="false" data-i="${n}" onmousedown="event.preventDefault()" onclick="msPick(${n})">` +
      `<span class="ms-ic">${ic(icon)}</span><span class="ms-txt"><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</span>` +
      (side ? `<span class="ms-side">${side}</span>` : '') +
      '</div>';
    let n = 0;
    if (spotsHere.length) {
      h +=
        '<div role="group" aria-label="' + (closest ? 'Closest matches' : 'Spots') + '">' +
        (closest ? '<div class="ms-sec" aria-hidden="true">Closest matches</div>' : '') +
        spotsHere
          .map((s) =>
            row(
              n++,
              'pin',
              esc(spotTitle(s)),
              s.nickname ? 'Sign: ' + esc(s.name) : s.address ? esc(s.address) : '',
              esc(spotWhere(s)),
            ),
          )
          .join('') +
        '</div>';
    }
    if (plain.length) {
      h +=
        '<div role="group" aria-labelledby="msPlacesHd"><div class="ms-sec" id="msPlacesHd">Places on the map</div>' +
        plain.map(({ it }) => row(n++, 'pin', esc(it.title), it.sub ? esc(it.sub) : '', 'Move the map here')).join('') +
        '</div>';
    }
    if (venues.length) {
      h +=
        '<div role="group" aria-labelledby="msNewHd"><div class="ms-sec" id="msNewHd">Not on Bác Hơi yet</div>' +
        venues.map(({ it }) => row(n++, 'addspot', esc(it.title), it.sub ? esc(it.sub) : '', 'Add it')).join('') +
        '</div>';
    }
    if (n) {
      _msItems.push({ kind: 'all' });
      h +=
        `<div class="ms-opt ms-all" role="option" id="msOpt${n}" aria-selected="false" data-i="${n}" onmousedown="event.preventDefault()" onclick="msPick(${n})">Open the full list ${ic('next')}</div>`;
      say =
        [spotsHere.length && found.length + ' spot' + (found.length === 1 ? '' : 's'), places.length && places.length + ' place' + (places.length === 1 ? '' : 's')]
          .filter(Boolean)
          .join(' and ') + ' found. Use the arrow keys to choose.';
    } else if (placesWait) {
      h = '<div class="ms-note">' + ic('wait', 'ic-spin') + ' <span>Looking for places…</span></div>';
    } else {
      const wider = q.length >= 3 && _places.q === q && _places.state === 'none' && !_places.wide;
      say = wider ? 'No spots or places found. Press Enter to search more widely.' : q.length >= 3 ? 'No spots or places found.' : 'No spots found.';
      h = '<div class="ms-note"><span>' + say + '</span></div>';
    }
  }
  if (_msActive >= _msItems.length) _msActive = -1;
  drop.innerHTML = h;
  drop.hidden = false;
  box.setAttribute('aria-expanded', _msItems.length ? 'true' : 'false');
  msMark();
  // Read out once the results settle, not on every key.
  clearTimeout(_msLiveT);
  _msLiveT = setTimeout(() => {
    const live = document.getElementById('msLive');
    if (live && _msOpen && live.textContent !== say) live.textContent = say;
  }, 500);
}
function msMark() {
  const box = document.getElementById('msBox');
  document.querySelectorAll('#msDrop .ms-opt').forEach((el) => {
    const on = +el.dataset.i === _msActive;
    el.classList.toggle('on', on);
    el.setAttribute('aria-selected', on ? 'true' : 'false');
    if (on) el.scrollIntoView({ block: 'nearest' });
  });
  if (!box) return;
  if (_msActive >= 0) box.setAttribute('aria-activedescendant', 'msOpt' + _msActive);
  else box.removeAttribute('aria-activedescendant');
}
function msPick(n, keys) {
  const it = _msItems[n];
  if (!it) return;
  if (it.kind === 'spot') {
    msClose();
    showDetail(it.id); // opens the panel on the spot
  } else if (it.kind === 'place') {
    msClose();
    placePick(it.i); // moves the map; the panel stays closed
    // The box now shows the place: selected, so typing replaces it.
    const box = document.getElementById('msBox');
    if (box && document.activeElement === box) box.select();
  } else if (it.kind === 'venue') {
    msClose();
    venuePick(it.i, keys); // the map moves there with its card
  } else {
    msClose();
    openExplore(); // the panel, with the same words searched
  }
}
function msKey(e) {
  const k = e.key;
  if (k === 'Escape') {
    if (_msOpen) {
      e.preventDefault();
      e.stopPropagation();
      msClose();
    } else if (msPlaced()) {
      // Results closed: Escape removes a picked place, as the x does.
      e.preventDefault();
      e.stopPropagation();
      placeClear();
    }
    return;
  }
  if (k === 'ArrowDown' || k === 'ArrowUp') {
    e.preventDefault();
    if (!_msOpen && searchQuery()) {
      _msOpen = true;
      msPaint();
    }
    const n = _msItems.length;
    if (!n) return;
    _msActive = k === 'ArrowDown' ? (_msActive + 1) % n : _msActive <= 0 ? n - 1 : _msActive - 1;
    msMark();
    return;
  }
  if (k !== 'Enter') return;
  e.preventDefault();
  const q = searchQuery();
  if (!q) return;
  if (_msOpen && _msActive >= 0) return msPick(_msActive, true);
  if (searchLinkQ()) {
    if (_sl && _sl.q === q && _sl.state === 'net') searchLinkRetry();
    return;
  }
  // Nothing picked: the full list when something was found, else (as in the
  // panel) one wider place search.
  if (_msItems.length) return msPick(_msItems.length - 1);
  if (_places.q === q && _places.state === 'none' && !_places.wide) {
    _msOpen = true;
    placesWide(q);
  }
}
// Near me on the map: the same Near me as the panel's (nearUI keeps it in step).
function msNearPaint(state) {
  const off = document.getElementById('msNearBtn');
  const on = document.getElementById('msNearOn');
  if (!off || !on) return;
  const act = document.activeElement;
  const isOn = state === 'on';
  // The keyboard was on the half that's about to hide.
  const had = !!act && (isOn ? off.contains(act) : on.contains(act));
  off.hidden = isOn;
  on.hidden = !isOn;
  off.innerHTML =
    state === 'locating' ? ic('wait', 'ic-spin') + ' <span>Locating…</span>' : ic('nearme') + ' <span>Near me</span>';
  off.setAttribute('aria-busy', state === 'locating' ? 'true' : 'false');
  const sel = document.getElementById('msNearSel');
  if (sel) sel.value = String(nearRadius());
  const lbl = document.getElementById('msNearLbl');
  if (lbl) lbl.textContent = 'Within ' + radiusLabel(nearRadius());
  // Keep the keyboard where it was when the button swaps.
  if (had && (isOn ? !on.hidden : !off.hidden)) (isOn ? sel : off).focus();
}
// A click anywhere else (the map too) closes the results; so does leaving the box.
document.addEventListener('pointerdown', (e) => {
  const bar = document.getElementById('msBar');
  if (_msOpen && bar && !bar.contains(e.target)) msClose();
});
document.addEventListener('focusin', (e) => {
  const bar = document.getElementById('msBar');
  if (_msOpen && bar && !bar.contains(e.target)) msClose();
});

/* ── SAVE: the spot flies along an arc to the Saved tab ──
   Arcs are used only here. On the spot page the bar is hidden, so it rises
   briefly to catch the spot. No motion with Animations off. */
function saveFly(fromEl) {
  if (!fromEl || motionReduced() || !isCompactLayout() || !Element.prototype.animate) return;
  const isl = document.getElementById('floatingIsland');
  const tab = document.getElementById('fi-saved');
  if (!isl || !tab) return;
  const wasHidden = getComputedStyle(isl).display === 'none';
  if (wasHidden) {
    isl.style.display = '';
    isl.classList.remove('fi-mini');
    isl.classList.add('fi-catch');
  }
  const a = fromEl.getBoundingClientRect(),
    b = tab.getBoundingClientRect();
  if (!a.width || !b.width) return;
  const x0 = a.left + a.width / 2,
    y0 = a.top + a.height / 2,
    x1 = b.left + b.width / 2,
    y1 = b.top + b.height / 2 - 6;
  const cx = (x0 + x1) / 2,
    cy = Math.min(y0, y1) - 110;
  const frames = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16,
      u = 1 - t;
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1;
    const y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    frames.push({ transform: `translate(${x - 15}px,${y - 15}px) scale(${1 - 0.4 * t})` });
  }
  const fly = document.createElement('div');
  fly.className = 'save-fly';
  fly.innerHTML = ic('save-full');
  document.body.appendChild(fly);
  const anim = fly.animate(frames, { duration: 620, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' });
  const land = () => {
    fly.remove();
    tab.classList.remove('fi-got');
    void tab.offsetWidth;
    tab.classList.add('fi-got');
    setTimeout(() => {
      tab.classList.remove('fi-got');
      if (!wasHidden) return;
      isl.classList.remove('fi-catch');
      isl.classList.add('fi-catch-out');
      setTimeout(() => {
        isl.classList.remove('fi-catch-out');
        // Still on a spot (or adding one): the bar hides again.
        const sb = document.getElementById('sidebar');
        if (adding || (sb.classList.contains('spot') && svShown(sb))) isl.style.display = 'none';
      }, 170);
    }, 650);
  };
  anim.onfinish = land;
  anim.oncancel = land;
}
/* ── SOCIAL: Latest feed, follow suggestions ── */
async function showWhatsNew() {
  navPush('new');
  openSidebar();
  const body = document.getElementById('sidebarBody');
  if (liveDown()) {
    body.innerHTML = livePageHTML('Latest', 'The latest ratings and photos', 'showWhatsNew');
    return;
  }
  if (cur) await ensureFollowing();
  const tab = window._feedTab || 'everyone';
  const foll = window._following || new Set();
  const ts = (x) => (x ? new Date(x).getTime() || 0 : 0);
  const evts = [];
  spots.forEach((s) => {
    if (s.createdAt)
      evts.push({
        t: ts(s.createdAt),
        icon: ic('pin-full'),
        id: s.id,
        author: s.createdBy,
        title: 'New spot: ' + esc(spotTitle(s)),
        meta: esc(spotWhere(s)),
      });
    (s.reviews || []).forEach((r) => {
      const d = r.createdAt || r.when;
      if (d && !isBlocked(r.userId))
        evts.push({
          t: ts(d),
          icon: ic('review-full'),
          id: s.id,
          author: r.userId,
          title: esc(spotTitle(s)),
          meta: r.txt ? esc(r.txt.slice(0, 60)) : 'New review',
        });
    });
    allPhotos(s).forEach((p) => {
      if (p && p.created_at)
        evts.push({
          t: ts(p.created_at),
          icon: ic('photos-full'),
          id: s.id,
          author: p.uploaded_by,
          title: (isMenuPhoto(p) ? 'New menu photo: ' : 'New photo: ') + esc(spotTitle(s)),
          meta: '',
          thumb: p.url,
        });
    });
  });
  evts.sort((a, b) => b.t - a.t);
  // The Where filter: only what happened at spots there.
  const _evAll = evts.length;
  if (_where) evts.splice(0, evts.length, ...evts.filter((e) => whereMatches(byId(e.id))));
  const seg =
    '<div style="display:flex;gap:6px;padding:8px 14px 6px">' +
    '<button onclick="setFeedTab(\'everyone\')" style="flex:1;padding:6px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid var(--line);background:' +
    (tab === 'everyone' ? 'var(--gold);color:var(--nav-bg)' : 'transparent;color:var(--ink)') +
    '">Everyone</button>' +
    '<button onclick="setFeedTab(\'following\')" style="flex:1;padding:6px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid var(--line);background:' +
    (tab === 'following' ? 'var(--gold);color:var(--nav-bg)' : 'transparent;color:var(--ink)') +
    '">Following</button>' +
    '</div>';
  const head =
    '<div style="padding:12px 14px 2px;text-align:center">' +
    '<span style="font-size:16px;font-weight:800;color:var(--ink)">' + ic('whatsnew-full') + ' Latest</span>' +
    '</div>' +
    seg +
    '<div style="border-bottom:2px solid var(--line)"></div>' +
    '<div class="where-pad">' +
    whereChipHTML('new') +
    '</div>';
  let list = evts;
  if (tab === 'following') {
    if (!cur) {
      body.innerHTML =
        head +
        '<div class="txt-muted" style="padding:22px 14px;text-align:center">Sign in to follow people and see their activity.<br><button class="btn-gold btn-sm" style="margin-top:12px" onclick="authModal(false)">Sign in</button></div>';
      return;
    }
    list = evts.filter((e) => e.author && foll.has(e.author));
    if (!list.length) {
      body.innerHTML = head + followSuggestHTML();
      return;
    }
  }
  const top = list.slice(0, 25);
  // Try somewhere new: a quiet card for regulars, at the top (rules in distSuggestion).
  const sug = await distSuggestion().catch(() => null);
  const sugH = sug ? distSuggestHTML(sug) : '';
  if (!top.length) {
    body.innerHTML =
      head +
      sugH +
      (_where && _evAll
        ? '<div class="txt-muted" style="padding:18px 14px">Nothing new in ' +
          esc(whereName()) +
          ' yet. <a class="es-link" onclick="window._wpView=\'new\';wpApply(null)">Show everywhere</a></div>'
        : '<div class="txt-muted" style="padding:18px 14px">Nothing new yet. Be the first to add a spot!</div>');
    return;
  }
  const _miss = [
    ...new Set(
      top
        .map((e) => e.author)
        .filter((a) => isPerson(a) && !profilesCache[a]),
    ),
  ];
  if (_miss.length) {
    try {
      const { data } = await db
        .from('profiles')
        .select('id,name,avatar_url')
        .in('id', _miss);
      (data || []).forEach((p) => {
        profilesCache[p.id] = Object.assign(profilesCache[p.id] || {}, p);
      });
    } catch (e) {}
  }
  body.innerHTML =
    head +
    sugH +
    top
      .map((ev) => {
        const thumb = ev.thumb
          ? '<img class="list-thumb" ' +
            photoSrc(ev.thumb, 62, 62) +
            ' alt="">'
          : '<div class="list-thumb-ph">' + ev.icon + '</div>';
        const ago = ev.t ? timeAgo(new Date(ev.t).toISOString()) : '';
        const au = isFormer(ev.author)
          ? 'a former member'
          : isBlocked(ev.author)
            ? 'a member'
            : ev.author && profilesCache[ev.author] && profilesCache[ev.author].name
              ? esc(profilesCache[ev.author].name)
              : isPerson(ev.author)
                ? 'a member'
                : '';
        return (
          '<div class="list-item" onclick="showDetail(\'' +
          ev.id +
          '\')">' +
          thumb +
          '<div class="list-text">' +
          '<h3 style="margin:0 0 2px">' +
          ev.title +
          '</h3>' +
          (au
            ? '<div style="font-size:11px;color:var(--gold-dark);margin-bottom:2px">by ' +
              au +
              '</div>'
            : '') +
          '<div class="meta"><span>' +
          ev.icon +
          (ev.meta ? ' ' + ev.meta : '') +
          '</span><span style="flex-shrink:0">' +
          ago +
          '</span></div>' +
          '</div></div>'
        );
      })
      .join('');
  staggerRows(body);
}
function setFeedTab(t) {
  window._feedTab = t;
  showWhatsNew();
}
function followSuggestHTML() {
  const cnt = {};
  spots.forEach((s) => {
    if (isPerson(s.createdBy) && !isBlocked(s.createdBy))
      cnt[s.createdBy] = (cnt[s.createdBy] || 0) + 2;
    (s.reviews || []).forEach((r) => {
      if (isPerson(r.userId) && !isBlocked(r.userId))
        cnt[r.userId] = (cnt[r.userId] || 0) + 1;
    });
  });
  const foll = window._following || new Set();
  const me = cur && cur.id;
  const ranked = Object.keys(cnt)
    .filter((id) => id !== me && !foll.has(id))
    .sort((a, b) => cnt[b] - cnt[a])
    .slice(0, 5);
  if (!ranked.length)
    return '<div class="txt-muted" style="padding:22px 14px;text-align:center">Follow people to see their activity here.</div>';
  return (
    '<div style="padding:14px 14px 4px;font-size:13px;color:var(--muted)">Follow people to fill this feed:</div>' +
    ranked
      .map((id) => {
        const u = profilesCache[id];
        const nm = u ? esc(u.name) : 'Member';
        const av = avatarHTML(u || id, 'list-thumb av-thumb');
        return (
          '<div class="list-item"><div onclick="showProfile(\'' +
          id +
          '\')" style="display:flex;gap:10px;flex:1;align-items:center;cursor:pointer;min-width:0">' +
          av +
          '<div class="list-text"><h3>' +
          nm +
          '</h3><div class="meta"><span>' +
          cnt[id] +
          ' contributions</span></div></div></div><button class="btn-gold btn-sm" style="font-size:12px;flex-shrink:0" onclick="event.stopPropagation();toggleFollow(\'' +
          id +
          "','feed')\">+ Follow</button></div>"
        );
      })
      .join('')
  );
}

/* ============================================================
   NEAR ME — your location, a distance circle, lists by distance
   ============================================================
   Near me never hides spots: a see-through circle shows the distance, spots
   beyond it fade a little, and lists sort by distance while it's on. The chip
   at the top ("Within 1 km ✕") shows it's on, changes the distance and turns
   it off. */
function nearRadius() {
  const v = +((document.getElementById('fRadius') || {}).value || 0);
  return v > 0 ? v : 1;
}
function radiusLabel(km) {
  return km < 1 ? Math.round(km * 1000) + ' m' : km + ' km';
}
function fmtDist(km) {
  return km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1) + ' km';
}
function nearOnNow() {
  return !!(window._meWatcher && window._me);
}
// Beyond the circle: still on the map, just quieter.
function nearFar(s) {
  return (
    nearOnNow() && dist(window._me[0], window._me[1], s.lat, s.lng) > nearRadius()
  );
}
function nearMe() {
  if (window._meWatcher) nearOff();
  else nearStart();
}
function nearStart() {
  if (!navigator.geolocation)
    return alert('Location not available on this device.');
  nearUI('locating');
  window._meWatcher = navigator.geolocation.watchPosition(
    (p) => {
      const lat = p.coords.latitude,
        lng = p.coords.longitude;
      const first = !window._me;
      const moved = first || dist(window._me[0], window._me[1], lat, lng) > 0.03;
      window._me = [lat, lng];
      if (!window._meMarker) {
        window._meMarker = L.circleMarker([lat, lng], {
          radius: 10,
          color: '#185fa5',
          fillColor: '#4a9fe8',
          fillOpacity: 0.92,
          weight: 2.5,
        })
          .addTo(map)
          .bindPopup(ic('pin-full') + ' You are here');
      } else window._meMarker.setLatLng([lat, lng]);
      nearCircle();
      if (first) nearFit();
      nearUI('on');
      if (moved) {
        drawMarkers();
        nearRefresh();
        nearListRefresh();
      }
    },
    () => {
      nearOff();
      alert('Could not get your location. Please allow location access.');
    },
    { enableHighAccuracy: true, maximumAge: 10000 },
  );
}
function nearOff() {
  if (window._meWatcher) navigator.geolocation.clearWatch(window._meWatcher);
  window._meWatcher = null;
  if (window._meMarker) {
    window._meMarker.remove();
    window._meMarker = null;
  }
  if (window._meCircle) {
    window._meCircle.remove();
    window._meCircle = null;
  }
  const had = !!window._me;
  window._me = null;
  nearUI('off');
  if (had) {
    drawMarkers();
    nearListRefresh();
  }
}
function nearCircle() {
  if (!window._me) return;
  const r = nearRadius() * 1000;
  if (!window._meCircle)
    window._meCircle = L.circle(window._me, {
      radius: r,
      color: '#d99400',
      weight: 1.5,
      dashArray: '5 6',
      fillColor: '#f5b301',
      fillOpacity: 0.16,
      interactive: false,
    }).addTo(map);
  else {
    window._meCircle.setLatLng(window._me);
    window._meCircle.setRadius(r);
  }
}
function nearFit() {
  if (!window._meCircle) return;
  const mob = isCompactLayout();
  map.fitBounds(window._meCircle.getBounds(), {
    paddingTopLeft: [16, mob ? 70 : 60],
    paddingBottomRight: [16, mob ? 170 : 30],
    animate: !motionReduced(),
  });
}
function setNearRadius(v) {
  const sel = document.getElementById('fRadius');
  if (sel) sel.value = v;
  saveFilters();
  nearCircle();
  nearFit();
  nearUI('on');
  drawMarkers();
  nearRefresh();
  nearListRefresh();
}
// The list follows Near me when it's on screen (not over a spot or a form).
function nearListRefresh() {
  const sb = document.getElementById('sidebar');
  const body = document.getElementById('sidebarBody');
  if (!sb || !body) return;
  if (body.querySelector('.panel') || sb.classList.contains('spot') || adding) return;
  if (isPhoneLayout() && !sb.classList.contains('open')) return;
  renderListBody();
}
function nearUI(state) {
  const on = state !== 'off';
  const fi = document.getElementById('fi-near');
  if (fi) {
    fi.classList.toggle('fi-near-on', on); // fills; removing it drains
    fi.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  const lbl = document.getElementById('fiNearLbl');
  if (lbl) lbl.textContent = state === 'on' ? radiusLabel(nearRadius()) : 'Nearby';
  const btn = document.getElementById('nearMeBtn');
  if (btn) {
    btn.innerHTML =
      state === 'locating'
        ? ic('wait', 'ic-spin') + ' Locating…'
        : on
          ? ic('nearme-full') + ' Near me ' + ic('close')
          : ic('nearme') + '<span class="near-lbl"> Near me</span>';
    btn.classList.toggle('btn-gold', state === 'on');
  }
  msNearPaint(state);
  const chip = document.getElementById('nearChip');
  if (chip) chip.hidden = state !== 'on';
  const csel = document.getElementById('nearChipSel');
  if (csel) csel.value = String(nearRadius());
  const clbl = document.getElementById('nearChipLbl');
  if (clbl) clbl.textContent = 'Within ' + radiusLabel(nearRadius());
  if (state !== 'on') {
    const card = document.getElementById('nearCard');
    if (card) card.hidden = true;
  }
}
// "7 spots" on the chip, and the closest spot on the card above the tab bar.
function nearRefresh() {
  if (!window._me) return;
  const [la, ln] = window._me;
  const r = nearRadius();
  let n = 0,
    best = null,
    bestD = Infinity;
  visibleSpots().forEach((s) => {
    const d = dist(la, ln, s.lat, s.lng);
    if (d <= r) n++;
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  });
  const cn = document.getElementById('nearChipN');
  if (cn) cn.textContent = n + ' spot' + (n === 1 ? '' : 's');
  const card = document.getElementById('nearCard');
  if (!card) return;
  window._nearBest = best ? best.id : null;
  card.hidden = !best;
  if (best)
    card.innerHTML =
      '<span class="nc-ic">' +
      ic('pin') +
      '</span><span class="nc-txt"><b>Closest: ' +
      esc(spotTitle(best)) +
      '</b><span>' +
      fmtDist(bestD) +
      ' away · lists are sorted by distance</span></span>' +
      ic('next');
}
function nearCardTap() {
  const id = window._nearBest;
  if (!id) return;
  if (isPhoneLayout()) peekDetail(id);
  else showDetail(id);
}

/* ============================================================
   PLACES — provinces and places, the Where filter and picker, the
   Place field in Add a spot, the admin New places queue
   ============================================================ */
/* A spot sits in one of the 34 provinces and, usually, a known place in it:
   Hanoi › Tây Hồ, Hải Phòng › Cát Bà. Hanoi's places are its 12 old urban
   districts and Outer Hanoi; they never change. Members can name a new place
   elsewhere: it waits for an admin, and until then its spots show only their
   province. The database keeps the old area column (s.district) in step, so the
   badges and the passport's Hanoi part still read it. */
let _plRows = []; // approved places, plus your own pending ones (all of them for admins)
let _plById = {};
function plSet(rows) {
  _plRows = (rows || [])
    .filter((p) => p && p.id != null)
    .sort((a, b) => a.id - b.id);
  _plById = {};
  _plRows.forEach((p) => (_plById[p.id] = p));
}
async function loadPlaces() {
  try {
    const { data, error } = await readAllRows('places');
    if (!error) plSet(data);
  } catch (e) {}
}
function plApproved() {
  return _plRows.filter((p) => p.status === 'approved');
}
// The approved place a spot shows, or null (none, or still waiting for a check).
function placeOf(s) {
  const id = s ? (s.placeId != null ? s.placeId : s.place_id) : null;
  const p = id != null ? _plById[id] : null;
  return p && p.status === 'approved' ? p : null;
}
// A spot's province. A row saved without one falls back on its Hanoi area.
function spotProvince(s) {
  if (!s) return '';
  if (s.province) return s.province;
  return URBAN_DISTRICTS.includes(s.district) || s.district === OUTER_HANOI ? 'Hanoi' : '';
}
// A name that already says its province stands alone ("Hải Phòng city",
// "Outer Hanoi"); others take it after them: "Cát Bà, Hải Phòng".
function plNameHasProvince(p) {
  const k = (t) => ' ' + areaKey(t) + ' ';
  return k(p.name).includes(k(p.province));
}
function placeLabel(p, sep) {
  if (!p) return '';
  return plNameHasProvince(p) ? p.name : p.name + (sep || ', ') + p.province;
}
// Where a spot is, for list rows: "Tây Hồ" in Hanoi as before, "Cát Bà, Hải Phòng"
// elsewhere, or the province alone while its place waits for a check.
function spotWhere(s) {
  const p = placeOf(s);
  if (p) return p.province === 'Hanoi' ? p.name : placeLabel(p);
  const pr = spotProvince(s);
  if (pr) return pr;
  return s && s.district && s.district !== OUTSIDE_HANOI ? s.district : '';
}
// The spot page says it in full: "Tây Hồ, Hanoi".
function spotWhereLong(s) {
  const p = placeOf(s);
  return p ? placeLabel(p) : spotWhere(s);
}
// Spots that aren't closed for good, per province and per approved place.
function plCounts() {
  const prov = {},
    place = {};
  let total = 0;
  spots.forEach((s) => {
    if (s.status === 'perm_closed') return;
    total++;
    const pr = spotProvince(s);
    if (pr) prov[pr] = (prov[pr] || 0) + 1;
    const p = placeOf(s);
    if (p) place[p.id] = (place[p.id] || 0) + 1;
  });
  return { prov, place, total };
}
// Compares names the way the database does: no accents, spaces or punctuation.
function plKey(t) {
  return areaKey(t).replace(/[^a-z0-9]/g, '');
}
// "Thành phố Hà Nội", "Tỉnh Hà Giang" (merged in 2025), "Hồ Chí Minh City"... → one of PROVINCES, or ''.
function provinceFromName(raw) {
  const key = (t) =>
    plKey(areaKey(t).replace(/^(thanh pho|tinh|tp\.?)\s+/, '')).replace(/city$/, '');
  const k = key(raw);
  if (!k) return '';
  for (const p of PROVINCES) if (key(p) === k) return p;
  for (const o of Object.keys(OLD_PROVINCES)) if (key(o) === k) return OLD_PROVINCES[o];
  return '';
}
// The map data's province codes (ISO 3166-2:VN, from before 2025), for when the
// address has no province name.
const ISO_PROVINCES = {
  HN: 'Hanoi', HP: 'Hải Phòng', SG: 'Hồ Chí Minh City', DN: 'Đà Nẵng', CT: 'Cần Thơ',
  HU: 'Huế', '01': 'Lai Châu', '02': 'Lào Cai', '03': 'Hà Giang', '04': 'Cao Bằng',
  '05': 'Sơn La', '06': 'Yên Bái', '07': 'Tuyên Quang', '09': 'Lạng Sơn',
  13: 'Quảng Ninh', 14: 'Hòa Bình', 18: 'Ninh Bình', 20: 'Thái Bình', 21: 'Thanh Hóa',
  22: 'Nghệ An', 23: 'Hà Tĩnh', 24: 'Quảng Bình', 25: 'Quảng Trị', 26: 'Thừa Thiên Huế',
  27: 'Quảng Nam', 28: 'Kon Tum', 29: 'Quảng Ngãi', 30: 'Gia Lai', 31: 'Bình Định',
  32: 'Phú Yên', 33: 'Đắk Lắk', 34: 'Khánh Hòa', 35: 'Lâm Đồng', 36: 'Ninh Thuận',
  37: 'Tây Ninh', 39: 'Đồng Nai', 40: 'Bình Thuận', 41: 'Long An', 43: 'Bà Rịa - Vũng Tàu',
  44: 'An Giang', 45: 'Đồng Tháp', 46: 'Tiền Giang', 47: 'Kiên Giang', 49: 'Vĩnh Long',
  50: 'Bến Tre', 51: 'Trà Vinh', 52: 'Sóc Trăng', 53: 'Bắc Kạn', 54: 'Bắc Giang',
  55: 'Bạc Liêu', 56: 'Bắc Ninh', 57: 'Bình Dương', 58: 'Bình Phước', 59: 'Cà Mau',
  61: 'Hải Dương', 63: 'Hà Nam', 66: 'Hưng Yên', 67: 'Nam Định', 68: 'Phú Thọ',
  69: 'Thái Nguyên', 70: 'Vĩnh Phúc', 71: 'Điện Biên', 72: 'Đắk Nông', 73: 'Hậu Giang',
};
function provinceFromAddress(a) {
  a = a || {};
  const iso = String(a['ISO3166-2-lvl4'] || '').replace(/^VN-/, '');
  return (
    [a.state, a.province, a.city, a.region, ISO_PROVINCES[iso]].map(provinceFromName).find(Boolean) || ''
  );
}
// The nearest approved place outside Hanoi within km of a point (in prov, if given).
function plNearest(lat, lng, prov, km) {
  let best = null,
    bd = Infinity;
  plApproved().forEach((p) => {
    if (p.lat == null || p.province === 'Hanoi' || (prov && p.province !== prov)) return;
    const d = dist(lat, lng, p.lat, p.lng);
    if (d < bd) {
      bd = d;
      best = p;
    }
  });
  return best && bd <= km ? best : null;
}
function plHanoiPlace(area) {
  return plApproved().find((p) => p.province === 'Hanoi' && p.name === area) || null;
}

/* ── The Where filter: everywhere, a province, or one approved place ── */
let _where = null; // null | { prov } | { id }
function whereMatches(s) {
  if (!_where) return true;
  if (_where.id != null) {
    const p = placeOf(s);
    return !!p && p.id === _where.id;
  }
  return spotProvince(s) === _where.prov;
}
// "Everywhere", "Hanoi", "Tây Hồ, Hanoi", "Cát Bà, Hải Phòng", "Hải Phòng city".
function whereText() {
  if (!_where) return 'Everywhere';
  if (_where.id != null) return placeLabel(_plById[_where.id]) || 'Everywhere';
  return _where.prov;
}
// Just the name, for "No spots in Cát Bà yet."
function whereName() {
  if (!_where) return '';
  if (_where.id != null) return (_plById[_where.id] || {}).name || '';
  return _where.prov;
}
function whereEncode(w) {
  return !w ? '' : w.id != null ? 'i:' + w.id : 'p:' + w.prov;
}
function whereDecode(k) {
  if (!k || typeof k !== 'string') return null;
  if (k.startsWith('i:')) {
    const p = _plById[+k.slice(2)];
    return p && p.status === 'approved' ? { id: p.id } : null;
  }
  if (k.startsWith('p:')) {
    const pr = k.slice(2);
    return PROVINCES.includes(pr) ? { prov: pr } : null;
  }
  return null;
}
// Old saved filters and the area pages name a Hanoi area.
function whereFromArea(name) {
  const p = plHanoiPlace(name);
  return p ? { id: p.id } : null;
}
// The chip at the top of every list. view: 'list' (spots and Search), 'saved' or 'new'.
function whereChipHTML(view) {
  const on = !!_where;
  return (
    '<div class="where-bar"><button type="button" class="where-chip' +
    (on ? ' on' : '') +
    '" onclick="openWherePicker(\'' +
    view +
    '\')" aria-haspopup="dialog" aria-label="Where: ' +
    esc(whereText()) +
    '. Change">' +
    ic(on ? 'pin-full' : 'pin') +
    '<span class="wc-lbl">' +
    esc(whereText()) +
    '</span>' +
    ic('down') +
    '</button>' +
    (on
      ? '<button type="button" class="where-x" onclick="window._wpView=\'' +
        view +
        '\';wpApply(null)" aria-label="Show everywhere">' +
        ic('close') +
        '</button>'
      : '') +
    '</div>'
  );
}
// Where a province or place is on the map: a place's centre, else the province's
// first known place (its main town), Hanoi's centre for Hanoi.
function whereCentre(w) {
  if (!w) return null;
  const p = w.id != null ? _plById[w.id] : null;
  if (p && p.lat != null) return { lat: p.lat, lng: p.lng, zoom: 14 };
  const prov = p ? p.province : w.prov;
  if (prov === 'Hanoi') return { lat: HANOI[0], lng: HANOI[1], zoom: 13 };
  const first = plApproved().find((x) => x.province === prov && x.lat != null);
  return first ? { lat: first.lat, lng: first.lng, zoom: 13 } : null;
}
// Frames the map on the picked place's spots, or on the place when it has none.
function frameWhere() {
  if (!_where) return;
  const pts = visibleSpots().map((s) => [s.lat, s.lng]);
  map.invalidateSize();
  if (pts.length) {
    map.fitBounds(L.latLngBounds(pts), {
      paddingTopLeft: [24, 24],
      paddingBottomRight: [24, isPhoneLayout() ? 90 : 24],
      maxZoom: 15,
      animate: false,
    });
    return;
  }
  const c = whereCentre(_where);
  if (c) map.setView([c.lat, c.lng], c.zoom, { animate: false });
}
// Picking something in the Where picker (or the chip's ×): filter, frame, redraw.
function wpApply(w) {
  _where = w;
  saveFilters();
  if (document.querySelector('#modal.wp-sheet')) closeModal();
  frameWhere();
  const v = window._wpView;
  if (v === 'saved') {
    drawMarkers();
    showSaved();
  } else if (v === 'new') {
    drawMarkers();
    showWhatsNew();
  } else renderList();
}
function wpPickAll() {
  wpApply(null);
}
function wpPickProv(i) {
  if (PROVINCES[i]) wpApply({ prov: PROVINCES[i] });
}
function wpPickPlace(id) {
  if (_plById[id]) wpApply({ id: +id });
}
function wpNearMe() {
  _where = null;
  saveFilters();
  closeModal();
  nearMe();
}
// "Add the first": Add a spot with the map on that province or place, so the pin
// drops there. i is a province's index, or nothing for the picked place.
function whereAddFirst(i) {
  const w = typeof i === 'number' ? { prov: PROVINCES[i] } : _where;
  if (document.getElementById('modal')) closeModal();
  const c = whereCentre(w);
  if (c) map.setView([c.lat, c.lng], Math.max(c.zoom, 15), { animate: false });
  startAdd();
}
// The empty list when the picked place has no spots at all.
function whereEmptyHTML() {
  return emptyStateHTML({
    icon: ic('pin'),
    title: 'No spots in ' + esc(whereName()) + ' yet.',
    text: '<a class="es-link" onclick="wpApply(null)">Show everywhere</a>',
    cta: 'Add the first',
    onclick: 'whereAddFirst()',
  });
}
function whereHasSpots() {
  return spots.some((s) => s.status !== 'perm_closed' && whereMatches(s));
}

/* ── The Where picker: a bottom sheet on phones, a card on desktop ── */
// Desktop cards get a Close button; phone sheets close by swiping, tapping
// outside or Back (the button is hidden there by CSS).
const WP_CLOSE =
  '<button type="button" class="wp-close" onclick="closeModal()" aria-label="Close">' + ic('close') + '</button>';
function openWherePicker(view) {
  window._wpView = view || 'list';
  const cp = _where ? (_where.id != null ? (_plById[_where.id] || {}).province : _where.prov) : '';
  window._wpOpen = { Hanoi: true };
  if (cp) window._wpOpen[cp] = true;
  modal(
    '<div class="ff-grab" aria-hidden="true"></div>' +
      '<div class="wp-head"><h2 class="wp-title">Where?</h2>' +
      WP_CLOSE +
      '</div>' +
      '<p class="wp-sub">Bia hơi across Northern Vietnam</p>' +
      '<label class="wp-search">' +
      ic('search') +
      '<input id="wpQ" type="search" autocomplete="off" enterkeyhint="search" placeholder="Search a place: Cát Bà, Sa Pa…" aria-label="Search a place" oninput="wpPaint()"></label>' +
      '<div id="wpBody"></div>',
  );
  const m = document.getElementById('modal');
  if (m) m.classList.add('as-sheet', 'wp-sheet');
  wpPaint();
}
function wpToggle(i) {
  const pr = PROVINCES[i];
  window._wpOpen = window._wpOpen || {};
  window._wpOpen[pr] = !window._wpOpen[pr];
  wpPaint();
}
function wpPaint() {
  const box = document.getElementById('wpBody');
  if (!box) return;
  const c = plCounts();
  const raw = val('wpQ');
  const chips =
    '<div class="wp-chips"><button type="button" class="lsort" onclick="wpNearMe()">' +
    ic('nearme-full') +
    ' Near me</button><button type="button" class="lsort' +
    (_where ? '' : ' on') +
    '" onclick="wpPickAll()" aria-pressed="' +
    (_where ? 'false' : 'true') +
    '">Everywhere · ' +
    c.total +
    '</button></div>';
  box.innerHTML = chips + (searchFold(raw) ? wpResultsHTML(raw, c) : wpListHTML(c));
}
function wpCount(n) {
  return '<span class="wp-n">' + (n || 0) + '</span>';
}
// A place row inside a province, or in the search results.
function wpPlaceRow(p, c, withProvince) {
  const on = _where && _where.id === p.id;
  const n = c.place[p.id] || 0;
  return (
    '<button type="button" class="wp-kid' +
    (on ? ' on' : '') +
    (n ? '' : ' wp-zero') +
    '" onclick="wpPickPlace(' +
    p.id +
    ')"' +
    (on ? ' aria-current="true"' : '') +
    '><span class="wp-kname">' +
    esc(withProvince ? placeLabel(p, ' · ') : p.name) +
    '</span>' +
    wpCount(n) +
    '</button>'
  );
}
function wpAllRow(pr, c) {
  const on = _where && _where.id == null && _where.prov === pr;
  return (
    '<button type="button" class="wp-kid wp-all' +
    (on ? ' on' : '') +
    '" onclick="wpPickProv(' +
    PROVINCES.indexOf(pr) +
    ')"' +
    (on ? ' aria-current="true"' : '') +
    '><span class="wp-kname">All of ' +
    esc(pr) +
    '</span>' +
    wpCount(c.prov[pr]) +
    '</button>'
  );
}
function wpListHTML(c) {
  const open = window._wpOpen || {};
  const withSpots = PROVINCES.filter((pr) => c.prov[pr]);
  const emptyNorth = NORTH_PROVINCES.filter((pr) => !c.prov[pr]);
  const rows = withSpots
    .map((pr) => {
      const i = PROVINCES.indexOf(pr);
      const places = plApproved().filter((p) => p.province === pr);
      const named = places
        .filter((p) => c.place[p.id])
        .sort((a, b) => c.place[b.id] - c.place[a.id]);
      const line = named.length
        ? named
            .slice(0, 3)
            .map((p) => p.name)
            .join(', ') + (named.length > 3 ? ' and ' + (named.length - 3) + ' more' : '')
        : 'Spots across ' + pr;
      const isOpen = !!open[pr];
      // Places with spots first (busiest first), then the rest of the known ones.
      const kids = isOpen
        ? '<div class="wp-kids">' +
          wpAllRow(pr, c) +
          named.concat(places.filter((p) => !c.place[p.id])).map((p) => wpPlaceRow(p, c)).join('') +
          '</div>'
        : '';
      return (
        '<div class="wp-prov' +
        (isOpen ? ' open' : '') +
        '"><button type="button" class="wp-row" onclick="wpToggle(' +
        i +
        ')" aria-expanded="' +
        isOpen +
        '"><span class="wp-badge" aria-hidden="true">' +
        ic('glass-full') +
        '</span><span class="wp-txt"><b>' +
        esc(pr) +
        '</b><small>' +
        esc(line) +
        '</small></span>' +
        wpCount(c.prov[pr]) +
        '<span class="wp-chev" aria-hidden="true">' +
        ic('down') +
        '</span></button>' +
        kids +
        '</div>'
      );
    })
    .join('');
  const empties = emptyNorth
    .map((pr) => {
      const i = PROVINCES.indexOf(pr);
      const known = plApproved()
        .filter((p) => p.province === pr)
        .map((p) => p.name)
        .join(', ');
      return (
        '<div class="wp-prov wp-empty"><div class="wp-row"><span class="wp-badge wp-dash" aria-hidden="true">+</span><span class="wp-txt"><b>' +
        esc(pr) +
        '</b>' +
        (known ? '<small>' + esc(known) + '</small>' : '') +
        '</span><button type="button" class="lsort wp-add" onclick="whereAddFirst(' +
        i +
        ')" aria-label="Add the first spot in ' +
        esc(pr) +
        '">Add the first</button></div></div>'
      );
    })
    .join('');
  return (
    '<div class="wp-sec">Places with bia hơi</div>' +
    rows +
    (empties
      ? '<div class="wp-sec">More of the north · no spots yet</div>' +
        '<p class="wp-note">Been for a bia hơi here? Add the first spot and put the place on the map.</p>' +
        empties
      : '') +
    '<p class="wp-foot"><b>Elsewhere in Vietnam</b> · Spots further south are welcome too. They\'re grouped by province here once they\'re added.</p>'
  );
}
// Search: forgives missing accents and spaces ("cat ba", "catba" find Cát Bà),
// and knows the English names in SEARCH_ALIASES ("west lake" finds Tây Hồ).
function wpResultsHTML(raw, c) {
  const q = searchFold(raw);
  const qs = q.replace(/ /g, '');
  const alias = (SEARCH_ALIASES[q] || []).map(plKey);
  const hit = (t) => {
    const f = searchFold(t);
    return f.includes(q) || f.replace(/ /g, '').includes(qs) || alias.includes(plKey(t));
  };
  const provs = PROVINCES.filter(hit);
  const places = plApproved()
    .filter((p) => hit(p.name) || provs.includes(p.province))
    .sort((a, b) => (c.place[b.id] || 0) - (c.place[a.id] || 0) || a.id - b.id);
  if (!provs.length && !places.length)
    return (
      '<p class="wp-none">No place called “' +
      esc(raw) +
      '” yet. Add a spot there and you can name its place.</p>'
    );
  return (
    '<div class="wp-sec">Places</div><div class="wp-kids wp-flat">' +
    provs.map((pr) => wpAllRow(pr, c)).join('') +
    places.map((p) => wpPlaceRow(p, c, true)).join('') +
    '</div>'
  );
}

/* ── The Place field in Add a spot and Edit spot ──
   Fills itself from the pin: "Cát Bà · Hải Phòng", "Tây Hồ · Hanoi". Change
   lists the province's places, nearest first, or takes a new name, which is
   saved as a pending place when the spot is saved. A place someone picked is
   kept when the pin moves, unless it moves to another province. */
// { province, id, newName, auto }: what the form will save.
let _fp = null;
// mini (Add a spot): one quiet line with Change, until the place can't be
// worked out from the pin; then the full field, as in Edit spot.
function placeFieldHTML(s, fd, mini) {
  _fp = s
    ? { province: spotProvince(s), id: s.placeId, newName: '', auto: false }
    : fd && fd.fp
      ? { ...fd.fp }
      : { province: '', id: null, newName: '', auto: true, looking: true };
  return (
    '<div id="f_place_wrap"' +
    (mini ? ' class="pf-wrap pf-mini"' : '') +
    '><label id="f_place_l">Place</label><div class="pf-box" role="group" aria-labelledby="f_place_l">' +
    (mini ? ic('areas') : '') +
    '<span id="f_place_lbl" class="pf-lbl"></span>' +
    '<button type="button" class="pf-change" onclick="placeChangeOpen()">Change</button></div>' +
    '<div id="f_place_note" class="field-note" hidden></div><div id="f_place_err" class="field-err" role="alert" hidden></div></div>'
  );
}
function placeFieldPaint() {
  const lbl = document.getElementById('f_place_lbl');
  if (!lbl || !_fp) return;
  const note = document.getElementById('f_place_note');
  const p = _fp.id != null ? _plById[_fp.id] : null;
  let t = '',
    n = '';
  if (_fp.newName) {
    t = _fp.newName + ' · ' + _fp.province;
    n = 'New place: an admin will check the name. Until then the spot shows ' + _fp.province + '.';
  } else if (p) {
    t = placeLabel(p, ' · ');
    if (p.status !== 'approved')
      n = 'Waiting for an admin to check this name. Until then the spot shows ' + p.province + '.';
  } else if (_fp.province) {
    t = _fp.province;
    if (_fp.province === 'Hanoi') n = 'Tap Change to pick the area in Hanoi.';
  }
  lbl.textContent = t || (_fp.looking ? 'Finding the place…' : 'Tap Change to pick the place');
  lbl.classList.toggle('pf-empty', !t);
  if (note) {
    note.textContent = n;
    note.hidden = !n;
  }
  if (t) placeErr('');
  // Add a spot: the full field only when the place needs picking.
  const w = document.getElementById('f_place_wrap');
  if (w && w.classList.contains('pf-wrap')) {
    const pick = !_fp.looking && (!t || (_fp.province === 'Hanoi' && _fp.id == null && !_fp.newName));
    const err = document.getElementById('f_place_err');
    w.classList.toggle('pf-mini', !pick && !(err && !err.hidden));
  }
}
function placeErr(msg) {
  const el = document.getElementById('f_place_err');
  if (!el) return;
  el.textContent = msg;
  el.hidden = !msg;
  const w = document.getElementById('f_place_wrap');
  if (w && msg) w.classList.remove('pf-mini');
  if (msg) el.scrollIntoView({ block: 'center', behavior: motionReduced() ? 'auto' : 'smooth' });
}
// The pin's place: the Hanoi area when it's in Hanoi, else the province from the
// address (old names mapped to the 2025 ones) and the nearest known place in it
// within 30 km. With no province in the address, a known place within 15 km
// gives it (further, and it could be over a border); else the person picks.
function plGuess(lat, lng, a, area) {
  if (area && area !== OUTSIDE_HANOI) {
    const hp = plHanoiPlace(area);
    if (hp) return { province: 'Hanoi', id: hp.id };
  }
  let prov = provinceFromAddress(a);
  if (prov === 'Hanoi') return { province: 'Hanoi', id: null };
  const near = plNearest(lat, lng, prov, prov ? 30 : 15);
  if (!prov && near) prov = near.province;
  if (!prov) return null;
  return { province: prov, id: near ? near.id : null };
}
function placeFromPin(lat, lng, a, area, force) {
  if (!_fp) return;
  _fp.looking = false;
  const got = plGuess(lat, lng, a, area);
  if (got && (force || _fp.auto || !_fp.province || _fp.province !== got.province))
    _fp = { province: got.province, id: got.id, newName: '', auto: !force || _fp.auto };
  placeFieldPaint();
}
function placeChangeOpen() {
  const lat = parseFloat(val('f_lat')),
    lng = parseFloat(val('f_lng'));
  window._pcPin = isNaN(lat) || isNaN(lng) ? null : { lat, lng };
  const near = window._pcPin ? plNearest(lat, lng, '', 60) : null;
  window._pcProv = (_fp && _fp.province) || (near && near.province) || 'Hanoi';
  modal(
    '<div class="ff-grab" aria-hidden="true"></div>' +
      '<div class="wp-head"><h2 class="wp-title">Which place?</h2>' +
      WP_CLOSE +
      '</div>' +
      '<p class="wp-sub">Where this bia hơi is</p>' +
      '<label class="pc-lbl" for="pcProv">Province</label>' +
      '<select id="pcProv" class="pc-prov" onchange="window._pcProv=this.value;pcPaint()">' +
      PROVINCES.map(
        (p) =>
          '<option value="' + esc(p) + '"' + (p === window._pcProv ? ' selected' : '') + '>' + esc(p) + '</option>',
      ).join('') +
      '</select>' +
      '<label class="wp-search">' +
      ic('search') +
      '<input id="pcQ" type="search" autocomplete="off" maxlength="40" placeholder="Find or type a place" aria-label="Find or type a place" oninput="pcPaint()"></label>' +
      '<div id="pcBody"></div>',
  );
  const m = document.getElementById('modal');
  if (m) m.classList.add('as-sheet', 'wp-sheet');
  pcPaint();
}
function pcPaint() {
  const box = document.getElementById('pcBody');
  if (!box) return;
  const prov = window._pcProv;
  const raw = nameTidy(val('pcQ'));
  const q = searchFold(raw),
    qs = q.replace(/ /g, '');
  const pin = window._pcPin;
  const mine = (p) => cur && p.added_by === cur.id;
  let list = _plRows
    .filter((p) => p.province === prov && (p.status === 'approved' || mine(p)))
    .map((p) => ({ p, d: pin && p.lat != null ? dist(pin.lat, pin.lng, p.lat, p.lng) : null }));
  if (q)
    list = list.filter(
      (x) => searchFold(x.p.name).includes(q) || searchFold(x.p.name).replace(/ /g, '').includes(qs),
    );
  list.sort((a, b) => (a.d == null ? 1e9 : a.d) - (b.d == null ? 1e9 : b.d) || a.p.id - b.p.id);
  const curId = _fp && !_fp.newName ? _fp.id : null;
  const rows = list
    .map(
      (x) =>
        '<button type="button" class="wp-kid' +
        (x.p.id === curId ? ' on' : '') +
        '" onclick="pcPick(' +
        x.p.id +
        ')"><span class="wp-kname">' +
        esc(x.p.name) +
        (x.p.status !== 'approved' ? ' <i class="pc-wait">waiting for a check</i>' : '') +
        '</span><span class="wp-n">' +
        (x.d != null ? (x.d < 1 ? '<1' : Math.round(x.d)) + ' km' : '') +
        '</span></button>',
    )
    .join('');
  const exact = list.some((x) => plKey(x.p.name) === plKey(raw));
  const justProv =
    prov !== 'Hanoi' && !q
      ? '<button type="button" class="wp-kid wp-all' +
        (_fp && _fp.province === prov && _fp.id == null && !_fp.newName ? ' on' : '') +
        '" onclick="pcJustProvince()"><span class="wp-kname">Just ' +
        esc(prov) +
        '</span><span class="wp-n">no place</span></button>'
      : '';
  const add =
    q && prov !== 'Hanoi' && !exact && raw.length >= 2
      ? '<button type="button" class="wp-kid pc-new" onclick="pcNew()"><span class="wp-kname">' +
        ic('addspot') +
        ' Add “' +
        esc(raw) +
        '” as a new place</span></button>'
      : '';
  const note =
    prov === 'Hanoi'
      ? '<p class="wp-note">Hanoi\'s places are its 12 old urban districts and Outer Hanoi (anywhere else in Hanoi).</p>'
      : '<p class="wp-note">Not listed? Type its name. An admin checks new names before they show, so "Catba" and "Cát Bà" don\'t become two places.</p>';
  box.innerHTML =
    '<div class="wp-kids wp-flat">' +
    justProv +
    rows +
    add +
    '</div>' +
    (!rows && !add && q ? '<p class="wp-none">No place in ' + esc(prov) + ' matches that.</p>' : '') +
    note;
}
function pcDone() {
  closeModal();
  placeFieldPaint();
  saveAddDraft();
}
function pcPick(id) {
  const p = _plById[id];
  if (!p) return;
  _fp = { province: p.province, id: p.id, newName: '', auto: false };
  pcDone();
}
function pcJustProvince() {
  _fp = { province: window._pcProv, id: null, newName: '', auto: false };
  pcDone();
}
function pcNew() {
  const name = nameTidy(val('pcQ'));
  if (name.length < 2 || name.length > 40 || !/\p{L}/u.test(name) || /https?:|www\.|@|\d{5,}/i.test(name)) {
    showToast('Use the place\'s name: 2 to 40 letters, no links or numbers.');
    return;
  }
  _fp = { province: window._pcProv, id: null, newName: name, auto: false };
  pcDone();
}
// Readable messages for what the database refuses about places.
function placeErrMsg(error) {
  const m = (error && (error.message || '')) || '';
  if (/places_hanoi_fixed/.test(m)) return "Hanoi's places can't be changed.";
  if (/places_bad_name/.test(m)) return "That name can't be used: 2 to 40 characters, no links or phone numbers.";
  if (/places_too_many_pending/.test(m)) return 'You already have 5 new places waiting for a check.';
  if (/place_not_approved/.test(m)) return 'Pick an approved place to merge into.';
  if (/place_not_allowed|place_missing/.test(m)) return "That place isn't available any more. Tap Change and pick again.";
  if ((error && error.code === '23505') || /duplicate|places_name_uq|places_slug_uq/.test(m))
    return 'There is already a place with that name in this province.';
  return 'Something went wrong: ' + m;
}
// What a save sends: { province, place_id, district }, or null when the person
// must pick first. A new name is added as a pending place on the way.
async function placeForSave(lat, lng) {
  const fp = _fp || {};
  const province = fp.province || '';
  let id = fp.id != null ? fp.id : null;
  if (!province || (province === 'Hanoi' && id == null)) {
    placeErr(province === 'Hanoi' ? 'Pick the area in Hanoi: tap Change.' : 'Pick the place first: tap Change.');
    return null;
  }
  if (fp.newName) {
    const { data, error } = await db
      .from('places')
      .insert([{ province, name: fp.newName, lat, lng }])
      .select()
      .maybeSingle();
    if (error) {
      const m = error.message || '';
      if (error.code === '23505' || /duplicate/.test(m) || /places_too_many_pending/.test(m)) {
        // Already suggested by someone, or too many waiting: save it with the
        // province for now, and say so.
        const known = _plRows.find((p) => p.province === province && plKey(p.name) === plKey(fp.newName));
        id = known ? known.id : null;
        showToast(
          (/too_many/.test(m)
            ? 'You already have 5 new places waiting for a check'
            : 'That name is already waiting for a check') +
            ', so the spot shows ' +
            esc(province) +
            ' for now.',
          4500,
        );
      } else {
        placeErr(placeErrMsg(error));
        return null;
      }
    } else if (data) {
      plSet(_plRows.concat([data]));
      id = data.id;
      _fp = { province, id, newName: '', auto: false };
    }
  }
  const p = id != null ? _plById[id] : null;
  return {
    province,
    place_id: id,
    district: province === 'Hanoi' ? (p ? p.name : '') : OUTSIDE_HANOI,
  };
}

/* ── Admin: New places (approve, rename, merge, reject) ── */
function adminPlacesHTML() {
  const d = adminData;
  const rows = d.places || [];
  const waiting = (id) => d.spots.filter((s) => s.place_id === id).length;
  const pending = rows
    .filter((p) => p.status === 'pending')
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const approved = rows.filter((p) => p.status === 'approved');
  const mergeOpts = (p) =>
    '<option value="">Merge into…</option>' +
    PROVINCES.map((pr) => {
      const opts = approved
        .filter((x) => x.province === pr && x.id !== p.id && pr !== 'Hanoi')
        .map((x) => '<option value="' + x.id + '">' + esc(x.name) + '</option>')
        .join('');
      return opts ? '<optgroup label="' + esc(pr) + '">' + opts + '</optgroup>' : '';
    }).join('');
  const editor = (p) =>
    '<div class="apl-ed"><input id="plName_' +
    p.id +
    '" class="admin-search" maxlength="40" value="' +
    esc(p.name) +
    '" aria-label="Name"><button class="btn-line btn-sm" onclick="adminPlaceRename(' +
    p.id +
    ')">Rename</button>' +
    (p.province !== 'Hanoi'
      ? '<select id="plMerge_' +
        p.id +
        '" class="apl-sel" aria-label="Merge into">' +
        mergeOpts(p) +
        '</select><button class="btn-line btn-sm" onclick="adminPlaceMerge(' +
        p.id +
        ')">Merge</button>'
      : '') +
    '</div>';
  const pendingHTML = pending.length
    ? pending
        .map((p) => {
          const near =
            p.lat != null
              ? plNearest(p.lat, p.lng, '', 25)
              : null;
          return (
            '<div class="apl-card"><div class="apl-top"><b>' +
            esc(p.name) +
            '</b> <span class="apl-prov">' +
            esc(p.province) +
            '</span></div><div class="apl-meta">Suggested by ' +
            adminAddedBy(p.added_by) +
            ' · ' +
            esc(String(p.created_at || '').slice(0, 10)) +
            ' · ' +
            waiting(p.id) +
            ' spot' +
            (waiting(p.id) === 1 ? '' : 's') +
            ' waiting' +
            (near ? ' · near ' + esc(near.name) + ' (' + Math.round(dist(p.lat, p.lng, near.lat, near.lng)) + ' km)' : '') +
            '</div><div class="apl-acts"><button class="btn-verify btn-sm" onclick="adminPlaceApprove(' +
            p.id +
            ')">' +
            ic('confirm') +
            ' Approve</button><button class="btn-delete-forever btn-sm" onclick="adminPlaceReject(' +
            p.id +
            ')">Reject</button></div>' +
            editor(p) +
            '</div>'
          );
        })
        .join('')
    : '<div style="color:var(--muted);font-size:13px;margin-bottom:14px">No new places waiting ' + ic('verified-full') + '</div>';
  const approvedHTML = PROVINCES.filter((pr) => pr !== 'Hanoi')
    .map((pr) => {
      const list = approved.filter((p) => p.province === pr);
      if (!list.length) return '';
      return (
        '<div class="apl-psec">' +
        esc(pr) +
        '</div>' +
        list
          .map(
            (p) =>
              '<details class="apl-row"><summary>' +
              esc(p.name) +
              ' <span class="apl-n">' +
              waiting(p.id) +
              '</span></summary>' +
              editor(p) +
              '</details>',
          )
          .join('')
      );
    })
    .join('');
  return (
    '<p style="font-size:13px;color:var(--muted);margin:0 0 12px">New place names members typed in Add a spot. Their spots show only the province until a name is approved. Approve it, fix its spelling first, merge it into a place that already exists, or reject it (its spots keep their province).</p>' +
    '<div style="font-weight:700;font-size:13px;margin-bottom:8px;color:var(--muted)">WAITING (' +
    pending.length +
    ')</div>' +
    pendingHTML +
    '<div style="font-weight:700;font-size:13px;margin:18px 0 8px;color:var(--muted)">APPROVED PLACES OUTSIDE HANOI (' +
    approved.filter((p) => p.province !== 'Hanoi').length +
    ')</div>' +
    approvedHTML
  );
}
// After a change: fresh places and spots' places, then the tab again.
async function adminPlacesReload(msg) {
  const [pl, sp] = await Promise.all([
    readAllRows('places'),
    readAllRows('spots', () => db.from('spots').select('id,place_id,province,district,created_at')),
  ]);
  if (pl && !pl.error) {
    adminData.places = pl.data || [];
    plSet(adminData.places);
  }
  ((sp && !sp.error && sp.data) || []).forEach((r) => {
    const s = byId(r.id);
    if (s) Object.assign(s, { placeId: r.place_id, province: r.province || '', district: r.district || '' });
    const a = adminData.spots.find((x) => x.id === r.id);
    if (a) Object.assign(a, { place_id: r.place_id, province: r.province, district: r.district });
  });
  renderAdmin('places');
  if (msg) showToast(msg);
}
async function adminPlaceUpdate(id, patch, msg) {
  const { data, error } = await db.from('places').update(patch).eq('id', id).select();
  if (error) return showToast(ic('warning-full') + ' ' + esc(placeErrMsg(error)), 4000);
  if (!data || !data.length) return showToast(ic('warning-full') + " Couldn't change it. Reload and try again.");
  await adminPlacesReload(msg);
}
function adminPlaceApprove(id) {
  adminPlaceUpdate(id, { status: 'approved' }, 'Approved. Its spots now show it.');
}
function adminPlaceRename(id) {
  const name = nameTidy(val('plName_' + id));
  const p = (adminData.places || []).find((x) => x.id === id);
  if (!p || !name || name === p.name) return;
  adminPlaceUpdate(id, { name }, 'Renamed to ' + esc(name) + '.');
}
async function adminPlaceMerge(id) {
  const into = +val('plMerge_' + id);
  const from = (adminData.places || []).find((x) => x.id === id);
  const to = (adminData.places || []).find((x) => x.id === into);
  if (!from || !to) return showToast('Pick the place to merge it into.');
  if (!confirm('Merge "' + from.name + '" into "' + to.name + ', ' + to.province + '"? Its spots move there and "' + from.name + '" is removed.'))
    return;
  const { data, error } = await db.rpc('merge_place', { p_from: id, p_into: into });
  if (error) return showToast(ic('warning-full') + ' ' + esc(placeErrMsg(error)), 4000);
  await adminPlacesReload('Merged. ' + (data || 0) + ' spot' + (data === 1 ? '' : 's') + ' moved to ' + esc(to.name) + '.');
}
async function adminPlaceReject(id) {
  const p = (adminData.places || []).find((x) => x.id === id);
  if (!p || !confirm('Reject "' + p.name + '"? Its spots keep ' + p.province + ' as their place.')) return;
  const { data, error } = await db.from('places').delete().eq('id', id).select();
  if (error) return showToast(ic('warning-full') + ' ' + esc(placeErrMsg(error)), 4000);
  if (!data || !data.length) return showToast(ic('warning-full') + " Couldn't remove it. Reload and try again.");
  await adminPlacesReload('Rejected.');
}

/* ============================================================
   PLACES MAP — the zoomed-out places view, passport, stamp, suggestions
   ============================================================ */
// Hanoi's 12 old urban districts keep their own colours: their outlines on the
// map, their passport stamps. Your progress (the passport) is only yours.
const DISTRICT_COLORS = {
  'Ba Đình': '#e07a5f',
  'Bắc Từ Liêm': '#8fb339',
  'Cầu Giấy': '#9b72cf',
  'Đống Đa': '#d4836a',
  'Hà Đông': '#81b29a',
  'Hai Bà Trưng': '#b56576',
  'Hoàn Kiếm': '#c9a227',
  'Hoàng Mai': '#e5989b',
  'Long Biên': '#f2a65a',
  'Nam Từ Liêm': '#5fa8a0',
  'Tây Hồ': '#3d8eb9',
  'Thanh Xuân': '#6d9dc5',
};
const AREA_BADGES = ['district_explorer', 'all_districts'];
function lsGet(k) {
  try {
    return localStorage.getItem(k);
  } catch (e) {
    return null;
  }
}
function lsSet(k, v) {
  try {
    if (v == null) localStorage.removeItem(k);
    else localStorage.setItem(k, String(v));
  } catch (e) {}
}
// Alphabetical the Vietnamese way (Ba Đình, Bắc Từ Liêm, Cầu Giấy, Đống Đa…).
function districtsAlpha() {
  return URBAN_DISTRICTS.slice().sort((a, b) => a.localeCompare(b, 'vi'));
}
function fmtVisitDate(t) {
  return new Date(t).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}
function nSpots(n) {
  return n + ' spot' + (n === 1 ? '' : 's');
}

/* ── Been there: your own check-ins and reviews ──
   Check-ins are private, so only the signed-in person's are ever read. */
// var, not let: drawMarkers and badgeCounts can read these before this part of the file runs.
var _myVisitCheckins = null; // { uid, list: [{ spotId, t }] }
var _myVisitsP = null;
function ensureMyVisits(force) {
  if (!cur) return Promise.resolve(null);
  const uid = cur.id;
  if (!force && _myVisitCheckins && _myVisitCheckins.uid === uid)
    return Promise.resolve(_myVisitCheckins);
  if (!force && _myVisitsP && _myVisitsP.uid === uid) return _myVisitsP;
  const p = Promise.resolve(
    db.from('check_ins').select('spot_id,created_at').eq('user_id', uid),
  ).then(
    ({ data, error }) => {
      if (error || !cur || cur.id !== uid) {
        _myVisitsP = null;
        return null;
      }
      _myVisitCheckins = {
        uid,
        list: (data || []).map((r) => ({ spotId: r.spot_id, t: Date.parse(r.created_at) || 0 })),
      };
      return _myVisitCheckins;
    },
    () => {
      _myVisitsP = null;
      return null;
    },
  );
  p.uid = uid;
  _myVisitsP = p;
  return p;
}
function myVisitsKnown(uid) {
  return !!(cur && uid === cur.id && _myVisitCheckins && _myVisitCheckins.uid === uid);
}
// key → { first, times, spots } for everywhere someone has checked in or reviewed,
// closed spots included, keyed by keyOf(spot). Someone else's check-ins can't be
// read, so for them it's reviews only.
function visitsBy(uid, keyOf) {
  const out = {};
  const at = (s) => {
    const k = s ? keyOf(s) : null;
    return k == null || k === ''
      ? null
      : out[k] || (out[k] = { first: Infinity, times: 0, spots: new Set() });
  };
  const checkedIn = new Set();
  if (myVisitsKnown(uid))
    _myVisitCheckins.list.forEach((c) => {
      const d = at(byId(c.spotId));
      if (!d) return;
      d.times++;
      d.spots.add(c.spotId);
      checkedIn.add(c.spotId);
      if (c.t && c.t < d.first) d.first = c.t;
    });
  spots.forEach((s) =>
    s.reviews.forEach((r) => {
      if (r.userId !== uid) return;
      const d = at(s);
      if (!d) return;
      if (!checkedIn.has(s.id)) d.times++;
      d.spots.add(s.id);
      const t = Date.parse(r.createdAt || r.when || '') || 0;
      if (t && t < d.first) d.first = t;
    }),
  );
  return out;
}
// By the old area name (Hanoi's districts: the badges and the passport's first part).
function districtVisits(uid) {
  return visitsBy(uid, (s) => s.district);
}
// By place id: everywhere with an approved place, Hanoi included.
function placeVisits(uid) {
  return visitsBy(uid, (s) => {
    const p = placeOf(s);
    return p ? p.id : null;
  });
}
// The urban districts someone has been to: the count behind City-Wide, Deep in the
// Districts, the passport and "Been to n of 12".
function urbanVisited(uid) {
  const v = districtVisits(uid);
  return URBAN_DISTRICTS.filter((d) => v[d]);
}

/* ── The places view: the map zoomed out ──
   Zoomed right out, a gold circle with the count for each province with spots;
   at city zoom, one for each place (Hanoi's areas, Cát Bà…); dashed "+" circles
   for the northern provinces (and Hanoi areas) with no spots yet. Tapping a
   circle zooms in, and from street level the spots show as they always have.
   Over Hanoi, its 12 old districts are outlined, tinted where you've been. */
const PL_SPOT_Z = 12; // from this zoom in: the spots themselves
const PL_PROV_Z = 9; // below this zoom: whole provinces
let _plLvl = null;
const plLayer = L.layerGroup().addTo(map);
var _distShapes = null; // name → { rings, bounds, label: [lat, lng], poly }
var _distLoading = null;
const _distPane = map.createPane('districts');
_distPane.style.zIndex = 350; // over the tiles, under the pins
const distPolys = L.layerGroup();
// 'dist' (or 'distprov' below PL_PROV_Z) while the Districts view is on.
function plLevel() {
  // A Bia crawl on the map: only its pins, never the places or Districts view.
  const mapEl = document.getElementById('map');
  if (mapEl && mapEl.classList.contains('cw-map')) return 'spots';
  const z = map.getZoom();
  // Districts view zoomed right out ('distprov'): Hanoi is one circle, as in the places view.
  if (_distOn) return z < PL_PROV_Z ? 'distprov' : 'dist';
  return z >= PL_SPOT_Z ? 'spots' : z < PL_PROV_Z ? 'prov' : 'place';
}
function plHidesSpots() {
  return plLevel() !== 'spots';
}
// One spot: in the Districts view, only the spots of the district or place
// you've just picked (See all, Show me the nearest) show.
function plHidesSpot(s) {
  if (_distOn) return !(_distFocus && distKeyOf(s) === _distFocus.key);
  return plHidesSpots();
}
// Shared with the add-a-spot form (oldDistrictAt). Fetched the first time only.
async function loadDistrictShapes() {
  if (_oldDistricts) return _oldDistricts;
  try {
    const r = await fetch('/data/hanoi-districts-2024.json');
    if (!r.ok) return null;
    _oldDistricts = (await r.json()).districts;
  } catch (e) {
    return null;
  }
  return _oldDistricts;
}
function ringsContain(rings, lat, lng) {
  let inside = false;
  rings.forEach((ring) => {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [yi, xi] = ring[i],
        [yj, xj] = ring[j];
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi)
        inside = !inside;
    }
  });
  return inside;
}
function ensureDistShapes() {
  if (_distShapes) return Promise.resolve(_distShapes);
  if (_distLoading) return _distLoading;
  _distLoading = loadDistrictShapes().then((all) => {
    _distLoading = null;
    if (!all) return null;
    const out = {};
    URBAN_DISTRICTS.forEach((name) => {
      const rings = all[name];
      if (!rings) return;
      const poly = L.polygon(rings, {
        pane: 'districts',
        color: DISTRICT_COLORS[name],
        fillColor: DISTRICT_COLORS[name],
      });
      poly.on('click', () => {
        if (adding || plLevel() === 'spots') return;
        if (_distOn) openDistSheet('a:' + name);
        else plZoomArea(name);
      });
      distPolys.addLayer(poly);
      out[name] = { rings, bounds: poly.getBounds(), poly };
    });
    _distShapes = out;
    return out;
  });
  return _distLoading;
}
// The circles: what each stands for, and where it sits. Counts follow the
// filters, the search and the Where chip, like the spots they stand in for.
function plGroups(level) {
  const groups = new Map();
  visibleSpots().forEach((s) => {
    const prov = spotProvince(s) || 'Vietnam';
    const p = level === 'place' ? placeOf(s) : null;
    const key = p ? 'i:' + p.id : 'p:' + prov;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { key, name: p ? p.name : prov, prov, place: p, spots: [] }));
    g.spots.push(s);
  });
  groups.forEach((g) => {
    if (g.place && g.place.province === 'Hanoi' && g.place.lat != null) {
      g.lat = g.place.lat; // a point well inside the old district
      g.lng = g.place.lng;
    } else if (!g.place && g.prov === 'Hanoi' && level === 'prov') {
      g.lat = HANOI[0];
      g.lng = HANOI[1];
    } else {
      g.lat = g.spots.reduce((a, s) => a + s.lat, 0) / g.spots.length;
      g.lng = g.spots.reduce((a, s) => a + s.lng, 0) / g.spots.length;
    }
  });
  return [...groups.values()];
}
// The dashed ones: northern provinces with no spots at all (and, at city zoom,
// Hanoi's areas with none). Only while nothing narrows the map, where they'd be noise.
function plEmpties(level) {
  if (_where || activeFilterNames().length || searchFold(val('searchBox'))) return [];
  const c = plCounts();
  const out = [];
  NORTH_PROVINCES.forEach((pr) => {
    if (c.prov[pr]) return;
    const first = plApproved().find((p) => p.province === pr && p.lat != null);
    if (first) out.push({ prov: pr, name: pr, lat: first.lat, lng: first.lng });
  });
  if (level === 'place')
    plApproved().forEach((p) => {
      if (p.province === 'Hanoi' && p.lat != null && !c.place[p.id])
        out.push({ prov: 'Hanoi', name: p.name, place: p, lat: p.lat, lng: p.lng });
    });
  return out;
}
// Where you've been (signed in, once your check-ins are known): Hanoi areas by
// name and places by id. null when signed out.
function plBeen() {
  if (!cur || !myVisitsKnown(cur.id)) return null;
  return { areas: districtVisits(cur.id), places: placeVisits(cur.id) };
}
function plCircleHTML(g, been) {
  const n = g.spots ? g.spots.length : 0;
  const empty = !n;
  const sz = n < 10 ? 'sm' : n < 30 ? 'md' : 'lg';
  // A tick once you've been: to this place, or anywhere in this province.
  const visited =
    !!been &&
    !empty &&
    (g.place
      ? !!been.places[g.place.id]
      : Object.keys(been.places).some((id) => (_plById[id] || {}).province === g.prov));
  return (
    '<div class="pcirc pc-' +
    (empty ? 'empty' : sz) +
    '" role="button" aria-label="' +
    esc(g.name) +
    (empty ? ', no spots yet' : ', ' + nSpots(n) + (_distOn && !g.zoomIn ? '' : ', zoom in')) +
    '"><span class="pc-dot">' +
    (empty ? '+' : n) +
    (visited ? '<span class="pc-been" aria-hidden="true">' + ic('confirm') + '</span>' : '') +
    '</span><span class="pc-lbl">' +
    esc(g.name) +
    '</span></div>'
  );
}
function plRender() {
  plLayer.clearLayers();
  const lvl = plLevel();
  _plLvl = lvl;
  plOutlines(lvl === 'place' || lvl === 'dist');
  if (lvl === 'distprov') return distRender(true);
  plCardSync();
  if (lvl === 'dist') return distRender();
  if (lvl === 'spots') return;
  const been = plBeen();
  const mk = (g, onTap, z) => {
    const m = L.marker([g.lat, g.lng], {
      icon: L.divIcon({ className: 'pc-wrap', html: plCircleHTML(g, been), iconSize: null }),
      keyboard: true,
      title: g.name,
      riseOnHover: true,
      zIndexOffset: z,
    });
    m.on('click', onTap);
    m._plN = g.spots ? g.spots.length : 0;
    plLayer.addLayer(m);
  };
  // Busier circles on top, so their names stay readable; dashed ones underneath.
  plEmpties(lvl).forEach((g) => mk(g, () => plEmptyOpen(g), -1000));
  plGroups(lvl).forEach((g) => mk(g, () => plTap(g), 1000 + g.spots.length * 100));
  plDeclutterSoon();
}
// Now, and again once the pins have finished sliding to the new zoom (the
// cluster layer animates every marker on the map for 0.3s after a zoom).
let _plDeclT = null;
function plDeclutterSoon() {
  plDeclutter();
  clearTimeout(_plDeclT);
  _plDeclT = setTimeout(plDeclutter, 380);
}
// Circles that would sit on a busier one keep the count and lose the name. A
// dashed one that would hide under a circle with spots waits for a closer zoom.
function plDeclutter() {
  const ms = [];
  plLayer.eachLayer((m) => m._icon && ms.push(m));
  ms.forEach((m) => {
    m._icon.style.display = '';
    const p = m._icon.querySelector('.pcirc, .dpin');
    if (p) p.classList.remove('pc-c', 'dpin-c');
  });
  ms.sort((a, b) => b._plN - a._plN);
  const placed = [];
  const hits = (r) =>
    placed.some((q) => r.left < q.right + 2 && r.right > q.left - 2 && r.top < q.bottom + 2 && r.bottom > q.top - 2);
  ms.forEach((m) => {
    const p = m._icon.querySelector('.pcirc, .dpin');
    if (!p) return;
    let r = p.getBoundingClientRect();
    // A district's pin shrinks to its count (or tick); an empty one to a dashed dot.
    if (p.classList.contains('dpin')) {
      if (hits(r)) {
        p.classList.add('dpin-c');
        r = p.getBoundingClientRect();
      }
      placed.push(r);
      return;
    }
    if (hits(r)) {
      const dot = p.querySelector('.pc-dot').getBoundingClientRect();
      if (!m._plN && hits(dot)) {
        m._icon.style.display = 'none';
        return;
      }
      p.classList.add('pc-c');
      r = dot;
    }
    placed.push(r);
  });
}
// Hanoi's old districts, outlined at city zoom: tinted where you've been
// (signed in), dashed where there are no spots yet.
function plOutlines(on) {
  if (!on) {
    map.removeLayer(distPolys);
    return;
  }
  if (!_distShapes) {
    ensureDistShapes().then((ok) => ok && /^(place|dist)$/.test(plLevel()) && plOutlines(true));
    return;
  }
  if (!map.hasLayer(distPolys)) distPolys.addTo(map);
  const c = plCounts();
  const been = plBeen();
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  const tint = dark ? 0.8 : 1;
  Object.entries(_distShapes).forEach(([name, d]) => {
    const p = plHanoiPlace(name);
    const n = p ? c.place[p.id] || 0 : 0;
    d.poly.setStyle(
      !n
        ? { weight: 1.5, opacity: 0.85, dashArray: '5 5', fillOpacity: 0 }
        : been && been.areas[name]
          ? { weight: 2, opacity: 0.9, dashArray: null, fillOpacity: 0.25 * tint }
          : { weight: 1.2, opacity: 0.75, dashArray: null, fillOpacity: 0.1 * tint },
    );
  });
}
// Zooms in on spots: far enough to show them when minZ is set.
function plZoomTo(list, minZ) {
  if (!list.length) return;
  map.invalidateSize();
  const pad = L.point(40, isPhoneLayout() ? 120 : 40);
  if (list.length === 1) {
    map.setView([list[0].lat, list[0].lng], Math.max(minZ || 0, 15), { animate: !motionReduced() });
    return;
  }
  const b = L.latLngBounds(list.map((s) => [s.lat, s.lng]));
  const z = Math.min(16, Math.max(minZ || 0, map.getBoundsZoom(b, false, pad)));
  map.setView(b.getCenter(), z, { animate: !motionReduced() });
}
function plTap(g) {
  plZoomTo(g.spots, g.place ? PL_SPOT_Z : 0);
}
// One of Hanoi's areas: its spots, else the area itself, at street level.
function plZoomArea(name) {
  const p = plHanoiPlace(name);
  const list = visibleSpots().filter((s) => p && placeOf(s) === p);
  if (list.length) return plZoomTo(list, PL_SPOT_Z);
  const d = _distShapes && _distShapes[name];
  if (d) map.fitBounds(d.bounds, { maxZoom: 15, animate: !motionReduced() });
  else if (p && p.lat != null) map.setView([p.lat, p.lng], 14);
}
// A dashed circle: nothing here yet, so offer to add the first.
function plEmptyOpen(g) {
  window._plEmpty = g;
  const known = g.place
    ? ''
    : plApproved()
        .filter((p) => p.province === g.prov)
        .map((p) => p.name)
        .join(', ');
  modal(
    '<div class="ff-grab" aria-hidden="true"></div>' +
      '<div class="wp-head"><h2 class="wp-title">' +
      esc(g.place ? g.name + ', Hanoi' : g.name) +
      '</h2>' +
      WP_CLOSE +
      '</div>' +
      '<p class="wp-sub">No spots here yet</p>' +
      '<p>Been for a bia hơi here? Add the first spot and put the place on the map.</p>' +
      (known ? '<p class="small" style="font-size:13px">Places here: ' + esc(known) + '</p>' : '') +
      '<button type="button" class="btn-gold" style="width:100%" onclick="plEmptyAdd()">' +
      ic('addspot-full') +
      ' Add the first</button>' +
      '<button type="button" class="btn-line" style="width:100%;margin-top:8px" onclick="closeModal()">Not now</button>',
  );
  const m = document.getElementById('modal');
  if (m) m.classList.add('as-sheet', 'wp-sheet');
}
function plEmptyAdd() {
  const g = window._plEmpty;
  closeModal();
  if (g) map.setView([g.lat, g.lng], 16, { animate: false });
  startAdd();
}
// Zoom out until every spot shows (the "See all places" link under the list).
function plShowAll() {
  const pts = spots.filter((s) => s.status === 'active').map((s) => [s.lat, s.lng]);
  if (!pts.length) return;
  map.invalidateSize();
  map.fitBounds(L.latLngBounds(pts), {
    paddingTopLeft: [40, 40],
    paddingBottomRight: [40, isPhoneLayout() ? 120 : 40],
    animate: !motionReduced(),
  });
}
map.on('zoomend', () => {
  // Zooming well out of a district picked with See all hides its spots again.
  if (_distOn && _distFocus && map.getZoom() < _distFocus.zoom - 1) {
    _distFocus = null;
    return drawMarkers();
  }
  if (plLevel() !== _plLvl) drawMarkers(); // redraws the circles too
  else if (_plLvl !== 'spots') plDeclutterSoon();
});

/* ── The small card while places show ──
   "47 in Hanoi, 4 across the north · Tap a place to zoom in. Dashed places have
   no spots yet: add the first." Its × hides it for good on this phone. */
function plCardSync() {
  let el = document.getElementById('placesCard');
  const near = document.getElementById('nearChip');
  const show =
    plLevel() !== 'spots' &&
    !_distOn &&
    !adding &&
    !window._editPin &&
    !lsGet('bhPlacesCardOff') &&
    !(near && !near.hidden);
  if (!show) {
    if (el) el.hidden = true;
    return;
  }
  const c = { hanoi: 0, north: 0, south: 0 };
  visibleSpots().forEach((s) => {
    const pr = spotProvince(s);
    if (pr === 'Hanoi') c.hanoi++;
    else if (NORTH_PROVINCES.includes(pr)) c.north++;
    else c.south++;
  });
  const parts = [
    c.hanoi ? c.hanoi + ' in Hanoi' : '',
    c.north ? c.north + ' across the north' : '',
    c.south ? c.south + ' further south' : '',
  ].filter(Boolean);
  if (!parts.length) {
    if (el) el.hidden = true;
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.id = 'placesCard';
    el.className = 'places-card';
    el.setAttribute('role', 'status');
    const main = document.querySelector('.main');
    if (!main) return;
    main.appendChild(el);
  }
  const dashed = plEmpties(plLevel()).length > 0;
  el.innerHTML =
    '<p><b>' +
    parts.join(', ') +
    '</b> · Tap a place to zoom in.' +
    (dashed ? ' Dashed places have no spots yet: add the first.' : '') +
    '</p><button type="button" class="places-card-x" onclick="plCardOff()" aria-label="Hide this tip">' +
    ic('close') +
    '</button>';
  el.hidden = false;
}
function plCardOff() {
  lsSet('bhPlacesCardOff', '1');
  const el = document.getElementById('placesCard');
  if (el) popHide(el, () => (el.hidden = true));
}

/* ── The Districts view: the layers button (top right of the map) ──
   A second way to see the map, at any zoom: Hanoi's 12 old districts outlined
   and tinted, with a count pin each (dashed when empty), and beyond them the
   place circles and the dashed northern provinces. Tapping one opens its sheet.
   Spots stays the default; the choice is remembered on this phone. */
// var, not let: drawMarkers can read these before this part of the file runs.
var _distOn = lsGet('bhLayer') === 'districts';
var _distFocus = null; // { key, zoom }: that district's spots show on the map
// The key a spot is counted under: 'a:Tây Hồ' for Hanoi's 12, 'i:<place id>' for
// any other approved place, 'p:<province>' for a spot still without one.
function distKeyOf(s) {
  const p = placeOf(s);
  if (p) return p.province === 'Hanoi' && URBAN_DISTRICTS.includes(p.name) ? 'a:' + p.name : 'i:' + p.id;
  return 'p:' + (spotProvince(s) || 'Vietnam');
}
// What a key stands for: its name, colour and where its pin goes.
function distInfo(key) {
  const k = String(key || '');
  const v = k.slice(2);
  if (k.startsWith('a:')) {
    const p = plHanoiPlace(v);
    return { key: k, name: v, title: v, color: DISTRICT_COLORS[v] || 'var(--gold)', where: p ? { id: p.id } : null, lat: p && p.lat, lng: p && p.lng };
  }
  if (k.startsWith('i:')) {
    const p = _plById[+v];
    if (!p) return null;
    return { key: k, name: p.name, title: placeLabel(p), color: 'var(--gold)', where: { id: p.id }, lat: p.lat, lng: p.lng };
  }
  if (!k.startsWith('p:') || !v) return null;
  const c = whereCentre({ prov: v });
  return { key: k, name: v, title: v, color: 'var(--gold)', where: PROVINCES.includes(v) ? { prov: v } : null, lat: c && c.lat, lng: c && c.lng };
}
// Per key: the spots passing the filters, every spot not closed for good, and
// (signed in, once your check-ins are known) where you've been.
function distStats() {
  const shown = {},
    all = {};
  const add = (o, s) => {
    const k = distKeyOf(s);
    (o[k] || (o[k] = [])).push(s);
  };
  visibleSpots().forEach((s) => add(shown, s));
  spots.forEach((s) => s.status !== 'perm_closed' && add(all, s));
  const been = cur && myVisitsKnown(cur.id) ? visitsBy(cur.id, distKeyOf) : null;
  return { shown, all, been };
}
function distLook(key, st) {
  if (!(st.all[key] || []).length) return 'empty';
  if (!st.been || st.been[key]) return 'been'; // signed out: everything in colour
  return 'notyet';
}
function distPinHTML(name, st) {
  const key = 'a:' + name;
  const look = distLook(key, st);
  const n = (st.shown[key] || []).length;
  const visited = look === 'been' && st.been;
  const mark = visited
    ? '<span class="dpin-mark" aria-hidden="true">' + ic('confirm') + '</span>'
    : look === 'empty'
      ? ''
      : '<span class="dpin-n">' + n + '</span>';
  const sub = visited ? 'Visited · ' + nSpots(n) : look === 'empty' ? 'No spots yet' : '';
  return (
    '<div class="dpin dpin-' +
    look +
    '" style="--dc:' +
    DISTRICT_COLORS[name] +
    '" role="button" aria-label="' +
    esc(name) +
    ', ' +
    (look === 'empty' ? 'no spots yet' : nSpots(n)) +
    (visited ? ', visited' : '') +
    '">' +
    mark +
    '<span class="dpin-t"><b>' +
    esc(name) +
    '</b>' +
    (sub ? '<small>' + sub + '</small>' : '') +
    '</span></div>'
  );
}
// The Districts view's markers, into the same layer as the places circles.
// prov: zoomed right out (below PL_PROV_Z), Hanoi's districts and places fold into
// one "Hanoi" circle with the full count; tapping it zooms in to the districts.
function distRender(prov) {
  // Signed in: the ticks and tints need your check-ins; redraw once they're here.
  if (cur && !myVisitsKnown(cur.id))
    ensureMyVisits().then(() => _distOn && cur && myVisitsKnown(cur.id) && drawMarkers());
  const st = distStats();
  const focus = _distFocus && _distFocus.key;
  const mk = (lat, lng, html, cls, title, key, n, z) => {
    if (lat == null || lng == null || key === focus) return;
    const m = L.marker([lat, lng], {
      icon: L.divIcon({ className: cls, html, iconSize: null }),
      keyboard: true,
      title,
      riseOnHover: true,
      zIndexOffset: z,
    });
    m.on('click', () => !adding && openDistSheet(key));
    m._plN = n;
    plLayer.addLayer(m);
  };
  // Beyond Hanoi's 12: a circle per place (or province), and the dashed provinces.
  const been = st.been ? { places: {}, prov: {} } : null;
  if (been)
    Object.keys(st.been).forEach((k) => {
      if (k.startsWith('i:')) been.places[k.slice(2)] = st.been[k];
    });
  plEmpties('prov').forEach((g) =>
    mk(g.lat, g.lng, plCircleHTML(g, null), 'pc-wrap', g.name, 'p:' + g.prov, 0, -1000),
  );
  plGroups('place').forEach((g) => {
    const key = g.place ? distKeyOf(g.spots[0]) : g.key;
    if (key.startsWith('a:')) return; // drawn as a district pin below
    if (prov && g.prov === 'Hanoi') return; // inside the one Hanoi circle
    mk(g.lat, g.lng, plCircleHTML(g, been), 'pc-wrap', g.name, key, g.spots.length, 1000 + g.spots.length * 100);
  });
  if (prov) {
    const list = visibleSpots().filter((s) => spotProvince(s) === 'Hanoi');
    if (list.length) {
      const g = { name: 'Hanoi', prov: 'Hanoi', place: null, spots: list, zoomIn: true };
      const m = L.marker(HANOI, {
        icon: L.divIcon({ className: 'pc-wrap', html: plCircleHTML(g, been), iconSize: null }),
        keyboard: true,
        title: 'Hanoi',
        riseOnHover: true,
        zIndexOffset: 1000 + list.length * 100,
      });
      m.on('click', () => !adding && distZoomHanoi(list));
      m._plN = list.length;
      plLayer.addLayer(m);
    }
    return plDeclutterSoon();
  }
  // Hanoi's 12 districts: a pin each, dashed when there's nothing there yet.
  URBAN_DISTRICTS.forEach((name) => {
    const p = plHanoiPlace(name);
    if (!p) return;
    const n = (st.shown['a:' + name] || []).length;
    mk(p.lat, p.lng, distPinHTML(name, st), 'dpin-wrap', name, 'a:' + name, n, 2000 + n * 100);
  });
  plDeclutterSoon();
}
// The Hanoi circle: in to where its districts' pins show (at least PL_PROV_Z).
function distZoomHanoi(list) {
  plZoomTo(list, PL_PROV_Z + 2);
}
function markLayersBtn() {
  const b = document.getElementById('layersBtn');
  if (!b) return;
  b.classList.toggle('on', !!_distOn);
  b.setAttribute('aria-pressed', _distOn ? 'true' : 'false');
  b.title = _distOn ? 'Districts view is on. Tap to see spots' : 'Show districts';
}
// The layers button: Districts on, or back to the spots.
function toggleDistricts() {
  setDistricts(!_distOn);
  showToast(_distOn ? 'Districts view. Tap a district or place to see its spots.' : 'Back to the spots.', 2600);
}
function setDistricts(on) {
  _distOn = !!on;
  _distFocus = null;
  lsSet('bhLayer', _distOn ? 'districts' : null);
  markLayersBtn();
  if (_distOn) {
    ensureDistShapes();
    if (cur) ensureMyVisits().then(() => _distOn && drawMarkers());
  }
  drawMarkers();
}
const LayersCtl = L.Control.extend({
  options: { position: 'topright' },
  onAdd() {
    const el = L.DomUtil.create('div', 'layers-ctl');
    el.innerHTML =
      '<button type="button" class="layers-btn" id="layersBtn" onclick="toggleDistricts()" aria-label="Districts view" aria-pressed="false">' +
      ic('layers') +
      '<span class="lb-lbl" aria-hidden="true">Districts</span></button>';
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
    return el;
  },
});
map.addControl(new LayersCtl());
markLayersBtn();

/* ── The district sheet (the same bottom sheet as spots) ── */
function distFiltersOn() {
  return activeFilterNames().length > 0 || !!searchFold(val('searchBox'));
}
// The spot to suggest: the nearest you haven't tried, else the newest.
function distPick(key, me) {
  const st = distStats();
  const tried = st.been && st.been[key] ? st.been[key].spots : new Set();
  const pool = (st.shown[key] || []).filter((s) => s.status === 'active' && !tried.has(s.id));
  if (!pool.length) return null;
  if (me) {
    let best = null,
      bd = Infinity;
    pool.forEach((s) => {
      const d = dist(me[0], me[1], s.lat, s.lng);
      if (d < bd) {
        bd = d;
        best = s;
      }
    });
    return { s: best, km: bd };
  }
  const t = (s) => Date.parse(s.createdAt || '') || 0;
  return { s: pool.slice().sort((a, b) => t(b) - t(a))[0], km: null };
}
function distPickHTML(key, me) {
  if (!cur) return '';
  const st = distStats();
  const pick = distPick(key, me);
  if (!pick)
    return st.been && st.been[key] && !distFiltersOn()
      ? '<div class="dsv-near">You\'ve tried every spot here. Nice work.</div>'
      : '';
  return pick.km != null
    ? '<div class="dsv-near">The nearest spot here you haven\'t tried is <b>' + fmtDist(pick.km) + '</b> away.</div>'
    : '';
}
function distBtnsHTML(key, me) {
  const pick = cur ? distPick(key, me) : null;
  const k = esc(jsStr(key));
  return (
    '<div class="dsv-btns">' +
    (pick
      ? '<button type="button" class="btn-gold" onclick="distShowPick(\'' + k + '\')">Show me the nearest spot you haven\'t tried</button>'
      : '') +
    '<button type="button" class="btn-line" onclick="distSeeAll(\'' + k + '\')">See all</button></div>'
  );
}
function distSheetHTML(key, me) {
  const d = distInfo(key);
  const st = distStats();
  const all = (st.all[key] || []).length;
  const n = (st.shown[key] || []).length;
  const k = esc(jsStr(key));
  const head =
    '<div class="panel dsv" data-district="' +
    esc(key) +
    '" style="--dc:' +
    d.color +
    '"><button type="button" class="dsv-x" onclick="distSheetClose()" aria-label="Close">' +
    ic('close') +
    '</button><h2 class="dsv-name"><span class="dsv-dot" aria-hidden="true"></span>' +
    esc(d.title) +
    '</h2>';
  if (!all)
    return (
      head +
      emptyStateHTML({
        icon: ic('pin'),
        title: 'No spots yet',
        text: 'No bia hơi here yet. Know one? Add the first.',
        cta: 'Add the first',
        onclick: "distAddFirst('" + k + "')",
      }) +
      '</div>'
    );
  const v = st.been && st.been[key];
  const count = distFiltersOn()
    ? nSpots(n) + ' match' + (n === 1 ? 'es' : '') + ' your filters'
    : nSpots(n) + ' here';
  const been = !st.been
    ? ''
    : v
      ? v.times === 1
        ? "You've been once"
        : "You've been " + v.times + ' times'
      : "You haven't been yet";
  const tried = v ? st.all[key].filter((s) => v.spots.has(s.id)).length : 0;
  return (
    head +
    '<div class="dsv-meta">' +
    count +
    (been ? ' · ' + been : '') +
    '</div>' +
    (st.been
      ? '<div class="dsv-bar" role="progressbar" aria-label="Spots tried" aria-valuemin="0" aria-valuemax="' +
        all +
        '" aria-valuenow="' +
        tried +
        '"><span style="width:' +
        Math.round((tried / all) * 100) +
        '%"></span></div><div class="dsv-prog">' +
        tried +
        ' of ' +
        nSpots(all) +
        ' tried</div>'
      : '') +
    '<div class="dsv-pick">' +
    distPickHTML(key, me) +
    '</div><div class="dsv-btnbox">' +
    distBtnsHTML(key, me) +
    '</div></div>'
  );
}
// Your position if you've already allowed location (never asks).
function distKnownPos() {
  return window._me || (_distMe && Date.now() - _distMe.t < 120000 ? _distMe.p : null);
}
async function openDistSheet(key) {
  const d = distInfo(key);
  if (!d) return;
  clearMarkerHighlight();
  window._peekSpotId = null;
  const sb = document.getElementById('sidebar');
  const body = document.getElementById('sidebarBody');
  if (cur) await ensureMyVisits();
  navPush('dist:' + key);
  body.innerHTML = distSheetHTML(key, distKnownPos());
  if (svMobile()) {
    if (!svShown(sb)) svSlideOnly(sb);
    sb.classList.remove('open');
    sb.classList.add('peek');
    sb.scrollTop = 0;
    setSheetDim('peek');
    const isl = document.getElementById('floatingIsland');
    if (isl) isl.style.display = 'none';
    // Keep the district's pin above the sheet, as for a spot.
    if (d.lat != null)
      setTimeout(() => {
        const pt = map.latLngToContainerPoint([d.lat, d.lng]);
        if (pt.y > innerHeight * 0.45)
          map.panBy([0, pt.y - innerHeight * 0.3], { animate: !motionReduced(), duration: 0.3 });
      }, 300);
  }
  // Location already allowed: the distance arrives once the position does.
  if (!cur || distKnownPos()) return;
  const me = await distMyPos();
  if (!me) return;
  const box = document.querySelector('#sidebarBody .dsv[data-district="' + CSS.escape(key) + '"]');
  if (!box) return;
  box.querySelector('.dsv-pick').innerHTML = distPickHTML(key, me);
  box.querySelector('.dsv-btnbox').innerHTML = distBtnsHTML(key, me);
}
function distSheetClose() {
  if (svMobile()) closeSpotSheet();
  else bhBack();
}
// Asks for your location here (a tap, so the browser may ask), then shows the
// nearest spot you haven't tried; without it, the newest.
function distShowPick(key) {
  const go = (me) => {
    const pick = distPick(key, me);
    if (!pick) return;
    const s = pick.s;
    if (!me) showToast("Couldn't get your location, so here's the newest spot you haven't tried.", 3500);
    map.setView([s.lat, s.lng], Math.max(map.getZoom(), 16), { animate: false });
    _distFocus = { key, zoom: map.getZoom() };
    drawMarkers();
    if (svMobile()) peekDetail(s.id);
    else showDetail(s.id);
  };
  const known = distKnownPos();
  if (known || !navigator.geolocation) return go(known);
  navigator.geolocation.getCurrentPosition(
    (p) => {
      _distMe = { p: [p.coords.latitude, p.coords.longitude], t: Date.now() };
      go(_distMe.p);
    },
    () => go(null),
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 120000 },
  );
}
// The list, filtered to this district or place, with its spots on the map.
function distSeeAll(key) {
  const d = distInfo(key);
  if (!d || !d.where) return;
  if (svMobile()) closeSpotSheet();
  window._wpView = 'list';
  _where = d.where;
  saveFilters();
  frameWhere();
  _distFocus = { key, zoom: map.getZoom() };
  navPush('list');
  openSidebar();
  renderList();
}
function distAddFirst(key) {
  const d = distInfo(key);
  if (svMobile()) closeSpotSheet();
  if (d && d.lat != null) map.setView([d.lat, d.lng], 15, { animate: false });
  startAdd();
}

/* ── Desktop: hide or show the side panel (top right of the map) ── */
const SideCtl = L.Control.extend({
  options: { position: 'topright' },
  onAdd() {
    const el = L.DomUtil.create('div', 'side-ctl');
    el.innerHTML = '<button type="button" class="layers-btn" id="sideToggle" onclick="toggleSidebarHidden()"></button>';
    L.DomEvent.disableClickPropagation(el);
    return el;
  },
});
map.addControl(new SideCtl());
sideToggleSync();

// Your position, only if you've already allowed location: never asks.
let _distMe = null;
async function distMyPos() {
  if (window._me) return window._me;
  if (_distMe && Date.now() - _distMe.t < 120000) return _distMe.p;
  try {
    if (!navigator.permissions || !navigator.geolocation) return null;
    const st = await navigator.permissions.query({ name: 'geolocation' });
    if (st.state !== 'granted') return null;
  } catch (e) {
    return null;
  }
  return new Promise((res) =>
    navigator.geolocation.getCurrentPosition(
      (p) => {
        _distMe = { p: [p.coords.latitude, p.coords.longitude], t: Date.now() };
        res(_distMe.p);
      },
      () => res(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 120000 },
    ),
  );
}
// From a passport stamp or the suggestion card: zoom in on an area or place.
function openDistrictOn(name) {
  if (svMobile()) closeSidebar();
  _navStack = [];
  _navSig = '';
  const id = +String(name).replace(/^i:/, '');
  if (/^i:/.test(String(name)) && _plById[id]) {
    const p = _plById[id];
    const list = visibleSpots().filter((s) => placeOf(s) === p);
    if (list.length) return plZoomTo(list, PL_SPOT_Z);
    if (p.lat != null) map.setView([p.lat, p.lng], 14);
    return;
  }
  plZoomArea(name);
}

/* ── Passport (your own profile only) ──
   Hanoi's 12 areas first (the count behind City-Wide and Deep in the Districts),
   then every other place you've checked in or reviewed at, anywhere in Vietnam. */
function ppStampHTML(name, color, d, n, target, tilt, aria) {
  const sub = d ? 'First visit<br><b>' + fmtVisitDate(d.first) + '</b>' : n ? nSpots(n) : 'No spots yet';
  return (
    '<button type="button" class="pp-stamp' +
    (d ? ' pp-been' : '') +
    '" style="--dc:' +
    color +
    ';--tilt:' +
    tilt +
    'deg" onclick="openDistrictOn(\'' +
    esc(target) +
    '\')" aria-label="' +
    esc(aria || name) +
    ', ' +
    sub.replace('<br><b>', ' ').replace('</b>', '') +
    '. Show on the map"><span class="pp-name">' +
    esc(name) +
    '</span><span class="pp-sub">' +
    sub +
    '</span></button>'
  );
}
function passportHTML(uid) {
  const v = districtVisits(uid);
  const pv = placeVisits(uid);
  const been = URBAN_DISTRICTS.filter((d) => v[d]).length;
  const total = URBAN_DISTRICTS.length;
  const c = plCounts();
  const tilts = [-4, 3, -2, 4, -3, 2];
  const hanoi = districtsAlpha()
    .map((name, i) => {
      const p = plHanoiPlace(name);
      return ppStampHTML(name, DISTRICT_COLORS[name], v[name], p ? c.place[p.id] || 0 : 0, name, tilts[i % tilts.length]);
    })
    .join('');
  // Everywhere else you've been: Outer Hanoi and places beyond Hanoi, oldest first.
  const others = Object.keys(pv)
    .map((id) => _plById[id])
    .filter((p) => p && !(p.province === 'Hanoi' && URBAN_DISTRICTS.includes(p.name)))
    .sort((a, b) => pv[a.id].first - pv[b.id].first);
  const beyond = others
    .map((p, i) =>
      ppStampHTML(p.name, 'var(--gold)', pv[p.id], 0, 'i:' + p.id, tilts[(i + 3) % tilts.length], placeLabel(p)),
    )
    .join('');
  const placesN = been + others.length;
  return (
    '<div class="sec pp-head"><span>' +
    ic('areas') +
    ' Passport</span><span class="pp-count">' +
    placesN +
    ' place' +
    (placesN === 1 ? '' : 's') +
    '</span></div>' +
    '<div class="pp-sub-head"><span>Hanoi</span><span>' +
    been +
    ' of ' +
    total +
    ' areas</span></div>' +
    '<div class="pp-bar" aria-hidden="true"><span style="width:' +
    Math.round((been / total) * 100) +
    '%"></span></div>' +
    '<div class="pp-grid">' +
    hanoi +
    '</div>' +
    '<div class="pp-sub-head"><span>Beyond Hanoi\'s 12 areas</span><span>' +
    others.length +
    '</span></div>' +
    (beyond
      ? '<div class="pp-grid">' + beyond + '</div>'
      : '<p class="pp-note" style="margin-top:4px">Outer Hanoi, Cát Bà, Sa Pa… Check in or review a spot somewhere new and its place gets a stamp here.</p>') +
    '<p class="pp-note">A place is stamped the first time you check in or review there. Hanoi\'s 12 areas count toward the City-Wide and Deep in the Districts badges. Tap a stamp to see it on the map. Only you see your passport.</p>'
  );
}

/* ── The stamp moment: your first check-in or review in a new place ──
   Plays after the save and before any badge popup (showBadgeToast waits for it). */
let _stampP = Promise.resolve();
// The places you'd been to before (ids), for the stamp. null when unknown.
function myBeenSet() {
  if (!cur || !myVisitsKnown(cur.id)) return null;
  return new Set(Object.keys(placeVisits(cur.id)).map(Number));
}
function districtStampIfNew(s, before, kind, delay) {
  const p = placeOf(s);
  if (!cur || !before || !p || before.has(p.id)) return;
  _stampP = new Promise((res) =>
    setTimeout(
      () =>
        momentsWait()
          .then(() => showDistrictStamp(p, kind))
          .then(res),
      motionReduced() ? 0 : delay || 0,
    ),
  );
}
function showDistrictStamp(p, kind) {
  return new Promise((res) => {
    const old = document.getElementById('stampCard');
    if (old) old.remove();
    const urban = p.province === 'Hanoi' && URBAN_DISTRICTS.includes(p.name);
    const cap = urban
      ? '<b>' + urbanVisited(cur.id).length + ' of ' + URBAN_DISTRICTS.length + '</b> Hanoi areas in your passport.'
      : (() => {
          const n = Object.keys(placeVisits(cur.id)).length;
          return '<b>' + n + ' place' + (n === 1 ? '' : 's') + '</b> in your passport.';
        })();
    const el = document.createElement('div');
    el.id = 'stampCard';
    el.className = 'moment-card stamp-card';
    el.setAttribute('role', 'status');
    el.innerHTML =
      '<span class="bh-reward stamp-reward"><span class="dstamp" style="--dc:' +
      (urban ? DISTRICT_COLORS[p.name] : 'var(--gold)') +
      '"><span class="dstamp-k">New place!</span><span class="dstamp-n">' +
      esc(p.name) +
      '</span><span class="dstamp-d">' +
      fmtVisitDate(Date.now()) +
      '</span></span></span>' +
      '<div class="stamp-cap">First ' +
      (kind === 'review' ? 'review' : 'check-in') +
      ' in ' +
      esc(urban ? p.name : placeLabel(p)) +
      '.<br>' +
      cap +
      '</div>';
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    if (!motionReduced()) playOn(el.querySelector('.stamp-reward'), 'is-district');
    plRender();
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => {
        el.remove();
        res();
      }, 350);
    }, 3400);
  });
}

/* ── Try somewhere new: a quiet card in Latest for regulars ──
   Signed in, check-ins and reviews spanning 3+ weeks, 5+ in all, and 3 or fewer
   districts. At most once a month; Not now hides it for a month; Don't suggest this
   (or the Settings switch) stops it. Remembered on this phone. */
const SUGGEST_MONTH = 30 * 24 * 3600 * 1000;
function distSuggestOn() {
  return lsGet('bhDistSuggest') !== 'off';
}
// The switch on the Settings page.
function toggleDistSuggest() {
  lsSet('bhDistSuggest', distSuggestOn() ? 'off' : null);
  const b = document.getElementById('setSuggest');
  if (!b) return;
  const on = distSuggestOn();
  b.setAttribute('aria-checked', on ? 'true' : 'false');
  const sw = b.querySelector('.dm-switch');
  if (sw) sw.classList.toggle('on', on);
}
async function distSuggestion() {
  if (!cur || !distSuggestOn()) return null;
  const now = Date.now();
  if (now < (+lsGet('bhDistCardHideUntil') || 0)) return null;
  // Once a month: keep showing it for the day it first appears, then a month off.
  const shown = +lsGet('bhDistCardShown') || 0;
  if (shown && now - shown > 24 * 3600 * 1000 && now - shown < SUGGEST_MONTH) return null;
  if (!(await ensureMyVisits())) return null;
  const times = [];
  _myVisitCheckins.list.forEach((c) => c.t && times.push(c.t));
  spots.forEach((s) =>
    s.reviews.forEach((r) => {
      if (r.userId !== cur.id) return;
      const t = Date.parse(r.createdAt || r.when || '');
      if (t) times.push(t);
    }),
  );
  if (times.length < 5) return null;
  if (Math.max(...times) - Math.min(...times) < 21 * 24 * 3600 * 1000) return null;
  const v = districtVisits(cur.id);
  const urban = URBAN_DISTRICTS.filter((d) => v[d]);
  if (!urban.length || urban.length > 3) return null;
  const home = urban.slice().sort((a, b) => v[b].times - v[a].times)[0];
  const open = {};
  spots.forEach((s) => {
    if (s.status === 'active' && URBAN_DISTRICTS.includes(s.district) && !v[s.district])
      (open[s.district] = open[s.district] || []).push(s);
  });
  const names = Object.keys(open);
  if (!names.length) return null;
  const me = window._me || (await distMyPos());
  const near = (d) =>
    me ? Math.min(...open[d].map((s) => dist(me[0], me[1], s.lat, s.lng))) : null;
  names.sort((a, b) => (me ? near(a) - near(b) : 0) || open[b].length - open[a].length);
  const pick = names[0];
  if (!shown || now - shown >= SUGGEST_MONTH) lsSet('bhDistCardShown', now);
  return { home, pick, n: open[pick].length, km: near(pick) };
}
function distSuggestHTML(x) {
  return (
    '<div class="dsug" id="distSuggest" style="--dc:' +
    DISTRICT_COLORS[x.pick] +
    '"><div class="dsug-t"><span class="dsug-dot" aria-hidden="true"></span>Fancy somewhere new?</div>' +
    '<p>You know ' +
    esc(x.home) +
    ' well. ' +
    esc(x.pick) +
    ' has ' +
    nSpots(x.n) +
    // No distance when it's unknown or right on top of you ("0 m away" reads oddly).
    (x.km != null && x.km >= 0.05 ? ', the nearest ' + fmtDist(x.km) + ' away.' : '.') +
    '</p><div class="dsug-btns">' +
    '<button type="button" class="btn-dark btn-sm" onclick="openDistrictOn(\'' +
    esc(x.pick) +
    '\')">Show me</button>' +
    '<button type="button" class="dsug-link" onclick="distSuggestHide(false)">Not now</button>' +
    '<button type="button" class="dsug-link dsug-quiet" onclick="distSuggestHide(true)">Don\'t suggest this</button>' +
    '</div></div>'
  );
}
function distSuggestHide(never) {
  if (never) lsSet('bhDistSuggest', 'off');
  else lsSet('bhDistCardHideUntil', Date.now() + SUGGEST_MONTH);
  const el = document.getElementById('distSuggest');
  if (el) popHide(el, () => el.remove());
  showToast(
    never
      ? 'No more area suggestions. You can turn them back on in Settings.'
      : "OK, we won't suggest an area for a month.",
    3500,
  );
}

/* ============================================================
   MODAL / SIDEBAR — UI overlay helpers
   ============================================================ */
function modal(html) {
  modalRemove(); // one pop-up replacing another keeps its Back entry
  navPush('modal');
  window._modalReturnFocus = document.activeElement;
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.id = 'modal';
  bg.onclick = (e) => {
    if (e.target === bg) closeModal();
  };
  bg.innerHTML =
    '<div class="modal" role="dialog" aria-modal="true" tabindex="-1">' +
    html +
    '</div>';
  document.body.appendChild(bg);
  const _mc = bg.querySelector('.modal');
  if (_mc) _mc.focus();
}
// Closing a pop-up with its own button (X, Close, Cancel, or after an action)
// also removes the Back entry it added. Back itself uses modalRemove().
function closeModal() {
  modalRemove();
  if (_navSig === 'modal' || _navSig === 'admin') navTrim(1);
}
function modalRemove() {
  const m = document.getElementById('modal');
  if (m) m.remove();
  if (window._modalReturnFocus && window._modalReturnFocus.focus) {
    try {
      window._modalReturnFocus.focus();
    } catch (e) {}
  }
  window._modalReturnFocus = null;
}
/* ── Animations setting: Follow system (default), On, Off ──
   A class on <html> (motion-system / motion-on / motion-off) decides whether
   the reduced-motion rules in styles.css apply. index.html sets it before
   the page draws, so there's no flash of the wrong state. The splash always
   animates whatever this says. */
const MOTION_KEY = 'bhMotion';
const MOTION_MODES = [
  ['system', 'Follow system'],
  ['on', 'On'],
  ['off', 'Off'],
];
function getMotion() {
  let m = 'system';
  try {
    m = localStorage.getItem(MOTION_KEY) || 'system';
  } catch (e) {}
  return MOTION_MODES.some((x) => x[0] === m) ? m : 'system';
}
function applyMotion(m) {
  const h = document.documentElement;
  MOTION_MODES.forEach((x) => h.classList.remove('motion-' + x[0]));
  h.classList.add('motion-' + m);
}
function setMotion(m) {
  if (!MOTION_MODES.some((x) => x[0] === m)) return;
  try {
    localStorage.setItem(MOTION_KEY, m);
  } catch (e) {}
  applyMotion(m);
  document.querySelectorAll('#motionSeg [data-motion]').forEach((b) => {
    const on = b.getAttribute('data-motion') === m;
    b.setAttribute('data-on', on ? '1' : '0');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}
// For motion started from JS (smooth scrolling and the like).
function motionReduced() {
  const h = document.documentElement;
  if (h.classList.contains('motion-off')) return true;
  if (h.classList.contains('motion-on')) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function motionMenuHTML() {
  const m = getMotion();
  return (
    '<div class="user-menu-row" role="group" aria-labelledby="motionLbl"><span id="motionLbl">' + ic('motion') + ' Animations</span>' +
    '<div class="motion-seg" id="motionSeg">' +
    MOTION_MODES.map(
      (x) =>
        `<button type="button" data-motion="${x[0]}" data-on="${x[0] === m ? 1 : 0}" aria-pressed="${x[0] === m}" onclick="setMotion('${x[0]}')">${x[1]}</button>`,
    ).join('') +
    '</div></div>'
  );
}
/* ── Layout setting: Auto (default), Phone, Desktop ──
   Remembered on this device, like Animations. index.html applies it before the
   page draws (window.bhLayoutApply); this re-applies it on a change, a resize or
   a rotation, and tidies up when the layout switches. */
const LAYOUT_KEY = 'bhLayout';
const LAYOUT_MODES = [
  ['auto', 'Auto'],
  ['phone', 'Phone'],
  ['desktop', 'Desktop'],
];
function getLayoutPref() {
  let m = 'auto';
  try {
    m = localStorage.getItem(LAYOUT_KEY) || 'auto';
  } catch (e) {}
  return LAYOUT_MODES.some((x) => x[0] === m) ? m : 'auto';
}
function layoutMenuHTML() {
  const m = getLayoutPref();
  return (
    '<div class="user-menu-row dr-row" role="group" aria-labelledby="layoutLbl"><span id="layoutLbl" class="dr-row-lbl">' +
    ic('layout') +
    ' Layout</span>' +
    '<div class="motion-seg" id="layoutSeg">' +
    LAYOUT_MODES.map(
      (x) =>
        `<button type="button" data-layout="${x[0]}" data-on="${x[0] === m ? 1 : 0}" aria-pressed="${x[0] === m}" onclick="setLayoutPref('${x[0]}')">${x[1]}</button>`,
    ).join('') +
    '</div></div>'
  );
}
function setLayoutPref(m) {
  if (!LAYOUT_MODES.some((x) => x[0] === m)) return;
  try {
    localStorage.setItem(LAYOUT_KEY, m);
  } catch (e) {}
  document.querySelectorAll('#layoutSeg [data-layout]').forEach((b) => {
    const on = b.getAttribute('data-layout') === m;
    b.setAttribute('data-on', on ? '1' : '0');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  layoutRefresh();
  // On a narrow screen Desktop has no room, so say why nothing changed.
  if (m === 'desktop' && isPhoneLayout())
    showToast('This screen is too narrow for the desktop layout.');
}
let _layoutWas = null;
function layoutRefresh() {
  const was = _layoutWas;
  const phone = window.bhLayoutApply ? window.bhLayoutApply() : isPhoneLayout();
  _layoutWas = phone;
  if (was === null || was === phone) {
    if (typeof map !== 'undefined') map.invalidateSize();
    return;
  }
  // Switched: reset the panel to a state that makes sense in the new layout.
  const sb = document.getElementById('sidebar');
  if (sb) {
    sb.classList.remove('peek');
    sb.style.height = '';
    sb.style.transition = '';
  }
  setSheetDim(null);
  if (!phone && sb) sb.classList.add('open');
  if (phone && sb) sb.classList.remove('open');
  const isl = document.getElementById('floatingIsland');
  if (isl) isl.style.display = '';
  setTimeout(() => map.invalidateSize(), 50);
  sideToggleSync();
}
(function () {
  let t = null;
  const later = () => {
    clearTimeout(t);
    t = setTimeout(layoutRefresh, 150);
  };
  window.addEventListener('resize', later);
  window.addEventListener('orientationchange', later);
  try {
    // A keyboard or trackpad attached to a tablet, or taken off.
    matchMedia('(hover: none) and (pointer: coarse)').addEventListener('change', later);
  } catch (e) {}
  _layoutWas = isPhoneLayout();
  layoutRefresh(); // in case the width wasn't known yet when index.html chose
})();
// Desktop: hide the side panel for a full-screen map, and bring it back.
function toggleSidebarHidden(force) {
  const h = document.documentElement;
  const hide = typeof force === 'boolean' ? force : !h.classList.contains('side-hidden');
  try {
    localStorage.setItem('bhSideHidden', hide ? '1' : '');
  } catch (e) {}
  h.classList.toggle('side-hidden', hide && !isPhoneLayout());
  sideToggleSync();
  setTimeout(() => map.invalidateSize(), 30);
  setTimeout(() => map.invalidateSize(), 320);
}
function sideToggleSync() {
  const b = document.getElementById('sideToggle');
  if (!b) return;
  const hidden = document.documentElement.classList.contains('side-hidden');
  b.setAttribute('aria-pressed', hidden ? 'true' : 'false');
  b.setAttribute('aria-label', hidden ? 'Show the side panel' : 'Hide the side panel for a full-screen map');
  b.title = hidden ? 'Show the side panel' : 'Full-screen map';
  b.innerHTML = ic(hidden ? 'sidebar-show' : 'sidebar-hide');
  msSync();
  if (!msOn()) msClose();
}
function toggleDark() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  document.documentElement.setAttribute('data-theme', dark ? 'light' : 'dark');
  const _dm = document.getElementById('dmSwitch');
  if (_dm) _dm.classList.toggle('on', !dark);
  localStorage.setItem('theme', dark ? 'light' : 'dark');
  setBasemap(dark ? 'light' : 'dark');
  plRender(); // the Hanoi outlines' tint
}
(function () {
  const t = localStorage.getItem('theme') || 'light';
  document.documentElement.setAttribute('data-theme', t);
})();

function hideSplash() {
  var s = document.getElementById('splash');
  if (!s || s._h) return;
  s._h = 1;
  var wait = Math.max(0, 1000 - (Date.now() - (window._splashStart || 0)));
  setTimeout(function () {
    s.classList.add('hide');
    setTimeout(function () {
      if (s.parentNode) s.parentNode.removeChild(s);
      inappBannerShow();
    }, 550);
  }, wait);
}
window.hideSplash = hideSplash;
// The logo: back to the map, every open page and its Back entry gone (on a
// computer too, so a later Back doesn't bring one back).
function goHome() {
  closeSidebar();
  navTrim(_navStack.length);
  try {
    clearFilters();
  } catch (e) {}
  renderList();
  if (typeof map !== 'undefined' && map && map.setView) fitMapToSpots();
}
// Opens the list sheet on phones. The tab bar stays up over lists (it hides for a
// spot or the add-a-spot form); rows fade in one after another on first open.
function openSidebar() {
  if (isPhoneLayout()) {
    const _os = document.getElementById('sidebar');
    if (!_os.classList.contains('open')) window._staggerNext = true;
    window._fiQuietUntil = Date.now() + 400;
    clearTimeout(window._svMotionT);
    _os.style.height = '';
    _os.style.transition = '';
    _os.classList.remove('peek');
    _os.classList.add('open');
    setSheetDim('list');
    const _oi = document.getElementById('floatingIsland');
    if (_oi && !adding) _oi.style.display = '';
  } else if (document.documentElement.classList.contains('side-hidden')) {
    // Desktop with the panel hidden: whatever opens in it (a spot, a form, a
    // menu screen) brings it back, or it would open out of sight.
    toggleSidebarHidden(false);
  }
}
// List rows: 50 ms apart, the first 8 only, on the sheet's first open only.
function staggerRows(body) {
  if (!window._staggerNext) return;
  window._staggerNext = false;
  if (motionReduced() || !body) return;
  body.querySelectorAll('.list-item, .place-row').forEach((el, i) => {
    if (i >= 8) return;
    el.classList.add('row-in');
    el.style.animationDelay = i * 50 + 'ms';
    el.addEventListener('animationend', () => el.classList.remove('row-in'), { once: true });
  });
}
function toggleFilters() {
  const f = document.getElementById('filters');
  const b = document.getElementById('filtersBtn');
  const open = f.classList.contains('open') && !f.classList.contains('pop-out');
  if (open) popHide(f, () => f.classList.remove('open'));
  else {
    popShow(f, () => f.classList.add('open'));
    // The panel grows out of the Filters button.
    if (b) {
      const br = b.getBoundingClientRect();
      const fr = f.getBoundingClientRect();
      f.style.setProperty('--pop-x', Math.round(br.left + br.width / 2 - fr.left) + 'px');
    }
  }
  if (b) b.setAttribute('aria-expanded', open ? 'false' : 'true');
}
document.addEventListener('keydown', (e) => {
  // Tab stays inside the open menu: past Help & about it goes round to Close.
  if (e.key === 'Tab' && drawerIsOpen()) {
    const f = [...document.querySelectorAll('#drawer button')].filter((x) => x.getClientRects().length);
    const i = f.indexOf(document.activeElement);
    if (i === -1 || (!e.shiftKey && i === f.length - 1) || (e.shiftKey && i === 0)) {
      e.preventDefault();
      f[e.shiftKey ? f.length - 1 : 0].focus();
    }
    return;
  }
  if (e.key !== 'Escape') return;
  if (drawerIsOpen()) {
    closeDrawer();
    return;
  }
  if (document.getElementById('photoLightbox')?.classList.contains('open'))
    return;
  if (document.getElementById('modal')) {
    closeModal();
    return;
  }
  const _esb = document.getElementById('sidebar');
  const _esv = document.querySelector('#sidebarBody .sv');
  if (isPhoneLayout() && _esv && _esb.classList.contains('spot')) {
    if (_esb.classList.contains('peek') || _esb.classList.contains('open'))
      svX(_esv.dataset.spot);
    return;
  }
  if (isPhoneLayout() && _esb.classList.contains('open')) closeSheet();
});
function closeSidebar() {
  const _cs = document.getElementById('sidebar');
  // The spot sheet keeps its height while it slides away.
  if (isPhoneLayout() && _cs.classList.contains('spot') && svShown(_cs)) {
    clearTimeout(window._svMotionT);
    _cs.style.height = _cs.getBoundingClientRect().height + 'px';
    _cs.style.transition = 'transform var(--t-exit) var(--ease-in)';
    window._svMotionT = setTimeout(() => {
      _cs.style.height = '';
      _cs.style.transition = '';
    }, 460);
  }
  _cs.classList.remove('open');
  _cs.classList.remove('peek');
  setTabActive(null);
  placeClear(true);
  setSheetDim(null);
  const _ci = document.getElementById('floatingIsland');
  if (_ci) _ci.style.display = '';
  clearMarkerHighlight();
  window._peekSpotId = null;
  // The Bia crawl's sheet closed: its pins go, and the button on the map shows.
  if (_cwLayer) crawlMapOff();
  crawlPill();
}

/* ============================================================
   ADMIN PANEL — admin-only management UI
   ============================================================ */
let adminData = { spots: [], users: [], reviews: [] };

async function openAdmin() {
  if (!cur || cur.role !== 'admin') return;
  closeModal(); // first: it would otherwise remove the Back entry added below
  navPush('admin');
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.id = 'modal';
  bg.innerHTML =
    '<div class="modal modal-admin"><div style="text-align:center;padding:40px;color:var(--muted)">' + ic('glass-full') + ' Loading admin data…</div></div>';
  document.body.appendChild(bg);
  const [sr, ur, rr, pr, cr, hs, ns, nv, pl] = await Promise.all([
    readAllRows('spots'),
    readAllRows('profiles'),
    readAllRows('reviews'),
    readAllRows('photos'),
    readAllRows('content_reports', () => db.from('content_reports').select('*').eq('status', 'open'), ['created_at.desc', 'id.desc']),
    readAllRows('hours_suggestions', () => db.from('hours_suggestions').select('*').eq('status', 'pending'), ['created_at', 'id']),
    readAllRows('nickname_suggestions', () => db.from('nickname_suggestions').select('*').eq('status', 'pending'), ['created_at', 'id']),
    readAllRows('nickname_votes', () => db.from('nickname_votes').select('suggestion_id,user_id')),
    readAllRows('places'),
  ]);
  // +1 counts per pending nickname suggestion.
  const nickVotes = {};
  ((nv && !nv.error && nv.data) || []).forEach(
    (v) => (nickVotes[v.suggestion_id] = (nickVotes[v.suggestion_id] || 0) + 1),
  );
  adminData = {
    spots: safeIdRows(sr.data),
    users: ur.data || [],
    reviews: safeIdRows(rr.data),
    photos: pr.data || [],
    contentReports: (cr && cr.data) || [],
    hoursSuggestions: (hs && !hs.error && hs.data) || [],
    nicknameSuggestions: ((ns && !ns.error && ns.data) || []).map((x) => ({
      ...x,
      votes: nickVotes[x.id] || 0,
    })),
    places: (pl && !pl.error && pl.data) || [],
  };
  if (pl && !pl.error) plSet(adminData.places);
  renderAdmin('overview');
}

const BACKUP_NOT_INCLUDED = "Private lists of other members aren't included.";
async function downloadFullBackup() {
  if (!cur || cur.role !== 'admin') return;
  showToast(ic('wait', 'ic-spin') + ' Preparing backup…');
  try {
    // Every table an admin can read. Check-ins are private to each person, so the
    // backup can't include them; the database's own copy is the only one.
    // Completed Bia crawls are readable by admins, so they're in. Lists and
    // crawls are read as an admin may see them: other members' private ones
    // aren't included (the file and the message say so).
    const TABLES = [
      'spots', 'reviews', 'photos', 'profiles', 'announcements',
      'review_replies', 'photo_likes', 'follows', 'lists', 'list_items',
      'content_reports', 'monthly_awards', 'closure_credits', 'hours_suggestions',
      'nickname_suggestions', 'nickname_votes', 'places', 'price_fills',
      'crawl_completions',
    ];
    // Each table in full (1,000 rows at a time), and how many rows it really
    // has, to compare.
    const res = await Promise.all(
      TABLES.map((t) =>
        Promise.all([
          readAllRows(t),
          db
            .from(t)
            .select('*', { count: 'exact', head: true })
            .then(
              (r) => r,
              (e) => ({ error: e }),
            ),
        ]),
      ),
    );
    const data = {
      app: 'Bac Hoi',
      exported_at: new Date().toISOString(),
      not_included: BACKUP_NOT_INCLUDED,
      counts: {},
      expected: {},
      missing: {},
      incomplete: {},
    };
    TABLES.forEach((t, i) => {
      const [r, c] = res[i];
      data[t] = (r && r.data) || [];
      data.counts[t] = data[t].length;
      if (!r || r.error) data.missing[t] = (r && r.error && r.error.message) || 'not readable';
      if (c && !c.error && typeof c.count === 'number') {
        data.expected[t] = c.count;
        if (!data.missing[t] && c.count !== data[t].length) data.incomplete[t] = data[t].length + ' of ' + c.count;
      } else if (!data.missing[t]) data.missing[t] = 'its number of rows could not be read';
    });
    if (data.missing.spots || data.missing.profiles || data.missing.reviews)
      throw new Error('could not read ' + Object.keys(data.missing).join(', '));
    const short = [
      ...Object.entries(data.incomplete).map(([t, x]) => t + ' (' + x + ' rows)'),
      ...Object.keys(data.missing).map((t) => t + ' (not read)'),
    ];
    data.complete = !short.length;
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download =
      'bac-hoi-backup-' + new Date().toISOString().slice(0, 10) + (short.length ? '-incomplete' : '') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    // Not complete: say which tables, and don't count it as this week's backup.
    if (short.length) {
      showToast(
        ic('warning-full') +
          ' <b>Backup not complete.</b> Missing rows in: ' +
          esc(short.join(', ')) +
          '. The file was saved, but please try again before relying on it. ' +
          esc(BACKUP_NOT_INCLUDED),
        15000,
      );
      return;
    }
    try {
      await db
        .from('app_settings')
        .upsert({ k: 'last_backup_at', v: new Date().toISOString() });
    } catch (e) {}
    localStorage.setItem('bhLastBackup', new Date().toISOString());
    checkBackupReminder();
    showToast(ic('success-full') + ' Backup downloaded. Save it somewhere safe. ' + esc(BACKUP_NOT_INCLUDED), 6000);
  } catch (e) {
    showToast('Backup failed: ' + ((e && e.message) || e));
  }
}
function checkBackupReminder() {
  const existing = document.getElementById('backupNag');
  if (!cur || cur.role !== 'admin') {
    if (existing) existing.remove();
    return;
  }
  const last = localStorage.getItem('bhLastBackup');
  const overdue = !last || Date.now() - new Date(last).getTime() > 7 * 86400000;
  if (!overdue) {
    if (existing) existing.remove();
    return;
  }
  if (existing) return;
  const days = last
    ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000)
    : null;
  const bar = document.createElement('div');
  bar.id = 'backupNag';
  bar.style.cssText =
    'position:fixed;left:0;right:0;bottom:0;z-index:2500;background:#7a1f1f;color:#fff;padding:9px 14px;display:flex;align-items:center;justify-content:center;gap:10px;font-size:13px;box-shadow:0 -2px 10px rgba(0,0,0,.3);flex-wrap:wrap';
  bar.innerHTML =
    ic('hours-full') + ' <b>Weekly backup due</b>' +
    (days != null
      ? ', the last one ' + days + ' day' + (days === 1 ? '' : 's') + ' ago.'
      : ', none yet.') +
    ' <button class="btn-gold btn-sm" onclick="downloadFullBackup()">' + ic('download') + ' Back up now</button>';
  document.body.appendChild(bar);
}
function exportCSV(type) {
  const d = adminData;
  let rows = [],
    filename = '';
  const csvCell = (v) => {
    if (v == null) return '';
    const s = String(v).replace(/"/g, '""');
    return /[,"\n]/.test(s) ? '"' + s + '"' : s;
  };
  const row = (cols) => cols.map(csvCell).join(',');
  if (type === 'spots') {
    filename =
      'bia-hoi-spots-' + new Date().toISOString().slice(0, 10) + '.csv';
    rows.push(
      row([
        'Name on the sign',
        'Nickname',
        'Area',
        'Province',
        'Place',
        'Address',
        'Lat',
        'Lng',
        'Price/Glass',
        'Open',
        'Close',
        'Seating',
        'Payment',
        'Vibes',
        'Avg Rating',
        'Reviews',
        'Verified',
        'Created',
      ]),
    );
    d.spots.forEach((s) => {
      const revs = d.reviews.filter((r) => r.spot_id === s.id);
      const avgR = revs.length
        ? (
            revs.reduce((a, r) => {
              const cats = Object.values(r.ratings || {}).filter((v) => v > 0);
              return (
                a +
                (cats.length
                  ? cats.reduce((x, y) => x + y, 0) / cats.length
                  : 0)
              );
            }, 0) / revs.length
          ).toFixed(1)
        : '';
      rows.push(
        row([
          s.name,
          s.nickname || '',
          s.district || '',
          s.province || '',
          (_plById[s.place_id] || {}).name || '',
          s.address || '',
          s.lat,
          s.lng,
          s.price_per_glass || '',
          s.open_h != null ? s.open_h : '',
          s.close_h != null ? s.close_h : '',
          s.seating || '',
          s.payment || '',
          (s.vibes || []).join(';'),
          avgR,
          revs.length,
          s.verified ? 'Yes' : 'No',
          (s.created_at || '').slice(0, 10),
        ]),
      );
    });
  } else if (type === 'users') {
    filename =
      'bia-hoi-users-' + new Date().toISOString().slice(0, 10) + '.csv';
    rows.push(
      row([
        'Name',
        'Role',
        'Member Since',
        'Spots Added',
        'Reviews Written',
        'Badges',
      ]),
    );
    d.users.forEach((u) => {
      const uSpots = d.spots.filter((s) => s.created_by === u.id).length;
      const uRevs = d.reviews.filter((r) => r.user_id === u.id).length;
      const uBadges = (u.badges || []).length;
      rows.push(
        row([
          u.name || '',
          u.role || '',
          u.since || '',
          uSpots,
          uRevs,
          uBadges,
        ]),
      );
    });
  }
  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
/* ===== Announcements — admin broadcast banner ===== */
let _annCache = [];
async function checkAnnouncement() {
  try {
    // Returning users only: brand-new visitors see the age gate and welcome card.
    if (!localStorage.getItem('welcomed')) return;
    if (!localStorage.getItem('bhAge18')) return; // acceptWelcome() calls back here
    const { data } = await db
      .from('announcements')
      .select('*')
      .eq('active', true)
      .order('created_at', { ascending: false });
    if (!data || !data.length) return;
    if (document.getElementById('modal')) return; // don't cover another modal
    const _wc = document.getElementById('welcomeOverlay');
    if (_wc && !_wc.classList.contains('hidden')) return;
    let seen = [];
    try {
      seen = JSON.parse(localStorage.getItem('bhAnnounceSeen')) || [];
    } catch (e) {}
    if (!Array.isArray(seen)) seen = [];
    // Skip anything posted before this person's first visit: it wasn't written for them.
    const welcomedAt = localStorage.getItem('bhWelcomedAt');
    const a = data.find(
      (x) =>
        !seen.includes(String(x.id)) &&
        !(welcomedAt && new Date(x.created_at) < new Date(welcomedAt)),
    );
    if (!a) return;
    modal(`<div style="text-align:center">
      <img src="icon-192.png" alt="" style="width:54px;height:54px;border-radius:12px;margin-bottom:10px">
      <h2 style="margin:0 0 8px">${esc(a.title || 'Announcement')}</h2>
      <p style="font-size:14px;line-height:1.5;margin:0 0 16px;white-space:pre-wrap;text-align:left">${esc(a.body || '')}</p>
      <button class="btn-gold" style="width:100%" onclick="dismissAnnouncement('${a.id}')">Got it ${ic('glass-full')}</button>
    </div>`);
  } catch (e) {
    /* table may not exist yet — ignore */
  }
}
function dismissAnnouncement(id) {
  let seen = [];
  try {
    seen = JSON.parse(localStorage.getItem('bhAnnounceSeen')) || [];
  } catch (e) {}
  if (!Array.isArray(seen)) seen = [];
  if (!seen.includes(String(id))) seen.push(String(id));
  localStorage.setItem('bhAnnounceSeen', JSON.stringify(seen));
  closeModal();
  checkAnnouncement(); // show the next unseen announcement, if any
}
async function postAnnouncement() {
  const t = document.getElementById('annTitle'),
    b = document.getElementById('annBody');
  const title = t ? t.value.trim() : '',
    body = b ? b.value.trim() : '';
  if (!body) return showToast('Write a message first.');
  const { error } = await db
    .from('announcements')
    .insert({ title, body, active: true });
  if (error) return showToast('Could not post: ' + error.message);
  showToast(ic('announce-full') + ' Posted. Users will see it next time they open the app.');
  if (t) t.value = '';
  if (b) b.value = '';
}
async function manageAnnouncements() {
  const { data, error } = await db
    .from('announcements')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return showToast('Error: ' + error.message);
  _annCache = data || [];
  const rows = _annCache.length
    ? _annCache
        .map(
          (a) => `
    <div style="border:1px solid var(--line);border-radius:8px;padding:10px;margin-bottom:8px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <b style="font-size:14px">${esc(a.title || '(no title)')}</b>
        <span class="chip ${a.active ? 'open' : ''}" style="font-size:11px">${a.active ? 'Active' : 'Off'}</span>
      </div>
      <div style="font-size:12px;color:var(--muted);margin:4px 0;white-space:pre-wrap">${esc((a.body || '').slice(0, 140))}${(a.body || '').length > 140 ? '…' : ''}</div>
      <div style="font-size:11px;color:var(--muted);margin-bottom:6px">${(a.created_at || '').slice(0, 10)}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn-line btn-sm" onclick="editAnnouncement('${a.id}')">${ic('edit')} Edit</button>
        <button class="btn-line btn-sm" onclick="toggleAnnouncement('${a.id}',${a.active ? 'false' : 'true'})">${a.active ? 'Turn off' : 'Turn on'}</button>
        <button class="btn-line btn-sm" style="color:var(--red)" onclick="deleteAnnouncement('${a.id}')">${ic('delete')} Delete</button>
      </div>
    </div>`,
        )
        .join('')
    : '<div style="color:var(--muted);font-size:13px">No announcements yet.</div>';
  modal(
    `<h2 style="margin:0 0 10px">${ic('announce')} Manage announcements</h2><div class="scroll-fade" style="max-height:60vh;overflow-y:auto">${rows}</div><button class="btn-line" style="width:100%;margin-top:10px" onclick="closeModal()">Close</button>`,
  );
}
function editAnnouncement(id) {
  const a = _annCache.find((x) => String(x.id) === String(id));
  if (!a) return;
  modal(`<h2 style="margin:0 0 8px">Edit announcement</h2>
    <input id="edAnnTitle" value="${esc(a.title || '')}" style="width:100%;padding:9px;border:1px solid var(--line);border-radius:8px;margin-bottom:8px;font-family:inherit">
    <textarea id="edAnnBody" style="width:100%;min-height:90px;padding:9px;border:1px solid var(--line);border-radius:8px;margin-bottom:10px;font-family:inherit">${esc(a.body || '')}</textarea>
    <button class="btn-gold" style="width:100%" onclick="saveAnnouncementEdit('${a.id}')">Save changes</button>
    <button class="btn-line" style="width:100%;margin-top:6px" onclick="manageAnnouncements()">Cancel</button>`);
}
async function saveAnnouncementEdit(id) {
  const t = document.getElementById('edAnnTitle'),
    b = document.getElementById('edAnnBody');
  const { error } = await db
    .from('announcements')
    .update({ title: t ? t.value.trim() : '', body: b ? b.value.trim() : '' })
    .eq('id', id);
  if (error) return showToast('Error: ' + error.message);
  showToast(ic('success-full') + ' Updated.');
  manageAnnouncements();
}
async function toggleAnnouncement(id, makeActive) {
  const { error } = await db
    .from('announcements')
    .update({ active: makeActive })
    .eq('id', id);
  if (error) return showToast('Error: ' + error.message);
  manageAnnouncements();
}
async function deleteAnnouncement(id) {
  if (!confirm('Delete this announcement permanently?')) return;
  const { error } = await db.from('announcements').delete().eq('id', id);
  if (error) return showToast('Delete failed: ' + error.message);
  showToast('Deleted.');
  manageAnnouncements();
}

function renderAdmin(tab) {
  const d = adminData;
  const reported = d.spots.filter((s) => (s.reports || []).length > 0);
  const unverified = d.spots.filter((s) => !s.verified);
  const _repTotal =
    reported.length +
    (d.contentReports || []).length +
    (d.hoursSuggestions || []).length +
    (d.nicknameSuggestions || []).length;
  const _plPending = (d.places || []).filter((p) => p.status === 'pending').length;
  const tabDefs = {
    overview: ic('wrapped') + ' Overview',
    spots: ic('pin') + ' Spots',
    users: ic('community') + ' Users',
    reports: ic('report') + ' Reports',
    photos: ic('photos') + ' Photos',
    places: ic('pin') + ' New places',
    activity: ic('bell') + ' Activity',
    announce: ic('announce') + ' Announce',
  };
  const tabs = Object.keys(tabDefs)
    .map((t) => {
      const badge =
        t === 'reports' && _repTotal
          ? ` <span style="background:var(--red);color:#fff;border-radius:10px;padding:1px 6px;font-size:11px">${_repTotal}</span>`
          : t === 'places' && _plPending
            ? ` <span style="background:var(--red);color:#fff;border-radius:10px;padding:1px 6px;font-size:11px">${_plPending}</span>`
            : '';
      return `<button class="admin-tab${t === tab ? ' on' : ''}" onclick="renderAdmin('${t}')">${tabDefs[t]}${badge}</button>`;
    })
    .join('');

  let body = '';
  if (tab === 'overview') {
    body = `<div style="margin-bottom:12px;padding:10px 12px;background:#fbf6ea;border:1px solid var(--line);border-radius:8px"><button class="btn-gold btn-sm" onclick="downloadFullBackup()">${ic('download')} Download full backup</button> <span style="font-size:12px;color:var(--muted)">Run this weekly and save the file (computer or Drive). It's your data safety net.</span></div><div class="stat-grid">
      <div class="stat-card"><div class="num">${d.spots.length}</div><div class="lbl">Total spots</div></div>
      <div class="stat-card"><div class="num">${unverified.length}</div><div class="lbl">Unverified</div></div>
      <div class="stat-card"><div class="num">${d.users.length}</div><div class="lbl">Registered users</div></div>
      <div class="stat-card"><div class="num">${reported.length}</div><div class="lbl">Reported spots</div></div>
      <div class="stat-card"><div class="num">${d.reviews.length}</div><div class="lbl">Total reviews</div></div>
    </div>
    ${reported.length ? `<div class="hint-verify" style="margin-bottom:14px">${ic('report')} ${reported.length} spot${reported.length > 1 ? 's have' : ' has'} open reports. Check the Reports tab.</div>` : ''}
    ${_plPending ? `<div class="hint-verify" style="margin-bottom:14px">${ic('pin')} ${_plPending} new place${_plPending > 1 ? 's are' : ' is'} waiting for a check. See the New places tab.</div>` : ''}
    <div style="font-weight:700;font-size:13px;margin-bottom:8px;color:var(--muted)">UNVERIFIED SPOTS (${unverified.length})</div>
    ${
      unverified.length
        ? `<table class="admin-table">
      <tr><th>Name</th><th>Area</th><th>Added by</th><th>Actions</th></tr>
      ${unverified
        .map(
          (s) => `<tr>
        <td><a style="color:var(--blue);cursor:pointer;font-weight:600" onclick="closeModal();showDetail('${s.id}')">${esc(spotAdminName(s))}</a></td>
        <td>${esc(spotWhere(s) || '–')}</td>
        <td style="color:var(--muted)">${adminAddedBy(s.created_by)}</td>
        <td><button class="btn-verify btn-sm" title="Mark as verified" onclick="adminVerify('${s.id}')">${ic('verified')} Verify</button>
            <button class="btn-delete-forever btn-sm" title="Delete this spot, its reviews and photos" style="margin-left:4px" onclick="adminDeleteSpot('${s.id}')">Delete forever</button></td>
      </tr>`,
        )
        .join('')}
    </table>`
        : '<div style="color:var(--muted);font-size:13px">All spots are verified ' + ic('verified-full') + '</div>'
    }`;
  } else if (tab === 'places') {
    body = adminPlacesHTML();
  } else if (tab === 'announce') {
    body = `<div style="max-width:540px">
      <p style="font-size:13px;color:var(--muted);margin:0 0 12px">Post a message users see as a banner the next time they open the app. New posts no longer replace old ones: view, edit, turn off, or delete past ones with Manage.</p>
      <label style="font-weight:700;font-size:13px">Title</label>
      <input id="annTitle" placeholder="e.g. New look + you can now change your name!" style="width:100%;padding:9px 11px;border:1px solid var(--line);border-radius:8px;margin:4px 0 10px;font-family:inherit">
      <label style="font-weight:700;font-size:13px">Message</label>
      <textarea id="annBody" placeholder="Write your announcement…" style="width:100%;min-height:96px;padding:9px 11px;border:1px solid var(--line);border-radius:8px;margin:4px 0 12px;font-family:inherit"></textarea>
      <button class="btn-gold" onclick="postAnnouncement()">${ic('announce')} Post announcement</button>
      <button class="btn-line" style="margin-left:8px" onclick="manageAnnouncements()">${ic('lists')} Manage past announcements</button>
    </div>`;
  } else if (tab === 'spots') {
    body = `<div style="display:flex;gap:8px;align-items:center;margin-bottom:12px;flex-wrap:wrap">
      <b style="font-size:13px">${d.spots.length} spots total</b>
      <input id="adminSpotQ" class="admin-search" type="search" placeholder="Search spots" aria-label="Search spots" oninput="filterAdminSpots()" autocomplete="off">
      <select id="adminSpotFilter" onchange="filterAdminSpots()" style="padding:5px 8px;border:1px solid var(--line-2);border-radius:var(--r-sm);font-size:13px">
        <option value="all">All spots</option>
        <option value="unverified">Unverified only</option>
        <option value="reported">Reported only</option>
        <option value="closed">Closed/temp closed</option>
      </select>
      <button class="btn-line btn-sm" onclick="exportCSV('spots')" style="margin-left:auto">${ic('download')} Export CSV</button>
    </div>
    <div id="adminSpotTable">${renderAdminSpotTable(d.spots)}</div>`;
  } else if (tab === 'users') {
    body = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px">
      <b style="font-size:13px">${d.users.length} registered users</b>
      <button class="btn-line btn-sm" onclick="exportCSV('users')">${ic('download')} Export CSV</button>
      <button class="btn-line btn-sm" onclick="adminRecalcAllBadges()" title="Recalculate badges for every user from live data">${ic('undo')} Recalc all badges</button>
      <button class="btn-line btn-sm" onclick="adminBadgeCheck()" title="List people whose saved badges don't match the rules. Changes nothing.">${ic('search')} Badge check</button>
    </div>
    <div id="badgeCheckOut"></div>
    <input id="adminUserQ" class="admin-search" type="search" placeholder="Search people" aria-label="Search people" oninput="filterAdminUsers()" autocomplete="off">
    <div id="adminUserNote"></div>
    <table class="admin-table">
      <thead><tr><th>Name</th><th>Role</th><th>Since</th><th>Spots</th><th>Reviews</th><th>Actions</th></tr></thead>
      <tbody id="adminUserRows">${d.users.map(adminUserRowHTML).join('')}</tbody>
    </table>`;
  } else if (tab === 'photos') {
    const photos = d.photos || [];
    const flagged = photos.filter((p) => p.flagged);
    const unflagged = photos.filter((p) => !p.flagged);
    body = `<div style="margin-bottom:10px;font-size:13px;color:var(--muted)">${photos.length} total · ${flagged.length} flagged</div>
    ${
      flagged.length
        ? `<div class="form-sec-title" style="color:var(--red);border-color:var(--red);margin-bottom:8px">${ic('report')} Flagged (${flagged.length})</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;margin-bottom:16px">
      ${flagged
        .map(
          (
            p,
          ) => `<div style="position:relative;border:2px solid var(--red);border-radius:8px;overflow:hidden">
        <img ${photoSrc(p.url, 120, 90)} style="width:100%;height:90px;object-fit:cover;display:block">
        <div style="padding:4px 6px;background:#fff3f3;font-size:11px;color:var(--muted)">Spot: ${esc(spotAdminName(d.spots.find((s) => s.id === p.spot_id)) || '?')}</div>
        <div style="padding:4px 6px;display:flex;gap:4px;flex-wrap:wrap">
          <button class="btn-line btn-sm" style="font-size:11px" onclick="adminUnflagPhoto('${p.id}')" title="Unflag this photo">${ic('confirm')} Keep</button>
          <button class="btn-line btn-sm" style="font-size:11px;color:var(--red)" onclick="adminDeletePhoto('${p.id}','${jsStr(p.path)}')" title="Delete permanently" aria-label="Delete permanently">${ic('delete')}</button>
        </div>
      </div>`,
        )
        .join('')}
    </div>`
        : ''
    }
    <div class="form-sec-title" style="margin-bottom:8px">All photos (${unflagged.length})</div>
    ${
      unflagged.length
        ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px">
      ${unflagged
        .map(
          (
            p,
          ) => `<div style="position:relative;border:1px solid var(--line);border-radius:8px;overflow:hidden">
        <img ${photoSrc(p.url, 120, 90)} style="width:100%;height:90px;object-fit:cover;display:block;cursor:pointer" onclick="window.open('${jsStr(storageUrl(p.url))}')">
        <div style="padding:4px 6px;font-size:11px;color:var(--muted)">${isMenuPhoto(p) ? '<b>Menu</b> · ' : ''}${esc(spotAdminName(d.spots.find((s) => s.id === p.spot_id)) || '?')}</div>
        <div style="padding:4px 6px;display:flex;gap:4px">
          <button class="btn-line btn-sm" style="font-size:11px;color:var(--orange)" onclick="adminFlagPhoto('${p.id}')" title="Flag for review">${ic('report')} Flag</button>
          <button class="btn-line btn-sm" style="font-size:11px;color:var(--red)" onclick="adminDeletePhoto('${p.id}','${jsStr(p.path)}')" title="Delete permanently" aria-label="Delete permanently">${ic('delete')}</button>
          ${isMenuPhoto(p) ? '' : `<button class="btn-line btn-sm" style="font-size:11px;font-weight:700" onclick="adminSetCover('${(d.spots.find((s) => s.id === p.spot_id) || {}).id}','${jsStr(p.url)}')" title="Set as cover photo">${ic('cover')} Cover</button>`}
        </div>
      </div>`,
        )
        .join('')}
    </div>`
        : '<div style="color:var(--muted);font-size:13px">No photos yet.</div>'
    }`;
  } else if (tab === 'reports') {
    const cReports = d.contentReports || [];
    const _spotRep = reported.length
      ? `<div class="form-sec-title" style="margin-bottom:8px">${ic('report')} Reported spots (${reported.length})</div><table class="admin-table">
      <tr><th>Spot</th><th>Report details</th><th>Actions</th></tr>
      ${reported
        .map(
          (s) => `<tr>
        <td>
          <a style="color:var(--blue);cursor:pointer;font-weight:600" onclick="closeModal();showDetail('${s.id}')">${esc(spotAdminName(s))}</a>
          <div style="font-size:11px;color:var(--muted)">${esc(spotWhere(s))}</div>
        </td>
        <td>${(s.reports || []).map((r) => `<div style="font-size:12px;padding:2px 0"><b>${esc(r.by)}</b>: "${esc(r.why)}" <span style="color:var(--muted)">${esc(r.when || '')}</span></div>`).join('')}</td>
        <td style="white-space:nowrap">
          <div class="report-actions">
            <button class="btn-gold btn-sm" title="Move to Lost spots, keeping its reviews and photos, and clear the reports" onclick="adminMarkClosed('${s.id}')">Mark closed</button>
            <button class="btn-line btn-sm" title="Clear all reports for this spot" onclick="adminDismissReports('${s.id}')">${ic('confirm')} Dismiss</button>
            <button class="btn-delete-forever btn-sm" title="Delete this spot, its reviews and photos" onclick="adminDeleteSpot('${s.id}')">Delete forever</button>
          </div>
        </td>
      </tr>`,
        )
        .join('')}
    </table>`
      : '';
    body =
      hoursSuggestionsHTML(d.hoursSuggestions || []) +
      nicknameSuggestionsHTML(d.nicknameSuggestions || []) +
      _spotRep +
      contentReportsHTML(cReports);
  } else if (tab === 'activity') {
    const evts = [];
    d.spots.forEach((s) => {
      if (s.created_at)
        evts.push({
          icon: ic('pin'),
          color: '#2e7d32',
          title: 'New spot: ' + esc(spotAdminName(s)),
          meta: esc(spotWhere(s)),
          date: s.created_at,
        });
    });
    d.users.forEach((u) => {
      if (u.created_at)
        evts.push({
          icon: ic('profile'),
          color: '#185fa5',
          title: 'New user: ' + esc(u.name || u.email || 'Unknown'),
          meta: u.role || '',
          date: u.created_at,
        });
    });
    d.reviews.forEach((r) => {
      if (r.review_date) {
        const sn =
          spotAdminName(d.spots.find((s) => s.id === r.spot_id)) ||
          'Unknown spot';
        evts.push({
          icon: ic('review'),
          color: '#b9780f',
          title: 'Review on: ' + esc(sn),
          meta: esc((r.txt || 'No text').slice(0, 55)),
          date: r.review_date,
        });
      }
    });
    d.spots.forEach((s) =>
      (s.reports || []).forEach((rp) => {
        if (rp.when)
          evts.push({
            icon: ic('report'),
            color: '#c0392b',
            title: 'Report: ' + esc(spotAdminName(s)),
            meta: esc(rp.why || '') + (rp.by ? ' · by ' + esc(rp.by) : ''),
            date: rp.when,
          });
      }),
    );
    evts.sort((a, b) => b.date.localeCompare(a.date));
    const top10 = evts.slice(0, 10);
    body = top10.length
      ? '<div class="activity-feed">' +
        top10
          .map(
            (ev) =>
              '<div class="activity-item">' +
              '<span class="activity-dot" style="background:' +
              ev.color +
              '"></span>' +
              '<div class="activity-body">' +
              '<div class="activity-title">' +
              ev.icon +
              ' ' +
              ev.title +
              '</div>' +
              '<div class="activity-meta">' +
              ev.meta +
              (ev.meta ? ' &middot; ' : '') +
              ev.date.slice(0, 10) +
              '</div>' +
              '</div></div>',
          )
          .join('') +
        '</div>'
      : '<div style="color:var(--muted);font-size:13px;padding:20px 0">No activity yet.</div>';
  }
  document.querySelector('#modal .modal').innerHTML = `
    <div class="admin-header">
      <span class="admin-logo">${ic('glass')}</span>
      <h2 style="margin:0;font-size:17px">Admin Panel</h2>
      <span style="flex:1"></span>
      <button class="btn-line btn-sm" onclick="closeModal()">${ic('close')} Close</button>
    </div>
    <div class="admin-tabs">${tabs}</div>
    <div class="admin-body">${body}</div>`;
}

function renderAdminSpotTable(list) {
  if (!list.length)
    return '<div style="color:var(--muted);font-size:13px;padding:10px 0">No spots match.</div>';
  return `<table class="admin-table">
    <tr><th>Name</th><th>Area</th><th>Status</th><th>Verified</th><th>Reports</th><th>Actions</th></tr>
    ${list
      .map(
        (s) => `<tr>
      <td><a style="color:var(--blue);cursor:pointer;font-weight:600" onclick="closeModal();showDetail('${s.id}')">${esc(spotAdminName(s))}</a></td>
      <td>${esc(spotWhere(s) || '–')}</td>
      <td><span class="chip ${s.status === 'active' ? 'open' : s.status === 'perm_closed' ? 'closed' : ''}">${s.status}</span></td>
      <td>${s.verified ? '<span class="chip verified">' + ic('verified-cut') + ' Yes</span>' : '<span class="chip unverified">' + ic('verified') + ' No</span>'}</td>
      <td>${(s.reports || []).length ? `<span style="color:var(--red);font-weight:700">${s.reports.length}</span>` : '–'}</td>
      <td style="white-space:nowrap">
        ${!s.verified ? `<button class="btn-verify btn-sm" title="Mark as verified" onclick="adminVerify('${s.id}')">${ic('verified')} Verify</button> ` : `<button class="btn-line btn-sm" title="Remove verification" onclick="adminUnverify('${s.id}')" style="color:var(--orange)">${ic('blocked')} Unverify</button> `}
        <button class="btn-delete-forever btn-sm" title="Delete this spot, its reviews and photos" onclick="adminDeleteSpot('${s.id}')">Delete forever</button>
      </td>
    </tr>`,
      )
      .join('')}
  </table>`;
}

// "Added by" in admin tables: the creator's display name, linking to their profile.
function adminAddedBy(uid) {
  if (isFormer(uid)) return FORMER_MEMBER;
  if (!uid || uid === 'anon' || uid === 'seed') return 'Anonymous';
  const u = (adminData.users || []).find((x) => x.id === uid) || userById(uid);
  if (!u || !u.name) return 'Unknown member';
  return (
    '<a style="color:var(--blue);cursor:pointer" onclick="closeModal();showProfile(\'' +
    esc(uid) +
    '\')">' +
    esc(u.name) +
    '</a>'
  );
}
// One row of Admin → Users.
function adminUserRowHTML(u) {
  const d = adminData;
  const uSpots = d.spots.filter((s) => s.created_by === u.id).length;
  const uRevs = d.reviews.filter((r) => r.user_id === u.id).length;
  return `<tr>
  <td><span class="who-link">${avatarHTML(u, 'av-rv')}<b>${esc(u.name)}</b></span></td>
  <td>${rolePill(u.role)}</td>
  <td style="color:var(--muted);font-size:12px">${u.since || '–'}</td>
  <td>${uSpots}</td><td>${uRevs}</td>
  <td style="white-space:nowrap">
    ${
      u.id === cur.id
        ? '<span style="font-size:11px;color:var(--muted)">you</span> '
        : `
    ${u.role !== 'admin' ? `<button class="btn-line btn-sm" title="Promote to Admin" onclick="adminSetRole('${u.id}','admin')">${ic('admin')} Admin</button> ` : ''}
    ${u.role !== 'active' ? `<button class="btn-line btn-sm" title="Set role to Active" onclick="adminSetRole('${u.id}','active')">${ic('featured')} Active</button> ` : ''}
    ${u.role !== 'newcomer' ? `<button class="btn-line btn-sm" title="Demote to Newcomer" onclick="adminSetRole('${u.id}','newcomer')">${ic('down')} Newcomer</button> ` : ''}
    <button class="btn-line btn-sm" title="Delete this user's profile (they can re-register)" style="color:var(--red)" onclick="adminRemoveUser('${u.id}','${esc(u.name)}')">${ic('delete')} Remove</button>
    `
    }<button class="btn-line btn-sm" title="Recalculate badges from live data" onclick="adminRecalcBadges('${u.id}')">${ic('undo')} Badges</button>
  </td>
</tr>`;
}
// Admin search: the same matcher as the spot list. A note when it falls back.
function adminSearchNote(r, raw) {
  if (!searchFold(raw) || r.mode === 'all') return '';
  return (
    '<div class="search-note">' +
    (r.mode === 'closest' ? 'No exact match. Closest matches:' : 'Nothing found.') +
    '</div>'
  );
}
function filterAdminSpots() {
  const f = document.getElementById('adminSpotFilter').value;
  let list = adminData.spots;
  if (f === 'unverified') list = list.filter((s) => !s.verified);
  else if (f === 'reported')
    list = list.filter((s) => (s.reports || []).length > 0);
  else if (f === 'closed') list = list.filter((s) => s.status !== 'active');
  // Search: nickname, sign name, area, address and who added it.
  const raw = (document.getElementById('adminSpotQ') || {}).value || '';
  const name = (uid) => ((adminData.users || []).find((u) => u.id === uid) || {}).name || '';
  const r = searchRank(list, raw, (s) => [
    ['title', s.nickname],
    ['title', s.name],
    ['area', s.district],
    ['area', (placeOf(s) || _plById[s.place_id] || {}).name || ''],
    ['area', spotProvince(s)],
    ['text', s.address],
    ['text', name(s.created_by)],
  ]);
  document.getElementById('adminSpotTable').innerHTML =
    adminSearchNote(r, raw) + (r.list.length ? renderAdminSpotTable(r.list) : '');
}
// Admin → Users search: display name, and email when the admin data has it.
function filterAdminUsers() {
  const raw = (document.getElementById('adminUserQ') || {}).value || '';
  const r = searchRank(adminData.users || [], raw, (u) => [
    ['title', u.name],
    ['text', u.email || ''],
  ]);
  const note = document.getElementById('adminUserNote');
  const rows = document.getElementById('adminUserRows');
  if (note) note.innerHTML = adminSearchNote(r, raw);
  if (rows) rows.innerHTML = r.list.map(adminUserRowHTML).join('');
}

async function adminVerify(id) {
  const at = new Date().toISOString().slice(0, 10);
  const { error } = await db
    .from('spots')
    .update({ verified: true, verified_by: cur.id, verified_at: at })
    .eq('id', id);
  if (error) {
    alert('Error: ' + error.message);
    return;
  }
  const s = adminData.spots.find((x) => x.id === id);
  if (s) {
    s.verified = true;
  }
  const ls = byId(id);
  if (ls) {
    ls.verified = true;
    ls.verifiedBy = cur.id;
    ls.verifiedAt = at;
  }
  renderAdmin(
    document.querySelector('.admin-tab.on')?.textContent.trim().includes('Spot')
      ? 'spots'
      : 'overview',
  );
  renderList();
}

async function adminUnverify(id) {
  const { error } = await db
    .from('spots')
    .update({ verified: false, verified_by: null, verified_at: null })
    .eq('id', id);
  if (error) {
    alert('Error: ' + error.message);
    return;
  }
  const s = adminData.spots.find((x) => x.id === id);
  if (s) {
    s.verified = false;
    s.verified_by = null;
    s.verified_at = null;
  }
  const ls = byId(id);
  if (ls) {
    ls.verified = false;
    ls.verifiedBy = null;
    ls.verifiedAt = null;
  }
  renderAdmin(
    document.querySelector('.admin-tab.on')?.textContent.trim().includes('Spot')
      ? 'spots'
      : 'overview',
  );
  renderList();
}

async function adminDeleteSpot(id) {
  if (!confirm(DELETE_FOREVER_CONFIRM)) return;
  const { error } = await db.from('spots').delete().eq('id', id);
  if (error) {
    alert('Error: ' + error.message);
    return;
  }
  adminData.spots = adminData.spots.filter((x) => x.id !== id);
  spots = spots.filter((x) => x.id !== id);
  renderAdmin(
    document.querySelector('.admin-tab.on')?.textContent.trim().includes('Spot')
      ? 'spots'
      : 'overview',
  );
  renderList();
}

async function adminSetRole(uid, role) {
  const u = adminData.users.find((x) => x.id === uid);
  if (!confirm(`Change ${u ? u.name : 'this user'} to ${role}?`)) return;
  const { data, error } = await db.rpc('admin_set_role', {
    p_target: uid,
    p_role: role,
  });
  if (error) {
    alert('Error: ' + error.message);
    return;
  }
  if (data !== 'ok') {
    alert('Could not change role: ' + data);
    return;
  }
  if (u) u.role = role;
  if (profilesCache[uid]) profilesCache[uid].role = role;
  renderAdmin('users');
}

async function adminSetCover(sid, url) {
  if (!sid) return;
  const s = byId(sid);
  if (!s) return;
  const newUrl = s.cover_photo_url === url ? null : url;
  const { error } = await db
    .from('spots')
    .update({ cover_photo_url: newUrl })
    .eq('id', sid);
  if (error) {
    showToast(ic('warning-full') + ' Cover save failed: ' + error.message);
    console.error('adminSetCover', error);
    return;
  }
  s.cover_photo_url = newUrl;
  showToast(newUrl ? ic('cover-full') + ' Cover photo set' : 'Cover photo cleared');
  showDetail(sid);
}
// What the rules confirm for someone: the badges their numbers earn, plus saved
// ones that can't be checked here. Invite and Family badges can't be worked out
// here, and people who earned The Usual under the old review rule keep it, so these
// always count. So does a badge whose numbers couldn't be read (null in
// badgeCounts). Retired badge IDs are dropped. The two area badges count check-ins
// too, and only the person themselves can read those, so for anyone else they count.
// Badge check uses this to report; Recalculate (addedBadges) only ever adds to it.
const RECALC_KEEP = ['first_invite', 'crew', 'hype_uncle', 'family', 'the_usual'];
async function recalculatedBadges(uid, oldBadges) {
  await loadBadgeData(uid);
  const c = badgeCounts(uid);
  const kept = validBadgeIds(oldBadges).filter(
    (b) =>
      RECALC_KEEP.includes(b) ||
      c[b] === null ||
      (AREA_BADGES.includes(b) && !myVisitsKnown(uid)),
  );
  const out = [...new Set([...badgesFor(uid), ...kept])];
  if (
    out.filter((b) => b !== 'legend').length >= LEGEND_GOAL &&
    !out.includes('legend')
  )
    out.push('legend');
  return out;
}
// Recalculate only ever adds: everything saved stays, plus whatever the rules now
// earn. A badge can look unearned after a data fix (a deleted spot, cleared hours),
// and nobody loses a badge for that. Badge check still lists those, and changes nothing.
async function addedBadges(uid, oldBadges) {
  const saved = validBadgeIds(oldBadges || []);
  const out = [...new Set([...saved, ...(await recalculatedBadges(uid, saved))])];
  if (
    out.filter((b) => b !== 'legend').length >= LEGEND_GOAL &&
    !out.includes('legend')
  )
    out.push('legend');
  return out;
}
async function adminRecalcBadges(uid) {
  const target = adminData.users.find((x) => x.id === uid);
  const correct = await addedBadges(uid, target && target.badges);
  await db.from('profiles').update({ badges: correct }).eq('id', uid);
  const u = adminData.users.find((x) => x.id === uid);
  if (u) u.badges = correct;
  if (profilesCache[uid]) profilesCache[uid].badges = correct;
  showToast(ic('undo') + ' Badges recalculated for ' + (u ? u.name : uid));
  renderAdmin('users');
}
// Lists saved badges the rules can't confirm. It only reports, and changes nothing:
// a badge can be fair and still show here if the spot or review behind it was deleted.
// Invite, Family and The Usual aren't listed, because they can't be fully confirmed here.
async function adminBadgeCheck() {
  const out = document.getElementById('badgeCheckOut');
  if (!out) return;
  out.innerHTML = '<div class="txt-muted" style="padding:8px 0">Checking…</div>';
  const found = [];
  for (const u of adminData.users) {
    const expected = await recalculatedBadges(u.id, u.badges);
    const extra = (u.badges || []).filter((b) => !expected.includes(b));
    if (extra.length || u.title) found.push({ u, extra });
  }
  const name = (id) => (BADGES.find((b) => b.id === id) || { name: id }).name;
  const rows = found
    .filter((f) => f.extra.length)
    .map(
      (f) =>
        '<tr><td>' +
        esc(f.u.name) +
        (f.u.title ? ' <b>' + titleIconFor(f.u) + ' ' + esc(titleText(f.u.title)) + '</b>' : '') +
        '</td><td>' +
        f.extra.map((b) => esc(name(b))).join(', ') +
        '</td></tr>',
    )
    .join('');
  out.innerHTML =
    '<div style="margin-bottom:12px;padding:10px 12px;background:var(--paper);border:1px solid var(--line);border-radius:8px;font-size:13px">' +
    (rows
      ? '<b>Saved badges the rules can\'t confirm</b>' +
        '<p style="font-size:12px;color:var(--muted);margin:4px 0 8px">Not proof of cheating: a badge can show here if a spot or review behind it was deleted. Nothing has been changed.</p>' +
        '<table class="admin-table"><tr><th>Name</th><th>Badges</th></tr>' +
        rows +
        '</table>'
      : ic('success-full') + ' Everyone\'s saved badges match the rules.') +
    '</div>';
}
async function adminRecalcAllBadges() {
  if (
    !confirm(
      'Recalculate badges for all ' +
        adminData.users.length +
        ' users? This only adds badges people have earned and never removes one. It may take a moment.',
    )
  )
    return;
  for (const u of adminData.users) {
    const correct = await addedBadges(u.id, u.badges);
    // Nothing new: leave the profile alone.
    if (correct.length === validBadgeIds(u.badges || []).length) continue;
    await db.from('profiles').update({ badges: correct }).eq('id', u.id);
    u.badges = correct;
    if (profilesCache[u.id]) profilesCache[u.id].badges = correct;
  }
  showToast(ic('undo') + ' Badges recalculated for ' + adminData.users.length + ' users');
  renderAdmin('users');
}
async function adminRemoveUser(uid, name) {
  if (
    !confirm(
      `Remove ${name}? Their spots, reviews and replies stay as by "A former member". Their profile, sign-in, photos, lists and everything else tied to them are deleted. They can sign up again.`,
    )
  )
    return;
  // Photo files first: deleting database rows alone would leave them in storage.
  const files = await db.rpc('account_file_paths', { p_target: uid });
  if (files.error) return alert('Error: ' + files.error.message);
  // Each photo's thumbnail too (see PHOTO SIZES).
  const paths = [
    ...new Set(
      (files.data || []).flatMap((x) => photoPaths(typeof x === 'string' ? x : Object.values(x)[0])),
    ),
  ];
  for (let i = 0; i < paths.length; i += 100) {
    const { error: stErr } = await db.storage.from('spot-photos').remove(paths.slice(i, i + 100));
    if (stErr) return alert('Could not remove their photo files: ' + stErr.message);
  }
  const { data, error } = await db.rpc('admin_remove_user', { p_target: uid });
  if (error) {
    alert('Error: ' + error.message);
    return;
  }
  if (data !== 'ok') {
    alert('Could not remove user: ' + data);
    return;
  }
  adminData.users = adminData.users.filter((x) => x.id !== uid);
  delete profilesCache[uid];
  renderAdmin('users');
}

async function adminFlagPhoto(id) {
  const { error } = await db
    .from('photos')
    .update({ flagged: true })
    .eq('id', id);
  if (error) return alert('Error: ' + error.message);
  const p = adminData.photos.find((x) => x.id === id);
  if (p) p.flagged = true;
  renderAdmin('photos');
}
async function adminUnflagPhoto(id) {
  const { error } = await db
    .from('photos')
    .update({ flagged: false })
    .eq('id', id);
  if (error) return alert('Error: ' + error.message);
  const p = adminData.photos.find((x) => x.id === id);
  if (p) p.flagged = false;
  renderAdmin('photos');
}
async function adminDeletePhoto(id, path) {
  if (!confirm('Permanently delete this photo?')) return;
  await db.storage.from('spot-photos').remove(photoPaths(path));
  const { error } = await db.from('photos').delete().eq('id', id);
  if (error) return alert('Error: ' + error.message);
  adminData.photos = adminData.photos.filter((x) => x.id !== id);
  const spotId = (adminData.photos.find((x) => x.id === id) || {}).spot_id;
  if (spotId) {
    const s = byId(spotId);
    if (s) {
      s.photos = (s.photos || []).filter((p) => p.id !== id);
      s.menuPhotos = (s.menuPhotos || []).filter((p) => p.id !== id);
    }
  }
  renderAdmin('photos');
}
async function adminMarkClosed(id) {
  if (!(await closeSpot(id, true))) return;
  const s = byId(id) || adminData.spots.find((x) => x.id === id);
  showToast(ic('candle-full') + ' ' + (s && s.name ? spotAdminName(s) : 'Spot') + ' moved to Lost spots');
  renderAdmin('reports');
  renderList();
  drawMarkers();
}
async function adminDismissReports(id) {
  const { error } = await db.from('spots').update({ reports: [] }).eq('id', id);
  if (error) {
    alert('Error: ' + error.message);
    return;
  }
  const s = adminData.spots.find((x) => x.id === id);
  if (s) s.reports = [];
  const ls = byId(id);
  if (ls) ls.reports = [];
  renderAdmin('reports');
}

// Pending hours suggestions, grouped by spot so agreement shows at a glance.
function hoursSuggestionsHTML(list) {
  if (!list.length) return '';
  const name = (uid) =>
    ((adminData.users || []).find((u) => u.id === uid) || {}).name || 'Someone';
  const hrs = (x) => fmtHr(x.open_h) + ' – ' + fmtHr(x.close_h);
  const groups = {};
  list.forEach((x) => (groups[x.spot_id] = groups[x.spot_id] || []).push(x));
  const blocks = Object.entries(groups)
    .map(([sid, items]) => {
      const sp =
        byId(sid) || (adminData.spots || []).find((x) => x.id === sid) || {};
      const counts = {};
      items.forEach((x) => (counts[hrs(x)] = (counts[hrs(x)] || 0) + 1));
      const agree = Object.entries(counts)
        .filter(([, n]) => n > 1)
        .map(([h, n]) => n + ' people say ' + h)
        .join(' · ');
      return (
        '<div class="hs-group"><div class="hs-head"><a style="color:var(--blue);cursor:pointer;font-weight:700" onclick="closeModal();showDetail(\'' +
        sid +
        '\')">' +
        esc(spotAdminName(sp) || sid) +
        '</a> <span class="txt-muted" style="font-size:12px">' +
        esc(spotWhere(sp)) +
        '</span>' +
        (agree ? '<div class="hs-agree">' + ic('confirm') + ' ' + esc(agree) + '</div>' : '') +
        '</div>' +
        items
          .map(
            (x) =>
              '<div class="hs-row"><div><b>' +
              esc(hrs(x)) +
              '</b>' +
              (x.note ? ' · ' + esc(x.note) : '') +
              '<div class="txt-muted" style="font-size:12px">' +
              esc(name(x.user_id)) +
              ' · ' +
              timeAgo(x.created_at) +
              '</div></div><div class="report-actions" style="flex-direction:row">' +
              '<button class="btn-gold btn-sm" onclick="adminApplyHours(' +
              x.id +
              ')">Apply</button>' +
              '<button class="btn-line btn-sm" onclick="adminDismissHours(' +
              x.id +
              ')">Dismiss</button></div></div>',
          )
          .join('') +
        '</div>'
      );
    })
    .join('');
  return (
    '<div class="form-sec-title" style="margin-bottom:8px">' + ic('hours') + ' Hours suggested (' +
    list.length +
    ')</div>' +
    blocks
  );
}
async function adminApplyHours(id) {
  const x = (adminData.hoursSuggestions || []).find((h) => h.id === id);
  const { data, error } = await db.rpc('apply_hours_suggestion', { p_id: id });
  if (error || data !== 'ok') {
    showToast("Couldn't apply that: " + ((error && error.message) || data));
    return;
  }
  // The database dismisses the spot's other suggestions; mirror that here.
  adminData.hoursSuggestions = adminData.hoursSuggestions.filter(
    (h) => !x || h.spot_id !== x.spot_id,
  );
  const s = x && byId(x.spot_id);
  if (s) Object.assign(s, { openH: x.open_h, closeH: x.close_h, hoursNote: x.note || '' });
  showToast(ic('hours-full') + ' Hours applied. The suggester has been thanked.');
  renderAdmin('reports');
  renderList();
  drawMarkers();
}
async function adminDismissHours(id) {
  const { data, error } = await db.rpc('dismiss_hours_suggestion', { p_id: id });
  if (error || (data !== 'ok' && data !== 'not pending')) {
    showToast("Couldn't dismiss that: " + ((error && error.message) || data));
    return;
  }
  adminData.hoursSuggestions = adminData.hoursSuggestions.filter((h) => h.id !== id);
  renderAdmin('reports');
}
// Pending nickname suggestions, grouped by spot, the most +1s first.
function nicknameSuggestionsHTML(list) {
  if (!list.length) return '';
  const name = (uid) =>
    ((adminData.users || []).find((u) => u.id === uid) || {}).name || 'Someone';
  const groups = {};
  list.forEach((x) => (groups[x.spot_id] = groups[x.spot_id] || []).push(x));
  const top = (items) => Math.max(...items.map((x) => x.votes));
  const blocks = Object.entries(groups)
    .sort((a, b) => top(b[1]) - top(a[1]))
    .map(([sid, items]) => {
      const sp =
        byId(sid) || (adminData.spots || []).find((x) => x.id === sid) || {};
      return (
        '<div class="hs-group"><div class="hs-head"><a style="color:var(--blue);cursor:pointer;font-weight:700" onclick="closeModal();showDetail(\'' +
        sid +
        '\')">' +
        esc(sp.name || sid) +
        '</a> <span class="txt-muted" style="font-size:12px">' +
        esc(spotWhere(sp)) +
        '</span><div class="txt-muted" style="font-size:12px">' +
        (sp.nickname
          ? 'Nickname now: <b>' + esc(sp.nickname) + '</b>'
          : 'No nickname yet') +
        '</div></div>' +
        items
          .slice()
          .sort((a, b) => b.votes - a.votes)
          .map(
            (x) =>
              '<div class="hs-row"><div><b>' +
              esc(x.nickname) +
              '</b> · ' +
              x.votes +
              (x.votes === 1 ? ' vote' : ' votes') +
              '<div class="txt-muted" style="font-size:12px">' +
              esc(name(x.suggested_by)) +
              ' · ' +
              timeAgo(x.created_at) +
              '</div></div><div class="report-actions" style="flex-direction:row">' +
              '<button class="btn-gold btn-sm" onclick="adminApplyNickname(' +
              x.id +
              ')">Apply</button>' +
              '<button class="btn-line btn-sm" onclick="adminDismissNickname(' +
              x.id +
              ')">Dismiss</button></div></div>',
          )
          .join('') +
        '</div>'
      );
    })
    .join('');
  return (
    '<div class="form-sec-title" style="margin-bottom:8px">' +
    nonlaIcon() +
    ' Nickname suggestions (' +
    list.length +
    ')</div>' +
    blocks
  );
}
async function adminApplyNickname(id) {
  const x = (adminData.nicknameSuggestions || []).find((n) => n.id === id);
  if (!x) return;
  const s = byId(x.spot_id);
  const row = (adminData.spots || []).find((r) => r.id === x.spot_id);
  const now = (s && s.nickname) || (row && row.nickname);
  if (now && !confirm('Replace the nickname "' + now + '" with "' + x.nickname + '"?'))
    return;
  const { data, error } = await db.rpc('apply_nickname_suggestion', { p_id: id });
  if (error || data !== 'ok') {
    showToast(
      "Couldn't apply that: " +
        ((error && error.message) || NAME_RULE_MESSAGES[data] || data),
    );
    return;
  }
  // The database dismisses the spot's other suggestions; mirror that here.
  adminData.nicknameSuggestions = adminData.nicknameSuggestions.filter(
    (n) => n.spot_id !== x.spot_id,
  );
  const set = { nickname: x.nickname, nicknameBy: x.suggested_by };
  if (s) Object.assign(s, set, { nicknameSetAt: new Date().toISOString() });
  if (row) Object.assign(row, { nickname: x.nickname, nickname_by: x.suggested_by });
  showToast('Nickname applied. The suggester has been thanked.');
  renderAdmin('reports');
  renderList();
  drawMarkers();
}
async function adminDismissNickname(id) {
  const { data, error } = await db.rpc('dismiss_nickname_suggestion', { p_id: id });
  if (error || (data !== 'ok' && data !== 'not pending')) {
    showToast("Couldn't dismiss that: " + ((error && error.message) || data));
    return;
  }
  adminData.nicknameSuggestions = adminData.nicknameSuggestions.filter(
    (n) => n.id !== id,
  );
  renderAdmin('reports');
}
function contentReportsHTML(list) {
  if (!list || !list.length) return '';
  const typeLbl = {
    review: ic('review') + ' Review',
    photo: ic('photos') + ' Photo',
    reply: ic('reply') + ' Reply',
  };
  const rows = list
    .map((rp) => {
      // A Bia crawl: its name, Hide it (private again; its owner keeps it) and Dismiss.
      if (rp.content_type === 'crawl')
        return `<tr data-report="${esc(String(rp.id))}">
        <td><div style="font-weight:700;font-size:12px;margin-bottom:3px">${ic('directions')} Bia crawl</div><div style="font-size:12px;max-width:230px;font-weight:700;overflow-wrap:anywhere">${esc((rp.preview || '').slice(0, 160)) || '<i>(no name)</i>'}</div><div style="font-size:11px;color:var(--muted)">by ${esc(rp.author_name || 'User')}</div></td>
        <td style="font-size:12px"><b>${esc(rp.reason)}</b>${rp.details ? `<div style="color:var(--muted)">${esc(rp.details)}</div>` : ''}<div style="color:var(--muted);font-size:11px;margin-top:3px">by ${esc(rp.reporter_name || 'User')} · ${esc((rp.created_at || '').slice(0, 10))}</div></td>
        <td style="white-space:nowrap">
          <button class="btn-line btn-sm" onclick="adminHideReportedCrawl(${+rp.id})">${ic('private')} Hide it</button><br style="margin:3px 0">
          <button class="btn-line btn-sm" style="margin-top:4px" onclick="adminDismissContentReport(${+rp.id})">${ic('confirm')} Dismiss</button>
        </td>
      </tr>`;
      const isPhoto = rp.content_type === 'photo';
      const prevUrl = esc(storageUrl(rp.preview));
      const prev = isPhoto
        ? prevUrl
          ? `<a href="${prevUrl}" target="_blank"><img ${photoSrc(storageUrl(rp.preview), 56, 56)} style="width:56px;height:56px;object-fit:cover;border-radius:8px"></a>`
          : '<i>(photo link not shown)</i>'
        : `<div style="font-size:12px;max-width:230px">${esc((rp.preview || '').slice(0, 160)) || '<i>(empty)</i>'}</div>`;
      return `<tr>
        <td><div style="font-weight:700;font-size:12px;margin-bottom:3px">${esc(typeLbl[rp.content_type] || rp.content_type)}</div>${prev}<div style="font-size:11px;color:var(--muted);margin-top:3px">${esc(rp.context || '')}</div><div style="font-size:11px;color:var(--muted)">by ${esc(rp.author_name || 'User')}</div></td>
        <td style="font-size:12px"><b>${esc(rp.reason)}</b>${rp.details ? `<div style="color:var(--muted)">${esc(rp.details)}</div>` : ''}<div style="color:var(--muted);font-size:11px;margin-top:3px">by ${esc(rp.reporter_name || 'User')} · ${(rp.created_at || '').slice(0, 10)}</div></td>
        <td style="white-space:nowrap">
          <button class="btn-line btn-sm" onclick="adminDismissContentReport(${rp.id})">${ic('confirm')} Dismiss</button><br style="margin:3px 0">
          <button class="btn-line btn-sm" style="color:var(--red);margin-top:4px" onclick="adminRemoveReportedContent(${rp.id})">${ic('delete')} Remove ${esc(rp.content_type)}</button><br style="margin:3px 0">
          ${rp.author_id ? `<button class="btn-line btn-sm" style="color:var(--red);margin-top:4px" onclick="adminRemoveReportedUser(${rp.id})">${ic('blocked')} Remove user</button>` : ''}
        </td>
      </tr>`;
    })
    .join('');
  return `<div class="form-sec-title" style="margin:16px 0 8px">${ic('report')} Reported reviews, photos, replies &amp; crawls (${list.length})</div><table class="admin-table"><tr><th>Content</th><th>Report</th><th>Actions</th></tr>${rows}</table>`;
}
// Hide it, from a crawl's report: every open report on it is then done.
async function adminHideReportedCrawl(id) {
  const rp = (adminData.contentReports || []).find((r) => r.id === id);
  if (!rp || offlineBlock()) return;
  const r = await crawlHideCall(String(rp.content_id));
  if (r !== 'ok') return showToast(esc(CRAWL_HIDE_MSG[r] || CRAWL_HIDE_MSG.error), 5000);
  await Promise.resolve(
    db.from('content_reports').update({ status: 'actioned' }).eq('content_type', 'crawl').eq('content_id', rp.content_id),
  ).catch(() => {});
  adminData.contentReports = (adminData.contentReports || []).filter((x) => !(x.content_type === 'crawl' && x.content_id === rp.content_id));
  crawlReported(String(rp.content_id), true);
  showToast(ic('private-full') + ' Hidden. Its owner keeps it, as private.', 4000);
  renderAdmin('reports');
}
async function adminDismissContentReport(id) {
  const { error } = await db
    .from('content_reports')
    .update({ status: 'dismissed' })
    .eq('id', id);
  if (error) return alert('Error: ' + error.message);
  adminData.contentReports = (adminData.contentReports || []).filter(
    (r) => r.id !== id,
  );
  renderAdmin('reports');
}
function adminRemoveReportedUser(id) {
  const rp = (adminData.contentReports || []).find((r) => r.id === id);
  if (!rp || !rp.author_id) return;
  adminRemoveUser(rp.author_id, rp.author_name || 'User');
}
async function adminRemoveReportedContent(id) {
  const rp = (adminData.contentReports || []).find((r) => r.id === id);
  if (!rp) return;
  if (!confirm('Permanently remove this ' + rp.content_type + '?')) return;
  let error = null;
  if (rp.content_type === 'review') {
    ({ error } = await db.from('reviews').delete().eq('id', rp.content_id));
  } else if (rp.content_type === 'reply') {
    ({ error } = await db
      .from('review_replies')
      .delete()
      .eq('id', rp.content_id));
  } else if (rp.content_type === 'photo') {
    if (rp.content_path)
      await db.storage.from('spot-photos').remove(photoPaths(rp.content_path));
    ({ error } = await db.from('photos').delete().eq('id', rp.content_id));
  }
  if (error) return alert('Error: ' + error.message);
  await db
    .from('content_reports')
    .update({ status: 'actioned' })
    .eq('content_type', rp.content_type)
    .eq('content_id', rp.content_id);
  adminData.contentReports = (adminData.contentReports || []).filter(
    (r) =>
      !(r.content_type === rp.content_type && r.content_id === rp.content_id),
  );
  showToast('Removed. ' + ic('success-full'));
  renderAdmin('reports');
}


/* ============================================================
   INIT — app bootstrap, data loading, deep-link handling
   ============================================================ */

/* ── Skeleton loaders ──
   The list skeleton is in index.html. A deep link to a spot shows the detail
   skeleton until the spot opens. Errors replace either with the usual note. */
const DETAIL_SKELETON_HTML =
  '<div class="panel sv sv-skel" aria-busy="true" aria-label="Loading spot">' +
  '<div class="sk sk-hero"></div><div class="sk-pad">' +
  '<div class="sk sk-l" style="width:70%;height:18px"></div>' +
  '<div class="sk sk-l" style="width:40%;height:14px;margin-top:10px"></div>' +
  [85, 70, 90]
    .map(
      (w) =>
        `<div class="sk-score"><div class="sk sk-lbl"></div><div class="sk sk-bar" style="width:${w}%"></div></div>`,
    )
    .join('') +
  '</div></div>';
function showDetailSkeleton() {
  document.getElementById('sidebarBody').innerHTML = DETAIL_SKELETON_HTML;
  if (isPhoneLayout()) {
    const sb = document.getElementById('sidebar');
    sb.classList.remove('peek');
    sb.classList.add('open', 'spot');
    setSheetDim('full');
    const isl = document.getElementById('floatingIsland');
    if (isl) isl.style.display = 'none';
  }
}
// If loading stops with a skeleton still up, show a note in its place.
// Start-up stopped with no spots (something went wrong on the way): the same
// note as when the database can't be reached, with Try again.
function showLoadError() {
  if (_startupDone) return;
  dataMode = 'none';
  showNoData();
}
// Photos: marks each one loaded (or failed) so its placeholder goes.
const PH_IMG = 'img.list-thumb, img.popup-thumb, .sv-slide img, .sv-thumb img, #spotPhotos img';
const _phSeen = new Set();
function phDone(e) {
  const t = e.target;
  if (!t || t.tagName !== 'IMG' || !t.matches(PH_IMG)) return;
  const src = t.currentSrc || t.src;
  if (_phSeen.has(src)) t.classList.add('ph-instant');
  else _phSeen.add(src);
  t.classList.add('ph-loaded');
}
document.addEventListener('load', phDone, true);
document.addEventListener('error', phDone, true);
/* ── When the database can't be reached: the saved copy ──
   The nightly page build saves data/spots-copy.json: every spot the public
   pages show, with only what those pages show (no members, reviews, photos or
   dates). After a normal start the app fetches it once, quietly, so the
   service worker keeps it. If the spots can't be loaded (an error, no
   connection, or no answer within LIVE_WAIT_MS), the app shows that copy, with
   a line saying so (#liveBar) and Try again; with no copy either, a note on
   the map and in the panel. Live data that arrives later (late, or after Try
   again) takes the copy's place without moving the map, closing what's open
   or touching a form. */
const SAVED_COPY_URL = 'data/spots-copy.json';
const LIVE_WAIT_MS = 6000;
let dataMode = 'loading'; // 'live', 'copy' (the saved copy) or 'none' (nothing at all)
let _startupDone = false; // startupFinish has run (with live data or the copy)
let _authP = Promise.resolve(); // start-up's sign-in: session, profile and blocks
let _blocksFor = null; // whose blocks blockedIds holds (null: nobody's yet)
function liveDown() {
  return dataMode === 'copy' || dataMode === 'none';
}
// Rate, Check in, Add, Save, photos and reports, while there's no live data:
// say so and do nothing else (whatever was typed stays where it is).
function offlineBlock() {
  if (!liveDown()) return false;
  showToast(esc(OFFLINE_MSG), 5000);
  return true;
}
// A section or page that needs live data, while there's none: it says it
// can't be loaded (never "none yet"). redo: the function to run again once the
// live data is in.
function liveNoteHTML(what, redo) {
  return (
    '<div class="live-note"' +
    (redo ? ' data-redo="' + esc(redo) + '"' : '') +
    '>' +
    ic('warning') +
    ' <span>' +
    esc(what) +
    " can't be loaded right now.</span></div>"
  );
}
// A whole page that needs live data: its title and the note, with Try again.
function livePageHTML(title, what, redo) {
  return (
    '<div class="panel"><span class="back" onclick="bhBack()">' +
    ic('back') +
    ' All spots</span><h2 style="margin:0 0 6px">' +
    esc(title) +
    '</h2>' +
    liveNoteHTML(what, redo) +
    '<button type="button" class="btn-line btn-sm live-retry" onclick="dataRetry()">Try again</button></div>'
  );
}
// A spot from the saved copy. What the copy doesn't hold is left unknown, not
// "none": no member behind it, not verified or not, no reviews or photos yet.
function copyToSpot(c) {
  const s = dbToSpot({ ...c, created_by: null, verified: null, reviews: [] });
  s.createdBy = ''; // unknown (not 'anon': the copy just doesn't say)
  s.verified = null;
  s.photos = [];
  s.menuPhotos = [];
  s.hiddenPhotos = [];
  s.saved = { avg: +c.avg || 0, beer: +c.beer || 0, food: +c.food || 0, n: +c.ratings || 0 };
  return s;
}
// The copy: from the network (the service worker answers from its cache when
// offline), else straight from that cache if the network doesn't answer.
async function readSavedCopy() {
  const ok = async (res) => {
    if (!res || !res.ok) return null;
    try {
      const j = await res.json();
      return j && Array.isArray(j.spots) && j.spots.length ? j : null;
    } catch (e) {
      return null;
    }
  };
  try {
    const ctl = window.AbortController ? new AbortController() : null;
    const t = setTimeout(() => ctl && ctl.abort(), 4000);
    const r = await fetch(SAVED_COPY_URL, ctl ? { signal: ctl.signal } : {});
    clearTimeout(t);
    const j = await ok(r);
    if (j) return j;
  } catch (e) {}
  try {
    if (window.caches) {
      const j = await ok(await caches.match(SAVED_COPY_URL));
      if (j) return j;
    }
  } catch (e) {}
  return null;
}
// After a normal start, once things are quiet: fetch the copy so the service
// worker keeps it. Low priority, and never part of the start.
function keepSavedCopy() {
  const go = () => {
    try {
      fetch(SAVED_COPY_URL, { priority: 'low' }).catch(() => {});
    } catch (e) {}
  };
  setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 10000 }) : go()), 5000);
}
// Your own name and picture, kept on this phone, so you still show as signed
// in when your profile can't be read.
function saveMe(u) {
  try {
    localStorage.setItem(
      'bhMe',
      JSON.stringify({ id: u.id, name: u.name, role: u.role, avatar_url: u.avatar_url || null, title: u.title || null, crown_style: u.crown_style || null }),
    );
  } catch (e) {}
}
function meFromDevice(session) {
  let m = null;
  try {
    m = JSON.parse(localStorage.getItem('bhMe') || 'null');
  } catch (e) {}
  const kept = m && m.id === session.user.id ? m : {};
  return { name: '', role: 'newcomer', bookmarks: [], badges: [], ...kept, id: session.user.id, email: session.user.email, _offline: true };
}
// The signed-in person's profile and blocks, read together: 'ok', 'none' (no
// profile) or 'down' (the database can't be reached).
async function readMe(session) {
  const uid = session.user.id;
  const [prof] = await Promise.all([
    db
      .from('profiles')
      .select('*')
      .eq('id', uid)
      .single()
      .then(
        (r) => r,
        (e) => ({ error: e }),
      ),
    _blocksFor === uid ? null : loadBlocksFor(uid),
  ]);
  if (prof.data) {
    cur = { ...prof.data, email: session.user.email };
    profilesCache[prof.data.id] = cur;
    saveMe(cur);
    return 'ok';
  }
  // Can't reach the database: still signed in, with what this phone knows.
  if (!prof.error || prof.error.code === 'PGRST116') return 'none';
  if (!cur || cur.id !== uid || cur._offline) cur = meFromDevice(session);
  return 'down';
}
// The signed-in person's blocks. false (and blockedIds kept) if they can't be read.
async function loadBlocksFor(uid) {
  try {
    const { data, error } = await db.from('blocks').select('blocked').eq('blocker', uid);
    if (error) return false;
    blockedIds = new Set((data || []).map((r) => r.blocked));
    _blocksFor = uid;
    applyBlockedPhotos();
    return true;
  } catch (e) {
    return false;
  }
}
// Start-up's sign-in, alongside the spots. Blocks are read before any member's
// review or photo can show.
let _session = null; // start-up's session, if any
let _authLate = false; // start-up went on without the sign-in
async function startAuth() {
  const {
    data: { session },
  } = await db.auth.getSession();
  _session = session || null;
  if (!session) {
    _blocksFor = null;
    return;
  }
  await readMe(session);
  if (_authLate) setUserLabel(); // start-up stopped waiting for it
  if (cur && !cur._offline) checkBadges();
  if (ARRIVED_FROM_EMAIL_CONFIRM) {
    window._pendingVerifiedFor = session.user.id;
    maybeShowEmailVerified();
  }
}
// Everything the map needs from the database, all asked for at once (none of
// these depends on another). null if the spots, reviews or photos couldn't be
// read (they'd show as "none"). Members' names come after the map shows
// (loadMemberNames).
async function readLiveData() {
  const [sp, rv, ph, lk, , aw] = await Promise.all([
    readAllRows('spots'),
    readAllRows('reviews'),
    readAllRows('photos', () => db.from('photos').select('*').eq('flagged', false)),
    readAllRows('photo_likes'),
    loadPlaces(),
    readAllRows('monthly_awards'),
  ]);
  if (sp.error || rv.error || ph.error) return null;
  return { spotsData: sp.data, reviewsData: rv.data, photosData: ph.data, likesData: lk.data || [], awards: aw.data || [] };
}
// The names of the members who added or named the spots, after the map shows.
// Until they're in, "Added by" shows a loading shape (never "Anonymous").
let _namesIn = false;
async function loadMemberNames() {
  const ids = [
    ...new Set(spots.flatMap((s) => [s.createdBy, s.nicknameBy]).filter((id) => isPerson(id) && !profilesCache[id])),
  ];
  for (let i = 0; i < ids.length; i += 100) {
    try {
      const { data } = await db.from('profiles').select('*').in('id', ids.slice(i, i + 100));
      (data || []).forEach((p) => {
        if (!cur || p.id !== cur.id) profilesCache[p.id] = p;
      });
    } catch (e) {}
  }
  _namesIn = true;
  document.querySelectorAll('#sidebarBody .sv-who[data-who]').forEach((el) => {
    const s = byId(el.dataset.who);
    if (s) el.outerHTML = svWhoHTML(s);
  });
}
// The date of the last full backup, for the admin's weekly reminder. Admins
// only, after start-up.
async function loadBackupDate() {
  if (!cur || cur.role !== 'admin') return;
  try {
    const { data } = await db.from('app_settings').select('v').eq('k', 'last_backup_at').maybeSingle();
    if (data && data.v) localStorage.setItem('bhLastBackup', data.v);
  } catch (e) {}
  checkBackupReminder();
}
// One try at the live data. It only counts once the sign-in is known, with the
// person's blocks read (so a blocked person never shows, not even for a moment)
// and their real profile in place of the one kept on this phone.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function liveAttempt() {
  const [d] = await Promise.all([readLiveData(), Promise.race([_authP.catch(() => {}), sleep(LIVE_WAIT_MS)])]);
  if (!d) return null;
  const {
    data: { session },
  } = await db.auth.getSession();
  if (session) {
    const uid = session.user.id;
    if (!cur || cur._offline || cur.id !== uid || _blocksFor !== uid) {
      const r = await readMe(session);
      if (r === 'down') return null;
      if (r === 'ok' && _blocksFor !== uid) return null;
    }
  }
  return d;
}
function applyLiveData(d) {
  const likesByPhoto = {};
  d.likesData.forEach((l) => {
    (likesByPhoto[l.photo_id] = likesByPhoto[l.photo_id] || []).push(l.user_id);
  });
  const reviewsBySpot = {};
  safeIdRows(d.reviewsData).forEach((r) => {
    if (!reviewsBySpot[r.spot_id]) reviewsBySpot[r.spot_id] = [];
    reviewsBySpot[r.spot_id].push(dbToReview(r));
  });
  const photosBySpot = {};
  (d.photosData || []).forEach((p) => {
    p.likes = likesByPhoto[p.id] || [];
    if (!photosBySpot[p.spot_id]) photosBySpot[p.spot_id] = [];
    photosBySpot[p.spot_id].push(p);
  });
  spots = safeIdRows(d.spotsData).map((s) => ({
    ...dbToSpot(s),
    reviews: reviewsBySpot[s.id] || [],
    photos: photosBySpot[s.id] || [],
  }));
  applyBlockedPhotos();
  monthlyAwards = d.awards;
  dataMode = 'live';
  spotsLoaded = true;
  spotsIn(true);
}
function applyCopy(c) {
  spots = safeIdRows(c.spots)
    .filter((x) => typeof x.lat === 'number' && typeof x.lng === 'number')
    .map(copyToSpot);
  dataMode = 'copy';
  spotsLoaded = true;
  spotsIn(true);
}
// Start-up's first answer: the live data, or (on an error, or no answer within
// LIVE_WAIT_MS) the saved copy, or nothing. Live data that comes later still
// takes over (liveGot).
function firstData() {
  return new Promise((resolve) => {
    let settled = false,
      falling = false;
    const finish = (mode) => {
      if (settled) return;
      settled = true;
      resolve(mode);
    };
    const fallBack = async () => {
      if (settled || falling) return;
      falling = true;
      const c = await readSavedCopy();
      // The live data came while the copy was on its way: it stays, and
      // nothing below (the copy, or "nothing") may touch it.
      if (settled) return;
      if (c) {
        applyCopy(c);
        finish('copy');
      } else {
        dataMode = 'none';
        finish('none');
      }
    };
    const timer = setTimeout(fallBack, LIVE_WAIT_MS);
    liveAttempt().then(
      (d) => {
        if (!d) {
          clearTimeout(timer);
          return fallBack();
        }
        clearTimeout(timer);
        // Live data before start-up has settled wins, even while the copy is
        // still on its way: fallBack sees settled after its await and stops
        // there, so the copy can never overwrite it.
        if (!settled) {
          applyLiveData(d);
          finish('live');
        } else liveGot(d);
      },
      () => {
        clearTimeout(timer);
        fallBack();
      },
    );
  });
}
// Live data after the copy (or after nothing): it replaces what's there.
function liveGot(d) {
  if (dataMode === 'live') return;
  applyLiveData(d);
  window._weekLoaded = false; // This week's counts couldn't be read either
  liveBarHide();
  noDataHide();
  if (!_startupDone) {
    startupFinish();
    return;
  }
  // The map stays where it is, and what's open stays open: the list redraws
  // only while it shows, an open spot gets its live sections, a page that said
  // it couldn't load runs again. A form being filled in isn't touched.
  if (startupMayRedraw() && listShowing()) renderList();
  else {
    drawMarkers();
    markFiltersBtn();
    updateLatestDot();
  }
  liveRefreshOpen();
  setUserLabel();
  loadNotifs();
  loadMemberNames();
  loadBackupDate();
  if (cur) checkBadges();
}
function liveRefreshOpen() {
  const body = document.getElementById('sidebarBody');
  if (!body) return;
  const sv = body.querySelector(':scope > .sv[data-spot]');
  if (sv) {
    const s = byId(sv.dataset.spot);
    if (!s) return;
    const sc = sv.querySelector('.sv-scroll');
    const top = sc ? sc.scrollTop : 0;
    body.innerHTML = spotViewHTML(s);
    const nsc = body.querySelector('.sv-scroll');
    if (nsc) nsc.scrollTop = top;
    return;
  }
  const note = body.querySelector('.live-note[data-redo]');
  const fn = note && window[note.dataset.redo];
  if (typeof fn === 'function') fn();
}
// The line under the header while the copy shows.
function liveBarShow() {
  let b = document.getElementById('liveBar');
  if (!b) {
    b = document.createElement('div');
    b.id = 'liveBar';
    b.className = 'live-bar';
    b.setAttribute('role', 'status');
    const hdr = document.querySelector('#app > header');
    if (hdr) hdr.after(b);
    else document.body.prepend(b);
  }
  b.innerHTML =
    '<span class="live-bar-txt">' +
    ic('warning') +
    " <span>Can't reach Bác Hơi right now. Showing a saved copy: prices and hours may have changed.</span></span>" +
    '<button type="button" class="live-bar-btn" onclick="dataRetry()">Try again</button>';
  document.documentElement.classList.add('live-down');
  liveBarPlace();
  if (!liveBarShow.on) {
    liveBarShow.on = true;
    window.addEventListener('resize', liveBarPlace);
  }
}
// Where the line ends, so the phone sheet stops under it.
function liveBarPlace() {
  const b = document.getElementById('liveBar');
  if (b) document.documentElement.style.setProperty('--live-top', Math.round(b.getBoundingClientRect().bottom) + 'px');
}
function liveBarHide() {
  const b = document.getElementById('liveBar');
  if (b) b.remove();
  document.documentElement.classList.remove('live-down');
}
// No live data and no copy: a note on the map and in the panel.
const NO_DATA_MSG = "Can't load the spots. Check your connection.";
function noDataHTML(cls) {
  return (
    '<div class="' +
    cls +
    '" role="alert">' +
    ic('warning-full') +
    ' <span>' +
    NO_DATA_MSG +
    '</span><button type="button" class="btn-gold btn-sm" onclick="dataRetry()">Try again</button></div>'
  );
}
function showNoData() {
  spotsLoaded = true;
  spotsIn(false); // a map link waiting in Search says it couldn't open
  const body = document.getElementById('sidebarBody');
  if (body) {
    body.removeAttribute('aria-busy');
    // A map link waiting in Search keeps its own message there.
    if (!(searchLinkQ() && listShowing()) && (startupMayRedraw() || body.querySelector('.sk-row, .sv-skel')))
      body.innerHTML = noDataHTML('empty-note nodata-note');
  }
  if (!document.getElementById('noDataCard')) {
    const m = document.querySelector('#app > .main');
    if (m) m.insertAdjacentHTML('beforeend', noDataHTML('nodata-card" id="noDataCard'));
  }
  hideSplash();
}
function noDataHide() {
  const c = document.getElementById('noDataCard');
  if (c) c.remove();
}
// Try again (the line, the map card, a page's note), and whenever the phone
// comes back online.
let _retrying = false;
async function dataRetry() {
  if (_retrying || dataMode === 'live') return;
  _retrying = true;
  const btns = [...document.querySelectorAll('#liveBar .live-bar-btn, .nodata-note button, #noDataCard button, .live-retry')];
  btns.forEach((b) => {
    b.disabled = true;
    b.dataset.was = b.innerHTML;
    b.textContent = 'Trying…';
  });
  const att = liveAttempt().catch(() => null);
  att.then((d) => d && liveGot(d));
  const d = await Promise.race([att, new Promise((r) => setTimeout(() => r(undefined), LIVE_WAIT_MS))]);
  _retrying = false;
  btns.forEach((b) => {
    b.disabled = false;
    if (b.dataset.was) b.innerHTML = b.dataset.was;
  });
  if (d) return;
  // Still nothing live. With nothing at all, the copy may be there now.
  if (dataMode === 'none') {
    const c = await readSavedCopy();
    if (c && dataMode === 'none') {
      applyCopy(c);
      noDataHide();
      startupFinish();
      return;
    }
  }
  // The live data may have come in meanwhile (this try, slow): nothing to say.
  if (dataMode === 'live') return;
  showToast(esc(OFFLINE_MSG), 4000);
}
window.addEventListener('online', () => {
  if (liveDown()) dataRetry();
});
async function init() {
  // A deep link to a spot shows the detail skeleton rather than the list one.
  if (new URLSearchParams(location.search).get('spot')) showDetailSkeleton();
  if (/type=recovery/.test(location.hash)) setTimeout(setNewPasswordModal, 900);
  // The sign-in and the spots at the same time.
  _authP = startAuth();
  const data = firstData();
  // The sign-in first (it's quick), but never longer than the spots may take:
  // with no answer, you stay signed in with what this phone knows.
  const inTime = await Promise.race([_authP.then(() => true, () => true), sleep(LIVE_WAIT_MS).then(() => false)]);
  if (!inTime) _authLate = true;
  if (!cur && _session) cur = meFromDevice(_session);
  db.auth.onAuthStateChange(async (event, session) => {
    if (event === 'PASSWORD_RECOVERY') setNewPasswordModal();
    const prevUserId = cur ? cur.id : null;
    if (session) {
      if (event === 'SIGNED_IN') await new Promise((r) => setTimeout(r, 400));
      // Start-up has just read this profile: no need to read it again.
      if (!(event === 'INITIAL_SESSION' && cur && cur.id === session.user.id && !cur._offline)) await readMe(session);
    } else {
      cur = null;
      notifs = [];
      try {
        localStorage.removeItem('bhMe');
      } catch (e) {}
    }
    if ((cur ? cur.id : null) !== prevUserId) await loadBlocks();
    setUserLabel();
    // Supabase re-sends SIGNED_IN when the page wakes up and on token refreshes.
    // Only rebuild for a real sign-in or sign-out, or the open panel gets wiped.
    // At start-up (INITIAL_SESSION) it leaves alone whatever the person opened.
    if ((cur ? cur.id : null) !== prevUserId) {
      crawlUserChanged(); // nothing of the last person's Bia crawls stays
      if (event !== 'INITIAL_SESSION' || startupMayRedraw()) renderList();
      else drawMarkers();
    }
    loadNotifs();
    if (event === 'SIGNED_IN' && cur) {
      checkBadges();
      loadPlaces(); // your own new places, still waiting for a check
      afterSignInGo();
    }
  });
  setUserLabel();
  loadNotifs();
  setInterval(() => {
    if (cur && document.visibilityState === 'visible') loadNotifs();
  }, 90000);
  const mode = await data;
  if (mode === 'none') return showNoData();
  startupFinish();
}
// The rest of start-up, once there are spots to show (live, or the copy).
function startupFinish() {
  if (_startupDone) return;
  _startupDone = true;
  const copy = dataMode === 'copy';
  loadFilters();
  // From a place page (bachoi.app/place/hai-phong/cat-ba/): ?place=hai-phong/cat-ba
  // or ?place=hai-phong shows that place or province; older links use ?area=tay-ho.
  // It sets the Where filter for this visit only (not saved).
  {
    const q = new URLSearchParams(location.search);
    const slug = (t) => areaKey(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const pp = (q.get('place') || '').split('/');
    const prov = pp[0] && PROVINCES.find((p) => slug(p) === pp[0]);
    if (prov) {
      const pl = pp[1] && plApproved().find((p) => p.province === prov && p.slug === pp[1]);
      _where = pl ? { id: pl.id } : { prov };
    } else {
      const ap = q.get('area');
      const hit = ap && DISTRICTS.find((d) => areaKey(d).replace(/ /g, '-') === ap);
      const w = hit && whereFromArea(hit);
      if (w) _where = w;
    }
  }
  setupSwipe();
  setupDrawerSwipe();
  setupPtrGuard();
  setTimeout(loadSpotSlugs, 2000);
  // Whatever the person opened while start-up finished stays as it is, with
  // what they typed; the pins go on the map either way.
  const untouched = startupUntouched();
  if (startupMayRedraw()) renderList();
  else {
    drawMarkers();
    markFiltersBtn();
    updateLatestDot();
  }
  document.getElementById('sidebarBody').removeAttribute('aria-busy');
  if (!new URLSearchParams(location.search).get('spot') && untouched) {
    fitMapToSpots();
    frameAreaSpots(); // a saved Where filter, e.g. Cát Bà
  }
  hideSplash();
  // The saved copy: the line under the header says so. Live data: keep a fresh
  // copy for next time.
  if (copy) liveBarShow();
  else {
    keepSavedCopy();
    loadMemberNames();
    loadBackupDate();
  }
  crawlLoad(); // a Bia crawl under way: the button on the map
  if (untouched && !copy) checkAnnouncement(); // otherwise next time
  // Deep-link: ?spot=ID opens that spot on load
  const params = new URLSearchParams(window.location.search);
  const deepSpot = params.get('spot');
  // Keep the detail skeleton up until the spot opens; an unknown spot gets
  // the list instead.
  if (deepSpot && byId(deepSpot)) showDetailSkeleton();
  else if (deepSpot && isPhoneLayout()) closeSidebar();
  if (deepSpot) {
    // Wait a tick for markers to render, then open
    setTimeout(() => {
      const s = byId(deepSpot);
      if (s) {
        // ?tab=menu (from "See the menu" on a spot's page): open on the Menu tab.
        const menu = params.get('tab') === 'menu';
        if (menu) _photoTab[s.id] = 'menu';
        map.setView([s.lat, s.lng], 17);
        Promise.resolve(showDetail(s.id)).then(() => {
          const sec = menu && document.querySelector(`[data-spot="${s.id}"] #spotPhotoSec`);
          if (sec) setTimeout(() => sec.scrollIntoView({ block: 'start', behavior: motionReduced() ? 'auto' : 'smooth' }), 400);
        });
      }
    }, 600);
  }
  // Deep-link: ?list=ID opens that list on load
  const deepList = params.get('list');
  if (deepList) setTimeout(() => showListDetail(deepList), 600);
  // A shared Bia crawl: ?crawl=ID,ID,ID opens its plan (after the 18+ card).
  // The link leaves the address bar once read; anything that isn't 2 to 8
  // spots on the map just opens the map.
  const crawlQ = params.get('crawl');
  if (crawlQ !== null) {
    params.delete('crawl');
    const q = params.toString();
    history.replaceState(history.state, '', location.pathname + (q ? '?' + q : '') + location.hash);
    const cids = crawlLinkIds(crawlQ);
    let ageOk = false;
    try {
      ageOk = !!localStorage.getItem('bhAge18');
    } catch (e) {}
    if (cids && ageOk) setTimeout(() => crawlFromLink(cids), 600);
    else if (cids) window._crawlLink = cids; // acceptWelcome() opens it
  }
  // From bachoi.app/delete-account/: the delete screen (after sign-in if needed),
  // or the password reset form. After a deletion: the goodbye message.
  const acct = params.get('account');
  if (acct === 'delete' || acct === 'reset' || params.has('goodbye')) {
    const go = params.has('goodbye')
      ? showGoodbye
      : acct === 'reset'
        ? forgotPasswordModal
        : showDeleteAccount;
    params.delete('account');
    params.delete('goodbye');
    const q = params.toString();
    history.replaceState(history.state, '', location.pathname + (q ? '?' + q : '') + location.hash);
    setTimeout(go, 700);
  }
  // Share to Bác Hơi: a new share, or one kept while signing up by email
  const shared = shareFromUrl();
  if (shared || (cur && ARRIVED_FROM_EMAIL_CONFIRM && shareGet())) {
    let ageOk = false;
    try {
      ageOk = !!localStorage.getItem('bhAge18');
    } catch (e) {}
    if (ageOk) setTimeout(shareRun, 700); // otherwise acceptWelcome() starts it
  } else if (!deepSpot && !deepList && crawlQ === null && untouched && !copy) resumeWork();
}

/* ============================================================
   REFERRALS — invite links, credited on confirmed signup
   ============================================================ */
const REFERRAL_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function randomReferralCode() {
  let s = '';
  for (let i = 0; i < 6; i++)
    s +=
      REFERRAL_CODE_ALPHABET[
        Math.floor(Math.random() * REFERRAL_CODE_ALPHABET.length)
      ];
  return s;
}
async function referralCount(uid) {
  try {
    const { data, error } = await db.rpc('referral_count', { p_uid: uid });
    if (error) return 0;
    return data || 0;
  } catch (e) {
    return 0;
  }
}
async function ensureReferralCode() {
  if (!cur) return null;
  if (cur.referral_code) return cur.referral_code;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomReferralCode();
    const { error } = await db
      .from('profiles')
      .update({ referral_code: code })
      .eq('id', cur.id);
    if (!error) {
      cur.referral_code = code;
      if (profilesCache[cur.id]) profilesCache[cur.id].referral_code = code;
      return code;
    }
  }
  return null;
}
async function referralBadgesFor(uid) {
  const n = await referralCount(uid);
  const earned = [];
  if (n >= 1) earned.push('first_invite');
  if (n >= 3) earned.push('crew');
  if (n >= 5) earned.push('hype_uncle');
  return earned;
}
async function showInvite() {
  if (!cur) return openShare();
  navPush('invite');
  openSidebar();
  {
    var _tb = document.querySelector('.toolbar');
    if (_tb) _tb.style.display = 'none';
  }
  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel"><span class="back" onclick="bhBack()">' + ic('back') + ' All spots</span><div style="text-align:center;padding:30px;color:var(--muted)">Loading…</div></div>';
  const code = await ensureReferralCode();
  const count = await referralCount(cur.id);
  await checkBadges();
  // If the code can't be made, the plain link, so there's still something to share.
  const url = code ? inviteUrl(code) : plainShareUrl();
  const nextGoal = count < 1 ? 1 : count < 3 ? 3 : count < 5 ? 5 : null;
  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel">' +
    '<span class="back" onclick="bhBack()">' + ic('back') + ' All spots</span>' +
    '<h2 style="margin:4px 0 2px">' + ic('invite-full') + ' Invite friends</h2>' +
    '<p style="font-size:13px;color:var(--muted);margin:0 0 14px">Share your link, or let a friend scan the QR code. When a friend joins Bác Hơi, you get credit.</p>' +
    '<div style="background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:10px 12px;font-size:13px;word-break:break-all;margin-bottom:10px">' +
    esc(url) +
    '</div><div id="inviteQr" class="invite-qr" aria-label="QR code for ' + (code ? 'your invite link' : 'Bác Hơi') + '"></div>' +
    (code
      ? '<p class="share-inv">Friends who scan it or open the link and join count as your invites.</p>'
      : "<p class=\"share-inv\">Couldn't make your invite link just now, so this is the plain link. Try again later to get credit for friends who join.</p>") +
    '<button class="btn-gold" style="width:100%;margin-bottom:8px" onclick="shareInvite()">' + ic('share-full') + (code ? ' Share invite link' : ' Share link') + '</button>' +
    '<button class="btn-line" style="width:100%;margin-bottom:16px" onclick="copyInviteLink()">' + ic('link') + ' Copy link</button>' +
    '<div class="factbox"><div class="factrow"><b>Friends invited</b><span>' +
    count +
    '</span></div></div>' +
    (nextGoal
      ? '<div style="font-size:12px;color:var(--muted);margin-top:8px">' +
        count +
        ' / ' +
        nextGoal +
        ' toward your next invite badge</div>'
      : '<div style="font-size:12px;color:var(--muted);margin-top:8px">' + ic('leaderboard-full') + ' You’ve earned every invite badge!</div>') +
    '</div>';
  document.getElementById('sidebar').scrollTop = 0;
  const qr = document.getElementById('inviteQr');
  if (qr) renderQR(qr, url);
}
// Your invite link, or the plain one if no code could be made.
function myInviteLink() {
  return cur && cur.referral_code ? inviteUrl(cur.referral_code) : plainShareUrl();
}
async function copyInviteLink() {
  const url = myInviteLink();
  const invite = !!(cur && cur.referral_code);
  try {
    await navigator.clipboard.writeText(url);
    showToast(ic('link') + (invite ? ' Invite link copied!' : ' Link copied!'));
    if (invite) markInviteShared();
  } catch (e) {
    showToast(url);
  }
}
async function shareInvite() {
  if (!cur) return;
  const url = myInviteLink();
  const markShared = cur.referral_code ? markInviteShared : () => {};
  if (navigator.share) {
    try {
      await navigator.share({
        title: 'Bác Hơi',
        text: 'Join me on Bác Hơi, Vietnam’s bia hơi map 🍺',
        url,
      });
      markShared();
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    showToast(ic('link') + ' Invite link copied to clipboard!');
    markShared();
  } catch (e) {
    prompt('Copy this link:', url);
    markShared();
  }
}

/* ============================================================
   ONBOARDING CHECKLIST — "Part of the Family" badge
   Reuses badgesFor(), fetchListsFor(), myCheckedInSpotIds() and the
   normal checkBadges()/showBadgeToast()/fireConfetti() award flow —
   this only computes the 7 checklist items, it doesn't award anything
   itself.
   ============================================================ */
async function familyChecklist() {
  if (!cur) return [];
  const [myLists, myCheckins] = await Promise.all([
    fetchListsFor(cur.id, true),
    myCheckedInSpotIds(cur.id),
  ]);
  return [
    {
      icon: ic('profile-full'),
      label: 'Introduce yourself',
      desc: 'Set a profile photo and a short bio',
      done: !!(cur.avatar_url && cur.bio && cur.bio.trim()),
    },
    {
      icon: ic('areas-full'),
      label: 'Open a spot from the map or Near me',
      desc: 'Any spot, to see its page',
      done: !!localStorage.getItem('bhViewedSpot'),
    },
    {
      icon: ic('review-full'),
      label: 'Write your first review',
      desc: 'Rate a spot you know',
      done: badgesFor(cur.id).includes('first_review'),
    },
    {
      icon: ic('save-full'),
      label: 'Save a spot',
      desc: 'Bookmark one for later',
      done: (cur.bookmarks || []).length >= 1,
    },
    {
      icon: ic('lists'),
      label: 'Create a list',
      desc: 'Start your own collection',
      done: myLists.length >= 1,
    },
    {
      icon: ic('checkin-full'),
      label: 'Check in',
      desc: 'Visit a bia hơi in person',
      done: myCheckins.length >= 1,
    },
    {
      icon: ic('email-full'),
      label: 'Share your invite link',
      desc: "Your friend doesn't need to join",
      done: !!localStorage.getItem('bhInviteShared'),
    },
  ];
}
async function familyBadgeFor(uid) {
  if (!cur || uid !== cur.id) return [];
  const items = await familyChecklist();
  return items.length && items.every((i) => i.done) ? ['family'] : [];
}
function familyItemHTML(item) {
  return (
    '<div class="qitem' +
    (item.done ? ' done' : '') +
    '"><div class="qi-icon">' +
    item.icon +
    '</div><div class="qi-body"><div class="qi-name">' +
    esc(item.label) +
    '</div><div class="qi-desc">' +
    esc(item.desc) +
    '</div></div><div class="qi-chk">' +
    (item.done ? ic('success-full') : '') +
    '</div></div>'
  );
}
async function familyChecklistHTML() {
  if (!cur || (cur.badges || []).includes('family')) return '';
  const items = await familyChecklist();
  const doneCount = items.filter((i) => i.done).length;
  return (
    '<div class="sec">' + ic('home-full') + ' Part of the Family (' +
    doneCount +
    ' / ' +
    items.length +
    ')</div>' +
    '<p style="font-size:12px;color:var(--muted);margin:0 0 8px">Get to know Bác Hơi. Finish all 7 for a badge and a flair to show off on your profile.</p>' +
    items.map(familyItemHTML).join('')
  );
}

/* ============================================================
   BADGES / GAMIFICATION — earning, titles, quests, toasts
   ============================================================ */
// Check-ins, private lists and closure credits can't be read from the spots in memory,
// so callers await loadBadgeData(uid) before badgesFor / badgeProgressList read them.
// null means "not known" (someone else's private data, or the database said no).
const _badgeStats = {}; // uid → { spots, night, list } | null
const _closureCredits = {}; // uid → number | null
async function loadBadgeData(uid) {
  const [, , stats, credits] = await Promise.all([
    loadSameSpotCheckins(uid),
    cur && uid === cur.id ? ensureMyVisits() : null,
    db
      .rpc('badge_stats', { p_user: uid })
      .then((r) => (r.error ? null : r.data), () => null),
    db
      .from('closure_credits')
      .select('spot_id', { count: 'exact', head: true })
      .eq('user_id', uid)
      .then((r) => (r.error ? null : r.count || 0), () => null),
  ]);
  _badgeStats[uid] = stats || null;
  _closureCredits[uid] = credits;
}
function badgeHolder(uid) {
  if (cur && uid === cur.id) return cur;
  return (
    profilesCache[uid] ||
    (adminData.users || []).find((u) => u.id === uid) ||
    null
  );
}
// The count behind each badge with a goal in BADGES. null: not known.
function badgeCounts(uid) {
  const mySpots = spots.filter((s) => s.createdBy === uid);
  const myReviews = [];
  spots.forEach((s) =>
    s.reviews.forEach((r) => {
      if (r.userId !== uid) return;
      myReviews.push(Object.assign({}, r, { spotId: s.id }));
    }),
  );
  // Areas: a check-in or a review in one of the 12 urban districts (Outer Hanoi and
  // Outside Hanoi don't count). Someone else's check-ins can't be read, so for them
  // this is reviews only, and recalculatedBadges keeps area badges they already hold.
  const urbanAreas = urbanVisited(uid).length;
  const reviewedIn = (test) =>
    spots.filter((s) => test(s) && s.reviews.some((r) => r.userId === uid))
      .length;
  const myPhotos = spots.flatMap((s) =>
    allPhotos(s).filter((p) => p.uploaded_by === uid),
  );
  // Only spots someone else verified: auto-verified spots don't count.
  const myVerified = mySpots.filter(
    (s) => s.verified && s.verifiedBy && s.verifiedBy !== uid,
  ).length;
  const helpfulVotes = myReviews.reduce(
    (a, r) => a + (r.helpful || []).length,
    0,
  );
  const spotsReviewedBetween = (inHours) =>
    new Set(
      myReviews
        .filter((r) => inHours(hanoiHour(r.createdAt)))
        .map((r) => r.spotId),
    ).size;
  const spotsRated = (cat) =>
    new Set(myReviews.filter((r) => r.ratings[cat] > 0).map((r) => r.spotId))
      .size;
  const stats = _badgeStats[uid];
  const holder = badgeHolder(uid);
  const reviews = myReviews.length;
  return {
    first_spot: mySpots.length,
    scout: mySpots.length,
    cartographer: mySpots.length,
    completionist: mySpots.filter(spotIsComplete).length,
    trendsetter: mySpots.reduce(
      (m, s) =>
        Math.max(
          m,
          new Set(
            s.reviews
              .map((r) => r.userId)
              .filter((id) => id && id !== 'anon' && id !== uid),
          ).size,
        ),
      0,
    ),
    first_review: reviews,
    regular: reviews,
    critic: reviews,
    century_club: reviews,
    pioneer: spots.filter((s) => {
      const all = s.reviews
        .slice()
        .sort((a, b) => (a.when || '').localeCompare(b.when || ''));
      return all.length > 0 && all[0].userId === uid;
    }).length,
    wordsmith: myReviews.reduce(
      (a, r) =>
        a + (r.txt ? r.txt.trim().split(/\s+/).filter(Boolean).length : 0),
      0,
    ),
    all_rounder: myReviews.filter((r) =>
      RCATS.every((c) => r.ratings[c[0]] >= 1),
    ).length,
    beer_sommelier: spotsRated('beer'),
    foodie: spotsRated('food'),
    the_usual: _sameSpotCheckins[uid] == null ? null : sameSpotCheckinMax(uid),
    hoi_hopper: stats ? stats.spots : null,
    bia_crawl: stats ? stats.night : null,
    photographer: myPhotos.length,
    gallery_owner: myPhotos.length,
    snapshot_star: myPhotos.reduce(
      (m, p) => Math.max(m, (p.likes || []).length),
      0,
    ),
    helpful: helpfulVotes,
    community_pillar: helpfulVotes,
    keeper_candle: _closureCredits[uid] == null ? null : _closureCredits[uid],
    curator: stats ? stats.list : null,
    hoarder:
      holder && Array.isArray(holder.bookmarks) ? holder.bookmarks.length : null,
    verified_spot: myVerified,
    trusted: myVerified,
    district_explorer: urbanAreas,
    all_districts: urbanAreas,
    old_quarter: reviewedIn((s) => s.district === 'Hoàn Kiếm'),
    tay_ho: reviewedIn((s) => s.district === 'Tây Hồ'),
    early_bird: spotsReviewedBetween((h) => h >= 9 && h < 12),
    golden_hour: spotsReviewedBetween((h) => h >= 17 && h < 19),
    night_owl: spotsReviewedBetween((h) => h >= 22 || h < 3),
    plastic_stool: reviewedIn((s) => (s.vibes || []).includes('Street-side')),
  };
}
// Badges the rules confirm from data. Invite and Family badges are added by their own
// functions; Legend counts whatever is earned here.
function badgesFor(uid) {
  const c = badgeCounts(uid);
  const earned = BADGES.filter(
    (b) => b.goal && b.id !== 'legend' && c[b.id] != null && c[b.id] >= b.goal,
  ).map((b) => b.id);
  if (earned.length >= LEGEND_GOAL) earned.push('legend');
  return earned;
}

async function checkBadges() {
  // Never from the saved copy or a profile kept on this phone: their counts
  // aren't the real ones.
  if (!cur || cur._offline || liveDown()) return;
  await loadBadgeData(cur.id);
  const earned = [
    ...badgesFor(cur.id),
    ...(await referralBadgesFor(cur.id)),
    ...(await familyBadgeFor(cur.id)),
  ];
  const existing = cur.badges || [];
  // badgesFor can't see invite or Family badges, but they count toward Legend.
  const others = new Set(validBadgeIds([...existing, ...earned]));
  others.delete('legend');
  if (others.size >= LEGEND_GOAL && !earned.includes('legend'))
    earned.push('legend');
  const newOnes = earned.filter((b) => !existing.includes(b));
  if (!newOnes.length) return;
  const updated = [...new Set([...existing, ...earned])];
  await db.from('profiles').update({ badges: updated }).eq('id', cur.id);
  cur.badges = updated;
  if (profilesCache[cur.id]) profilesCache[cur.id].badges = updated;
  // The database dates each new badge; until that's read back, it's today.
  newOnes.forEach((bid) => (_badgeJustNow[bid] = Date.now()));
  db.from('profiles')
    .select('badge_dates')
    .eq('id', cur.id)
    .maybeSingle()
    .then(({ data }) => {
      if (!data || !data.badge_dates) return;
      cur.badge_dates = data.badge_dates;
      if (profilesCache[cur.id]) profilesCache[cur.id].badge_dates = data.badge_dates;
    }, () => {});
  for (const bid of newOnes) {
    const b = BADGES.find((x) => x.id === bid);
    if (b) await showBadgeToast(b);
  }
  if (hallOfFameEarned(updated) && !cur.title) {
    setTimeout(() => showTitlePicker(), 1200);
  }
}

function crownFor(uid) {
  const u = uid === cur?.id ? cur : profilesCache[uid] || null;
  return u && u.title ? titleIconFor(u) + ' ' : '';
}

function showTitlePicker() {
  const titles = [
    '👑 Bia Hơi King',
    '👑 Bia Hơi Queen',
    '🏮 Grand Uncle',
    '🏮 Grand Auntie',
  ];
  const btns = titles
    .map(
      (t) =>
        '<button class="btn-line" style="padding:14px 8px;display:flex;flex-direction:column;align-items:center;gap:5px;font-size:14px;cursor:pointer" data-tt="' +
        t +
        '" onclick="pickTitle(this)">' +
        '<span class="title-pick-ic">' +
        titleIcon(t) +
        '</span>' +
        '<span style="font-weight:700">' +
        t.split(' ').slice(1).join(' ') +
        '</span></button>',
    )
    .join('');
  modal(
    '<div style="text-align:center">' +
      '<div class="es-ico" style="margin-bottom:10px">' + ic('legend-full') + '</div>' +
      '<h2 style="margin:0 0 8px">Hall of Fame unlocked!</h2>' +
      '<p style="color:var(--muted);font-size:13px;margin:0 0 18px">You\'re in the <strong>Bác Hơi Hall of Fame</strong>. Choose your title. It will appear before your name and on the Hall of Fame wall forever.</p>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px">' +
      btns +
      '</div>' +
      '<p style="font-size:11px;color:var(--muted)">This choice is permanent.</p>' +
      '</div>',
  );
}
function pickTitle(el) {
  setTitle(el.dataset.tt);
}

async function setTitle(t) {
  if (!cur) return;
  const { data, error } = await db.rpc('claim_title', { p_title: t });
  if (error) return alert('Error saving title: ' + error.message);
  if (data !== 'ok') {
    closeModal();
    showToast(
      data === 'already set'
        ? 'You already have a title. It can only be chosen once.'
        : "We couldn't confirm all your badges yet, so your title wasn't saved.",
      5000,
    );
    return;
  }
  cur.title = t;
  if (profilesCache[cur.id]) profilesCache[cur.id].title = t;
  closeModal();
  showToast(titleIcon(t) + ' ' + esc(titleText(t)) + '! You are now in the Bác Hơi Hall of Fame!', 4000);
}

/* ============================================================
   WRAPPED — personal recap + districts-explored tracker
   ============================================================ */
async function myCheckedInSpotIds(uid) {
  try {
    const { data } = await db
      .from('check_ins')
      .select('spot_id')
      .eq('user_id', uid);
    return (data || []).map((r) => r.spot_id).filter(Boolean);
  } catch (e) {
    return [];
  }
}
// Check-ins load asynchronously but badgesFor() is synchronous, so callers load
// them first and it reads the result from here.
const _sameSpotCheckins = {};
async function loadSameSpotCheckins(uid) {
  if (cur && uid === cur.id) {
    const counts = {};
    (await myCheckedInSpotIds(uid)).forEach((id) => (counts[id] = (counts[id] || 0) + 1));
    _sameSpotCheckins[uid] = Object.values(counts).reduce((m, n) => Math.max(m, n), 0);
    return;
  }
  // Other people's check-ins are private. Admins get this one number; anyone else gets
  // null, meaning "not known", and a badge they've earned still shows from their profile.
  const { data, error } = await db.rpc('same_spot_checkin_max', { p_user: uid });
  _sameSpotCheckins[uid] = error ? null : data;
}
function sameSpotCheckinMax(uid) {
  return _sameSpotCheckins[uid] || 0;
}
function districtsBarInnerHTML(count, total) {
  const pct = total ? Math.round((count / total) * 100) : 0;
  return (
    '<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:6px"><span>' +
    count +
    ' / ' +
    total +
    '</span><span style="color:var(--muted);font-weight:400">' +
    pct +
    '%</span></div><div style="background:var(--line);border-radius:6px;height:8px;overflow:hidden"><div style="background:var(--gold);height:100%;width:' +
    pct +
    '%"></div></div>'
  );
}
function districtsWidgetHTML(count, total, id) {
  return (
    '<div class="sec">' + ic('areas') + ' Areas explored</div><div id="' +
    id +
    '" style="background:var(--paper);border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin-bottom:8px">' +
    districtsBarInnerHTML(count, total) +
    '</div>'
  );
}
async function wrappedStats(uid) {
  const spotIds = await myCheckedInSpotIds(uid);
  const checkinCounts = {};
  spotIds.forEach((id) => (checkinCounts[id] = (checkinCounts[id] || 0) + 1));
  const checkedSpots = [...new Set(spotIds)].map(byId).filter(Boolean);

  const myReviews = [];
  spots.forEach((s) =>
    s.reviews.forEach((r) => {
      if (r.userId === uid)
        myReviews.push({ ...r, spotId: s.id, spotName: spotTitle(s), district: s.district });
    }),
  );
  const myPhotos = spots.flatMap((s) =>
    allPhotos(s).filter((p) => p.uploaded_by === uid),
  );

  // Only the 12 urban districts count, as on the passport and the badges.
  const districts = new Set();
  checkedSpots.forEach((s) => URBAN_DISTRICTS.includes(s.district) && districts.add(s.district));
  myReviews.forEach((r) => URBAN_DISTRICTS.includes(r.district) && districts.add(r.district));

  const visitedSpotIds = new Set([
    ...checkedSpots.map((s) => s.id),
    ...myReviews.map((r) => r.spotId),
  ]);

  let topSpot = null;
  if (checkedSpots.length) {
    let bestCount = -1,
      bestRating = -1;
    checkedSpots.forEach((s) => {
      const c = checkinCounts[s.id] || 0;
      const r = spotAvg(s);
      if (c > bestCount || (c === bestCount && r > bestRating)) {
        topSpot = s;
        bestCount = c;
        bestRating = r;
      }
    });
  }
  if (!topSpot && myReviews.length) {
    const bySpot = {};
    myReviews.forEach((r) => {
      const s = byId(r.spotId);
      if (!s) return;
      const rating = revAvg(r);
      if (!bySpot[r.spotId] || rating > bySpot[r.spotId].rating)
        bySpot[r.spotId] = { spot: s, rating };
    });
    const arr = Object.values(bySpot).sort((a, b) => b.rating - a.rating);
    topSpot = arr.length ? arr[0].spot : null;
  }

  const u = userById(uid) || {};
  const earned = badgesFor(uid);
  const allEarned = validBadgeIds([...(earned || []), ...(u.badges || [])]);

  return {
    spotsVisited: visitedSpotIds.size,
    districtsCount: districts.size,
    districtsTotal: URBAN_DISTRICTS.length,
    reviewsWritten: myReviews.length,
    photosAdded: myPhotos.length,
    badgesEarned: allEarned.length,
    badgesTotal: BADGES.length,
    topSpot,
    memberSince: u.since || '',
  };
}
function wrappedTile(icon, value, label) {
  return (
    '<div style="background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:14px 10px;text-align:center">' +
    '<div style="font-size:24px">' +
    icon +
    '</div><div style="font-size:22px;font-weight:800;margin:4px 0 2px">' +
    value +
    '</div><div style="font-size:11px;color:var(--muted)">' +
    label +
    '</div></div>'
  );
}
async function showWrapped() {
  if (!cur) return authModal(false);
  navPush('wrapped');
  openSidebar();
  if (liveDown()) {
    document.getElementById('sidebarBody').innerHTML = livePageHTML('Bia Hơi Wrapped', 'Your Wrapped', 'showWrapped');
    return;
  }
  {
    var _tb = document.querySelector('.toolbar');
    if (_tb) _tb.style.display = 'none';
  }
  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel"><span class="back" onclick="bhBack()">' + ic('back') + ' ' + backLbl('All spots') + '</span><div style="text-align:center;padding:30px;color:var(--muted)">Loading your Wrapped…</div></div>';

  const st = await wrappedStats(cur.id);
  window._lastWrapped = st;

  const topSpotHTML = st.topSpot
    ? '<div class="list-item" onclick="showDetail(\'' +
      st.topSpot.id +
      '\')">' +
      (st.topSpot.photos && st.topSpot.photos.length
        ? '<img class="list-thumb" ' + photoSrc(st.topSpot.photos[0].url, 62, 62) + ' alt="">'
        : '<div class="list-thumb-ph">' + ic('checkin-full') + '</div>') +
      '<div class="list-text"><h3>' +
      esc(spotTitle(st.topSpot)) +
      '</h3><div class="meta"><span>' +
      esc(spotWhere(st.topSpot)) +
      '</span></div></div></div>'
    : '<div class="txt-muted" style="padding:6px 0">Check in or review a spot to find your top spot.</div>';

  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel">' +
    '<span class="back" onclick="bhBack()">' + ic('back') + ' ' + backLbl('All spots') + '</span>' +
    '<h2 style="margin:4px 0 2px">' + ic('wrapped-full') + ' Your Bác Hơi Wrapped</h2>' +
    '<div style="font-size:12px;color:var(--muted);margin-bottom:14px">Member since ' +
    (st.memberSince || '–') +
    '</div>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px">' +
    wrappedTile(ic('checkin-full'), st.spotsVisited, 'Spots visited') +
    wrappedTile(ic('areas-full'), st.districtsCount + '/' + st.districtsTotal, 'Areas explored') +
    wrappedTile(ic('review-full'), st.reviewsWritten, 'Reviews written') +
    wrappedTile(ic('photos-full'), st.photosAdded, 'Photos added') +
    wrappedTile(ic('cap-full'), st.badgesEarned + '/' + st.badgesTotal, 'Badges earned') +
    '</div>' +
    districtsWidgetHTML(st.districtsCount, st.districtsTotal, 'districtsWidgetWrapped') +
    '<div class="sec">' + ic('topspots') + ' Your top spot</div>' +
    topSpotHTML +
    '<button class="btn-gold" style="width:100%;margin-top:16px" onclick="shareWrapped()">' + ic('share-full') + ' Share my Wrapped</button>' +
    '</div>';
  document.getElementById('sidebar').scrollTop = 0;
}
async function shareWrapped() {
  const st = window._lastWrapped || (cur ? await wrappedStats(cur.id) : null);
  if (!st) return;
  const text =
    'My Bác Hơi Wrapped 🍺 ' +
    st.spotsVisited +
    ' spots visited, ' +
    st.districtsCount +
    '/' +
    st.districtsTotal +
    ' areas explored, ' +
    st.reviewsWritten +
    ' reviews written' +
    (st.topSpot ? ', top spot: ' + spotTitle(st.topSpot) : '') +
    '.';
  const url = 'https://bachoi.app/';
  if (navigator.share) {
    try {
      await navigator.share({ title: 'My Bác Hơi Wrapped', text, url });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text + ' ' + url);
    showToast(ic('link') + ' Wrapped summary copied to clipboard!');
  } catch (e) {
    prompt('Copy this:', text + ' ' + url);
  }
}

async function showQuests() {
  navPush('quests');
  openSidebar();
  if (liveDown()) {
    document.getElementById('sidebarBody').innerHTML = livePageHTML('Badges & quests', 'Your badges and quests', 'showQuests');
    return;
  }
  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel"><div style="text-align:center;padding:30px;color:var(--muted)">Loading…</div></div>';

  const familyHTML = await familyChecklistHTML();

  const { data: legendData } = await readAllRows('profiles', () =>
    db.from('profiles').select('id,name,title,crown_style').not('title', 'is', null),
  );
  const legends = legendData || [];

  const legendsHTML = legends.length
    ? '<div class="legends-wall">' +
      legends
        .map(
          (u) =>
            '<div class="legend-card" onclick="showProfile(\'' +
            u.id +
            '\')">' +
            '<div class="legend-av gold-anim"><span style="font-size:24px">' +
            titleIconFor(u) +
            '</span></div>' +
            '<div class="legend-lbl">' +
            esc(u.title.split(' ').slice(1).join(' ')) +
            '</div>' +
            '<div class="legend-name">' +
            esc(u.name) +
            '</div></div>',
        )
        .join('') +
      '</div>'
    : '<div class="legends-empty">' +
      '<div style="font-size:36px;margin-bottom:8px">' + ic('glass-full') + '</div>' +
      '<p style="font-weight:700;margin:0 0 5px;font-size:15px">Nobody here yet</p>' +
      '<p style="color:var(--muted);font-size:13px;margin:0">Earn all ' +
      HALL_OF_FAME_COUNT +
      ' Hall of Fame badges, choose your title, and be the first in the Hall of Fame. Glory awaits.</p>' +
      '</div>';

  // Progress section for logged-in users
  let progressHTML = '';
  if (cur) {
    const uid = cur.id;
    await loadBadgeData(uid);
    const list = badgeProgressList(uid);
    const done = list.filter((x) => x.isEarned).length;
    const total = BADGES.length;

    function qi(x) {
      const b = x.badge;
      const pct = Math.round(x.progress * 100);
      return (
        '<div class="qitem' +
        (x.isEarned ? ' done' : '') +
        '">' +
        '<button type="button" class="qi-icon qi-cap" data-bid="' +
        b.id +
        '" data-uid="' +
        esc(cur.id) +
        '" onclick="openBadgeCard(\'' +
        b.id +
        '\')" aria-label="About ' +
        esc(b.name) +
        '">' +
        badgeCapFor(x, 'cap-row') +
        '</button>' +
        '<div class="qi-body">' +
        '<div class="qi-name">' +
        b.name +
        '</div>' +
        '<div class="qi-desc">' +
        b.desc +
        '</div>' +
        (x.isCount && x.total > 1
          ? '<div class="qprog"><div class="qprog-fill' +
            (x.isEarned ? ' gn' : '') +
            '" style="width:' +
            pct +
            '%"></div></div>' +
            '<div class="qi-num">' +
            x.current +
            ' / ' +
            x.total +
            '</div>'
          : '') +
        '</div>' +
        '<div class="qi-chk">' +
        (x.isEarned ? ic('success-full') : '') +
        '</div></div>'
      );
    }

    progressHTML =
      '<div class="sec" style="margin-top:14px">Your Progress (' +
      done +
      ' / ' +
      total +
      ' badges)</div>' +
      BADGE_SECTIONS.map(([sec, label]) => {
        const items = list.filter((x) => x.badge.sec === sec);
        return items.length
          ? '<div class="qsec">' + label + '</div>' + items.map(qi).join('')
          : '';
      }).join('');
    // Hall of Fame: a special unlock, shown only to whoever has it.
    if (cur.title || hallOfFameEarned(list.filter((x) => x.isEarned).map((x) => x.badge.id)))
      progressHTML +=
        '<div class="qitem done"><div class="qi-icon">' +
        capHTML('hall_of_fame', 'earned', 1, 'cap-row') +
        '</div><div class="qi-body"><div class="qi-name">Hall of Fame</div><div class="qi-desc">' + esc(HALL_OF_FAME_BADGE.desc) + '</div></div><div class="qi-chk">' +
        ic('success-full') +
        '</div></div>';
    const ac = awardCounts(uid);
    progressHTML +=
      '<div class="sec" style="margin-top:14px">' + ic('awards') + ' Monthly Awards</div>' +
      '<p style="font-size:12px;color:var(--muted);margin:0 0 8px">Won automatically each month. Reach ×' +
      AWARD_PRESTIGE +
      ' for a prestige badge</p>' +
      MONTHLY_AWARDS.map((a) => {
        const n = ac[a.type] || 0,
          pr = n >= AWARD_PRESTIGE;
        return (
          '<div class="qitem' +
          (n > 0 ? ' done' : '') +
          '">' +
          '<div class="qi-icon">' +
          awardCapHTML(a, n) +
          '</div>' +
          '<div class="qi-body">' +
          '<div class="qi-name">' +
          a.name +
          (n > 0
            ? ' <span style="color:var(--gold-dark);font-weight:800">×' +
              n +
              '</span>'
            : '') +
          '</div>' +
          '<div class="qi-desc">' +
          (pr
            ? ic('prestige-full') + ' ' + a.prestigeName + ': prestige unlocked!'
            : n > 0
              ? 'Win ' +
                (AWARD_PRESTIGE - n) +
                ' more for the ' +
                a.prestigeName +
                ' badge'
              : 'Be the top this month to win it') +
          '</div>' +
          (n > 0
            ? '<div class="qprog"><div class="qprog-fill' +
              (pr ? ' gn' : '') +
              '" style="width:' +
              Math.min(100, Math.round((n / AWARD_PRESTIGE) * 100)) +
              '%"></div></div><div class="qi-num">' +
              Math.min(n, AWARD_PRESTIGE) +
              ' / ' +
              AWARD_PRESTIGE +
              '</div>'
            : '') +
          '</div>' +
          '<div class="qi-chk">' +
          (pr ? ic('success-full') : '') +
          '</div></div>'
        );
      }).join('');
  }

  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel">' +
    '<span class="back" onclick="bhBack()">' + ic('back') + ' ' + backLbl('All spots') + '</span>' +
    '<h2 style="margin:0 0 4px">' + ic('cap') + ' Badges &amp; Quests</h2>' +
    '<p style="font-size:13px;color:var(--muted);margin:0 0 14px">Explore Vietnam\'s bia hơi scene and earn badges</p>' +
    familyHTML +
    '<div class="sec">' + ic('legend') + ' Bác Hơi Hall of Fame</div>' +
    '<p style="font-size:12px;color:var(--muted);margin:0 0 8px">For members who earn all ' +
    HALL_OF_FAME_COUNT +
    ' badges (every badge except Keeper of the Candle). The Bác Hơi Legend badge comes earlier, at ' +
    LEGEND_GOAL +
    '.</p>' +
    legendsHTML +
    (cur
      ? progressHTML
      : '<div style="font-size:13px;color:var(--muted);text-align:center;padding:20px 0">Sign in to track your quest progress.</div>') +
    '</div>';
}

function fireConfetti() {
  const c = document.createElement('canvas');
  c.style.cssText =
    'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:9999';
  document.body.appendChild(c);
  const x = c.getContext('2d');
  c.width = innerWidth;
  c.height = innerHeight;
  const cols = [
    '#f5b301',
    '#ff6b35',
    '#4caf50',
    '#2196f3',
    '#e91e63',
    '#ff9800',
  ];
  const ps = Array.from({ length: 70 }, () => ({
    x: Math.random() * innerWidth,
    y: -20,
    vx: (Math.random() - 0.5) * 5,
    vy: Math.random() * 3 + 2,
    col: cols[Math.floor(Math.random() * cols.length)],
    sz: Math.random() * 7 + 4,
    r: Math.random() * 360,
    vr: (Math.random() - 0.5) * 10,
  }));
  let f = 0;
  (function draw() {
    x.clearRect(0, 0, c.width, c.height);
    ps.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      p.vy += 0.06;
      x.save();
      x.translate(p.x, p.y);
      x.rotate((p.r * Math.PI) / 180);
      x.fillStyle = p.col;
      x.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz);
      x.restore();
    });
    if (++f < 100) requestAnimationFrame(draw);
    else c.remove();
  })();
}
/* ── HELPERS: generic toast (used app-wide, not just for badges) ── */
function showToast(msg, duration) {
  const el = document.getElementById('badgeToast');
  el.innerHTML = msg;
  el.classList.add('show');
  const plain = (msg || '').replace(/<[^>]+>/g, '');
  const dur = Math.max(
    duration || 0,
    Math.min(7000, Math.max(2600, plain.length * 60)),
  );
  clearTimeout(window._toastT);
  window._toastT = setTimeout(() => el.classList.remove('show'), dur);
}
// Badge unlocked: the cap flips one turn while beer fills it, the earned cap
// fades in over it as it lands (kit README), and confetti. Still: the earned cap.
// Bia Crawl, the first badge you can earn by checking in, also gets the Check in
// moment's tick, stamped onto the cap once it lands.
const STAMP_BADGES = ['bia_crawl'];
function capTickHTML() {
  const sym = document.getElementById('bh-checkin-full');
  const tick = sym && (sym.innerHTML.match(/<g class="tick">[\s\S]*?<\/g>/) || [])[0];
  return tick
    ? '<svg class="cap-tick" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + tick + '</svg>'
    : '';
}
async function badgeRewardHTML(id) {
  const stamp = STAMP_BADGES.includes(id) ? capTickHTML() : '';
  const t = motionReduced() ? null : await capFiles(id);
  const svg = t && capProgressSVG(t, 1);
  if (!svg)
    return stamp
      ? '<span class="bh-reward cap-reward"><span class="cap-stack">' + capHTML(id, 'earned', 1, 'cap-lg') + '</span>' + stamp + '</span>'
      : capHTML(id, 'earned', 1, 'cap-lg');
  return (
    '<span class="bh-reward cap-reward' +
    (stamp ? ' has-stamp' : '') +
    '"><span class="cap-stack">' +
    svg.replace('<g transform="translate(0 19.5)">', '<g class="cap-beer" transform="translate(0 19.5)">') +
    '<img class="cap cap-lg cap-earned" src="' +
    CAP_DIR +
    id +
    '.svg" alt="" aria-hidden="true"></span>' +
    stamp +
    confettiHTML() +
    '</span>'
  );
}
async function showBadgeToast(b) {
  await _stampP; // a New place stamp plays first
  await momentsWait();
  const capH = await badgeRewardHTML(b.id);
  return new Promise((res) => {
    const old = document.getElementById('badgeCard');
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'badgeCard';
    el.className = 'moment-card badge-card';
    el.setAttribute('role', 'status');
    el.innerHTML =
      '<div class="badge-card-kicker">' + ic('celebrate-full') + ' Badge unlocked</div>' +
      '<div class="badge-card-cap">' +
      capH +
      '</div>' +
      '<div class="moment-title">' +
      esc(b.name) +
      '</div>' +
      '<div class="moment-sub">' +
      esc(b.desc || '') +
      '</div>' +
      '<button type="button" class="badge-card-how">See how ' + ic('next') + '</button>';
    document.body.appendChild(el);
    // See how: close the pop-up and open the badge's card. Pointing at the
    // pop-up or focusing the link holds it on screen.
    let timer = null;
    const done = () => {
      clearTimeout(timer);
      el.classList.remove('show');
      setTimeout(() => {
        if (el.parentNode) el.remove();
        res();
      }, 350);
    };
    el._done = done;
    const hold = () => clearTimeout(timer);
    const go = () => (timer = setTimeout(done, 4500));
    const how = el.querySelector('.badge-card-how');
    how.onclick = () => {
      done();
      openBadgeCard(b.id, cur && cur.id);
    };
    how.addEventListener('pointerenter', hold);
    how.addEventListener('focus', hold);
    how.addEventListener('pointerleave', go);
    how.addEventListener('blur', go);
    const rw = el.querySelector('.cap-reward');
    if (rw && rw.querySelector('.cap-earned'))
      playOn(rw, 'is-fill is-flip is-confetti' + (rw.classList.contains('has-stamp') ? ' is-stamp' : ''));
    requestAnimationFrame(() => el.classList.add('show'));
    go();
  });
}

function inlineBadges(uid) {
  const u = profilesCache[uid];
  if (!u || !u.badges || !u.badges.length) return '';
  return `<span class="inline-badges">${u.badges
    .slice(0, 3)
    .map((bid) => {
      const b = BADGES.find((x) => x.id === bid);
      return b
        ? '<span title="' + esc(b.name) + '">' + capHTML(b.id, 'earned', 1, 'cap-xs') + '</span>'
        : '';
    })
    .join('')}</span>`;
}

/* ── The badge card: what a badge is for, and when it was earned ──
   Tap a badge on a profile (or on Badges & Quests, or See how on the pop-up).
   Earned: the date it was earned (the database notes it; badges earned before
   v0.44.1 just say "Earned"). Locked, on your own profile: how far along you are
   and, for Part of the Family, the steps left. On desktop a tooltip shows the
   name, what it's for and the date on hover or keyboard focus. */
const _badgeJustNow = {}; // id → when this session earned it (until the date loads)
const HALL_OF_FAME_BADGE = {
  id: 'hall_of_fame',
  name: 'Hall of Fame',
  desc: 'Earned every badge except Keeper of the Candle, or holds a title (Bia Hơi King or Queen, Grand Uncle or Grand Auntie).',
};
function badgeInfo(id) {
  return id === 'hall_of_fame' ? HALL_OF_FAME_BADGE : BADGES.find((b) => b.id === id) || null;
}
function badgeEarnedBy(uid, id) {
  const u = badgeHolder(uid) || {};
  const all = validBadgeIds([...badgesFor(uid), ...(u.badges || [])]);
  return id === 'hall_of_fame' ? !!u.title || hallOfFameEarned(all) : all.includes(id);
}
// When it was earned (ms), or null when the date isn't known.
function badgeDateOf(uid, id) {
  const u = badgeHolder(uid);
  const d = u && u.badge_dates && u.badge_dates[id];
  const t = d ? Date.parse(d) : NaN;
  if (!isNaN(t)) return t;
  return cur && uid === cur.id && _badgeJustNow[id] ? _badgeJustNow[id] : null;
}
function badgeWhenText(uid, id) {
  const t = badgeDateOf(uid, id);
  return t ? 'Earned ' + fmtVisitDate(t) : 'Earned';
}
function badgeBarHTML(done, total, label) {
  const pct = Math.round((Math.min(done, total) / total) * 100);
  return (
    '<div class="bc-prog"><div class="qprog" role="progressbar" aria-valuemin="0" aria-valuemax="' +
    total +
    '" aria-valuenow="' +
    Math.min(done, total) +
    '"><div class="qprog-fill" style="width:' +
    pct +
    '%"></div></div><div class="bc-prog-t">' +
    label +
    '</div></div>'
  );
}
// Your own locked badge: how far along, and what's left.
async function badgeNeedsHTML(b, x) {
  if (b.id === 'family') {
    const items = await familyChecklist();
    const done = items.filter((i) => i.done).length;
    const left = items.filter((i) => !i.done);
    return (
      badgeBarHTML(done, items.length, done + ' of ' + items.length + ' steps done') +
      (left.length
        ? '<div class="bc-steps-h">Still to do</div><ul class="bc-steps">' +
          left.map((i) => '<li><b>' + esc(i.label) + '</b><span>' + esc(i.desc) + '</span></li>').join('') +
          '</ul>'
        : '')
    );
  }
  const invites = { first_invite: 1, crew: 3, hype_uncle: 5 };
  if (invites[b.id]) {
    const n = await referralCount(cur.id);
    const g = invites[b.id];
    return (
      badgeBarHTML(n, g, Math.min(n, g) + ' of ' + g + (g === 1 ? ' friend' : ' friends') + ' joined') +
      '<button type="button" class="btn-line bc-act" onclick="closeModal();showInvite()">' +
      ic('invite') +
      ' Invite friends</button>'
    );
  }
  if (b.id === 'hall_of_fame') {
    const have = new Set(validBadgeIds([...badgesFor(cur.id), ...(cur.badges || [])]));
    const n = BADGES.filter((y) => !HALL_OF_FAME_EXEMPT.includes(y.id) && have.has(y.id)).length;
    return badgeBarHTML(n, HALL_OF_FAME_COUNT, n + ' of ' + HALL_OF_FAME_COUNT + ' badges');
  }
  if (x && x.isCount && x.total > 1) {
    const left = x.total - x.current;
    return badgeBarHTML(
      x.current,
      x.total,
      x.current.toLocaleString('en-US') + ' of ' + x.total.toLocaleString('en-US') + ' done · ' + left.toLocaleString('en-US') + ' to go',
    );
  }
  return '<p class="bc-when bc-locked">Not earned yet</p>';
}
async function openBadgeCard(id, uid) {
  badgeTipHide();
  const b = badgeInfo(id);
  if (!b) return;
  uid = uid || (cur && cur.id);
  const own = !!cur && uid === cur.id;
  const earned = badgeEarnedBy(uid, id);
  const x = badgeProgressList(uid).find((y) => y.badge.id === id);
  const capH = earned
    ? capHTML(id, 'earned', 1, 'cap-lg')
    : own && x
      ? badgeCapFor(x, 'cap-lg')
      : capHTML(id, 'locked', 0, 'cap-lg');
  const status = earned
    ? '<p class="bc-when">' + ic('success-full') + ' ' + esc(badgeWhenText(uid, id)) + '</p>'
    : own
      ? await badgeNeedsHTML(b, x)
      : '<p class="bc-when bc-locked">Not earned yet</p>';
  modal(
    '<div class="ff-grab" aria-hidden="true"></div>' +
      '<div class="bc">' +
      '<div class="bc-cap">' +
      capH +
      '</div>' +
      '<h2 class="bc-name">' +
      esc(b.name) +
      '</h2>' +
      '<p class="bc-desc">' +
      esc(b.desc) +
      '</p>' +
      status +
      '<button type="button" class="btn-line bc-close" onclick="closeModal()">Close</button>' +
      '</div>',
  );
  const m = document.getElementById('modal');
  if (m) m.classList.add('as-sheet', 'bc-sheet');
}

/* ── Desktop tooltip (mouse hover or keyboard focus on a badge) ── */
function badgeTipText(el) {
  const b = badgeInfo(el.dataset.bid);
  if (!b) return '';
  const uid = el.dataset.uid;
  const earned = badgeEarnedBy(uid, b.id);
  return (
    '<b>' +
    esc(b.name) +
    '</b><span>' +
    esc(b.desc) +
    '</span><em>' +
    esc(earned ? badgeWhenText(uid, b.id) : 'Not earned yet') +
    '</em>'
  );
}
function badgeTipShow(el) {
  let tip = document.getElementById('badgeTip');
  if (!tip) {
    tip = document.createElement('div');
    tip.id = 'badgeTip';
    tip.className = 'badge-tip';
    tip.setAttribute('role', 'tooltip');
    document.body.appendChild(tip);
  }
  tip.innerHTML = badgeTipText(el);
  tip.hidden = false;
  el.setAttribute('aria-describedby', 'badgeTip');
  const r = el.getBoundingClientRect();
  const w = tip.offsetWidth,
    h = tip.offsetHeight;
  const left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
  const above = r.top - h - 8;
  tip.style.left = left + 'px';
  tip.style.top = (above > 8 ? above : r.bottom + 8) + 'px';
}
function badgeTipHide() {
  const tip = document.getElementById('badgeTip');
  if (tip) tip.hidden = true;
  document.querySelectorAll('[aria-describedby="badgeTip"]').forEach((e) => e.removeAttribute('aria-describedby'));
}
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const el = e.target.closest && e.target.closest('[data-bid]');
  if (el) badgeTipShow(el);
});
document.addEventListener('pointerout', (e) => {
  const el = e.target.closest && e.target.closest('[data-bid]');
  if (el && !el.contains(e.relatedTarget)) badgeTipHide();
});
document.addEventListener('focusin', (e) => {
  const el = e.target.closest && e.target.closest('[data-bid]');
  if (el && el.matches(':focus-visible')) badgeTipShow(el);
  else badgeTipHide();
});
document.addEventListener('focusout', (e) => {
  if (e.target.closest && e.target.closest('[data-bid]')) badgeTipHide();
});
document.addEventListener('scroll', badgeTipHide, true);

/* ============================================================
   LEADERBOARD — top contributors by spots, reviews, helpful votes
   ============================================================ */
async function showLeaderboard(tab = 'spots') {
  navPush('leaderboard');
  openSidebar();
  if (liveDown()) {
    document.getElementById('sidebarBody').innerHTML = livePageHTML('Leaderboard', 'The leaderboard', 'showLeaderboard');
    return;
  }
  window._lbTab = tab;
  const scope = window._lbScope || 'all';
  if (cur && scope === 'following') await ensureFollowing();
  const foll = window._following || new Set();
  // Compute stats for every known user
  const stats = {};
  const addUser = (id) => {
    if (isPerson(id) && !stats[id])
      stats[id] = { spotsAdded: 0, reviews: 0, helpful: 0 };
  };
  spots.forEach((s) => {
    addUser(s.createdBy);
    if (stats[s.createdBy]) stats[s.createdBy].spotsAdded++;
    s.reviews.forEach((r) => {
      addUser(r.userId);
      if (r.userId && stats[r.userId]) {
        stats[r.userId].reviews++;
        stats[r.userId].helpful += (r.helpful || []).length;
      }
    });
  });
  // Sort by selected tab
  const key =
    tab === 'spots' ? 'spotsAdded' : tab === 'reviews' ? 'reviews' : 'helpful';
  const rows = Object.entries(stats)
    .map(([id, s]) => ({ id, ...s }))
    .filter(
      (u) =>
        u[key] > 0 &&
        (scope !== 'following' || foll.has(u.id) || u.id === (cur && cur.id)),
    )
    .sort((a, b) => b[key] - a[key])
    .slice(0, 20);

  const rankIcon = (i) =>
    i < 3
      ? ic(['gold', 'silver', 'bronze'][i], 'ic-medal')
      : `<span class="lb-rank">${i + 1}</span>`;
  const scoreLabel =
    tab === 'spots' ? 'Spots' : tab === 'reviews' ? 'Reviews' : 'Helpful votes';

  const tableRows = rows
    .map((u, i) => {
      const profile = profilesCache[u.id];
      const crown =
        profile && profile.title ? titleIconFor(profile) + ' ' : '';
      const name = profile
        ? crown + esc(profile.name)
        : `<span style="color:var(--muted)">User</span>`;
      const badges = inlineBadges(u.id);
      return `<tr onclick="showProfile('${u.id}')">
      <td class="lb-rank">${rankIcon(i)}</td>
      <td><a class="who-link" style="color:var(--ink);font-weight:600;cursor:pointer">${avatarHTML(u.id, 'av-rv')}${name}</a>${badges}${profile ? ` ${rolePill(profile.role)}` : ''}</td>
      <td class="lb-score">${u[key]}</td>
    </tr>`;
    })
    .join('');

  const tabBtns = ['spots', 'reviews', 'helpful']
    .map(
      (t) =>
        `<button class="lb-tab${t === tab ? ' on' : ''}" onclick="showLeaderboard('${t}')">${t === 'spots' ? ic('pin') + ' Spots' : t === 'reviews' ? ic('review') + ' Reviews' : ic('helpful') + ' Helpful'}</button>`,
    )
    .join('');

  document.getElementById('sidebarBody').innerHTML = `<div class="panel">
    <span class="back" onclick="bhBack()">${ic('back')} ${backLbl('All spots')}</span>
    <h2 style="margin:0 0 4px">${ic('leaderboard')} Leaderboard</h2>
    <p style="font-size:13px;color:var(--muted);margin:0 0 14px">Top contributors to Bác Hơi</p>
    <div class="lb-tabs">${tabBtns}</div>
    ${
      cur
        ? `<div style="display:flex;gap:6px;margin:8px 0 4px">
      <button onclick="setLbScope('all')" style="flex:1;padding:5px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid var(--line);background:${scope === 'all' ? 'var(--gold);color:var(--nav-bg)' : 'transparent;color:var(--ink)'}">Everyone</button>
      <button onclick="setLbScope('following')" style="flex:1;padding:5px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid var(--line);background:${scope === 'following' ? 'var(--gold);color:var(--nav-bg)' : 'transparent;color:var(--ink)'}">Following</button>
    </div>`
        : ''
    }
    ${
      rows.length
        ? `<table class="lb-table">
      <tr><th></th><th>Contributor</th><th style="text-align:right">${scoreLabel}</th></tr>
      ${tableRows}
    </table>`
        : `<div class="empty-note">${scope === 'following' ? 'Follow people to compare with your circle.' : 'No data yet. Be the first to contribute!'}</div>`
    }
  </div>`;
}
function setLbScope(s) {
  window._lbScope = s;
  showLeaderboard(window._lbTab || 'spots');
}

/* ============================================================
   SAFETY — block a member, delete your account
   ============================================================ */
// People the signed-in person has blocked. Their reviews, replies and photos are
// hidden from this person only; their ratings still count in scores, and spots
// they added stay. The database refuses replies, helpful votes, photo likes and
// follows between a blocked pair, and drops notifications between them.
let blockedIds = new Set();
const FORMER_MEMBER = 'A former member';
// A deleted account's reviews and spots carry 'former:<tag>' instead of a person.
const isFormer = (id) => /^former:/.test(String(id || ''));
// An id that belongs to a real member's profile.
const isPerson = (id) => !!id && id !== 'anon' && id !== 'seed' && !isFormer(id);
const isBlocked = (id) => !!id && blockedIds.has(String(id));
// If they can't be read, the ones already known stay (never an empty list).
async function loadBlocks() {
  if (cur) return loadBlocksFor(cur.id);
  blockedIds = new Set();
  _blocksFor = null;
  applyBlockedPhotos();
  return true;
}
// Photos by blocked people move aside (s.hiddenPhotos), so every gallery,
// thumbnail and the photo viewer skip them. Unblocking brings them back.
function applyBlockedPhotos() {
  spots.forEach((s) => splitSpotPhotos(s));
}
// A spot's photos in three lists: s.photos (place photos, the ones shown as
// covers, thumbnails, the top photos and the photo strip), s.menuPhotos (photos
// of the menu, kind 'menu') and s.hiddenPhotos (by people you've blocked).
// sort: back in the order they were added (after a photo moves).
function splitSpotPhotos(s, sort) {
  const hid = s.hiddenPhotos || [];
  const all = [...(s.photos || []), ...(s.menuPhotos || []), ...hid];
  if (sort || hid.length)
    all.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
  const shown = all.filter((p) => !isBlocked(p.uploaded_by));
  s.photos = shown.filter((p) => !isMenuPhoto(p));
  s.menuPhotos = shown.filter(isMenuPhoto);
  s.hiddenPhotos = all.filter((p) => isBlocked(p.uploaded_by));
}
function isMenuPhoto(p) {
  return !!p && p.kind === 'menu';
}
// Place and menu photos together, for counts (Gallery Owner and the other
// photo badges count every photo), likes and lookups by id.
function allPhotos(s) {
  return [...((s && s.photos) || []), ...((s && s.menuPhotos) || [])];
}
// Menu photos, newest first.
function menuPhotosOf(s) {
  return [...((s && s.menuPhotos) || [])].sort((a, b) =>
    String(b.created_at || '').localeCompare(String(a.created_at || '')),
  );
}
// Older than six months: the prices may have changed.
function menuIsOld(p) {
  const t = Date.parse((p && p.created_at) || '');
  if (!t) return false;
  const d = new Date();
  d.setMonth(d.getMonth() - 6);
  return t < d.getTime();
}
// A spot's cover, unless a blocked person took it.
function coverUrl(s) {
  const c = s && s.cover_photo_url;
  if (!c || (s.hiddenPhotos || []).some((p) => p.url === c)) return '';
  return c;
}
// The name to show for whoever added or named a spot.
function memberName(id) {
  if (isFormer(id)) return FORMER_MEMBER;
  if (isBlocked(id)) return 'A member';
  const u = userById(id);
  return u && u.name ? u.name : '';
}
// After a block or unblock: redraw whatever is open.
function refreshAfterBlock(uid) {
  if (_navSig === 'profile:' + uid) return showProfile(uid);
  if (_navSig === 'blocked') return showBlocked();
  const m = /^detail:(.+)$/.exec(_navSig || '');
  if (m && byId(m[1])) return showDetail(m[1]);
  if (_navSig === 'new') return showWhatsNew();
  renderList();
}
// The ⋯ menu on a review or a reply: Report and Block, as two separate items.
function contentMenu(type, id, uid, label) {
  if (!cur) return authModal(false);
  const name = (profilesCache[uid] || {}).name || label || 'this member';
  let btns =
    '<button class="btn-line" style="width:100%;margin-bottom:8px" onclick="modalGo(function(){reportContent(\'' +
    type +
    "','" +
    jsStr(id) +
    "','" +
    type +
    '\')})">' +
    ic('report-full') +
    ' Report this ' +
    type +
    '</button>';
  if (isPerson(uid) && uid !== cur.id)
    btns +=
      '<button class="btn-line" style="width:100%;margin-bottom:8px" onclick="modalGo(function(){blockUser(\'' +
      jsStr(uid) +
      '\')})">' +
      ic('blocked-full') +
      ' Block ' +
      esc(name) +
      '</button>';
  modal(
    '<h2 style="margin:0 0 12px;font-size:18px">Options</h2>' +
      btns +
      '<button class="btn-gold" style="width:100%;margin-top:2px" onclick="closeModal()">Close</button>',
  );
}
// The ⋯ menu on someone else's profile.
function profileMoreMenu(uid) {
  if (!cur || uid === cur.id) return;
  const name = (profilesCache[uid] || {}).name || 'this member';
  const btn = isBlocked(uid)
    ? '<button class="btn-line" style="width:100%;margin-bottom:8px" onclick="modalGo(function(){unblockUser(\'' +
      jsStr(uid) +
      '\')})">' +
      ic('undo') +
      ' Unblock ' +
      esc(name) +
      '</button>'
    : '<button class="btn-line" style="width:100%;margin-bottom:8px" onclick="modalGo(function(){blockUser(\'' +
      jsStr(uid) +
      '\')})">' +
      ic('blocked-full') +
      ' Block ' +
      esc(name) +
      '</button>';
  modal(
    '<h2 style="margin:0 0 12px;font-size:18px">Options</h2>' +
      btn +
      '<button class="btn-gold" style="width:100%;margin-top:2px" onclick="closeModal()">Close</button>',
  );
}
function blockUser(uid) {
  if (!cur) return authModal(false);
  if (!isPerson(uid) || uid === cur.id) return;
  const name = esc((profilesCache[uid] || {}).name || 'this member');
  modal(
    '<div class="es-ico" style="margin-bottom:6px">' +
      ic('blocked-full') +
      '</div><h2 style="margin:0 0 8px;font-size:18px">Block ' +
      name +
      '?</h2><p style="font-size:14px;line-height:1.5;color:var(--muted);margin:0 0 16px">You won’t see their reviews, replies or photos, and they can’t reply to or react to yours. They won’t be told.</p>' +
      '<button id="blockGo" class="btn-gold" style="width:100%;margin-bottom:8px" onclick="confirmBlock(\'' +
      jsStr(uid) +
      '\')">Block</button><button class="btn-line" style="width:100%" onclick="closeModal()">Cancel</button>',
  );
}
async function confirmBlock(uid) {
  const btn = document.getElementById('blockGo');
  if (btn) btn.disabled = true;
  const { error } = await db.from('blocks').insert({ blocker: cur.id, blocked: uid });
  // Already blocked (a second tap, or another tab) counts as done.
  if (error && error.code !== '23505') {
    if (btn) btn.disabled = false;
    return showToast("Couldn't block. Please try again.");
  }
  blockedIds.add(uid);
  if (window._following) window._following.delete(uid);
  applyBlockedPhotos();
  notifs = notifs.filter((n) => !isBlocked(n.actor_id));
  updateBell();
  const name = esc((profilesCache[uid] || {}).name || 'They');
  showToast(ic('blocked-full') + ' ' + name + ' is blocked. You can undo this in Settings.');
  // Close the dialog (and its Back entry) first, so the view underneath redraws.
  modalGo(() => refreshAfterBlock(uid));
}
async function unblockUser(uid) {
  if (!cur) return;
  const { error } = await db.from('blocks').delete().eq('blocker', cur.id).eq('blocked', uid);
  if (error) return showToast("Couldn't unblock. Please try again.");
  blockedIds.delete(uid);
  applyBlockedPhotos();
  const name = esc((profilesCache[uid] || {}).name || 'They');
  showToast(ic('success-full') + ' ' + name + ' is unblocked.');
  refreshAfterBlock(uid);
}
// The readable message when the database refuses something between a blocked pair.
// It doesn't say who blocked whom.
function blockedError(error) {
  return !!error && /blocked/i.test(error.message || '');
}
// Opens a settings screen in the side panel, like a profile. Opened from another
// page: "← Settings" (or Back). Opened on its own (Appearance, signed out, straight
// from the menu): a Close button instead, like the Settings page.
function settingsPanel(sig, html) {
  navPush(sig);
  openSidebar();
  const tb = document.querySelector('.toolbar');
  if (tb) tb.style.display = 'none';
  const top = _navStack.length < 2;
  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel' +
    (top
      ? ' has-x"><button type="button" class="hub-x hub-x-abs" onclick="closePage()" aria-label="Close">' + ic('close') + '</button>'
      : '"><span class="back" onclick="bhBack()">' + ic('back') + ' ' + backLbl('Back') + '</span>') +
    html +
    '</div>';
  document.getElementById('sidebar').scrollTop = 0;
}
// Settings → Blocked people.
async function showBlocked() {
  if (!cur) return authModal(false);
  settingsPanel('blocked', '<h2 class="set-title">Blocked people</h2><div class="txt-muted">Loading…</div>');
  await loadBlocks();
  const ids = [...blockedIds];
  const miss = ids.filter((id) => !profilesCache[id]);
  if (miss.length) {
    try {
      const { data } = await db.from('profiles').select('id,name,avatar_url').in('id', miss);
      (data || []).forEach((p) => (profilesCache[p.id] = Object.assign(profilesCache[p.id] || {}, p)));
    } catch (e) {}
  }
  if (_navSig !== 'blocked') return;
  const rows = ids
    .map((id) => {
      const u = profilesCache[id] || { name: 'A member' };
      return (
        '<div class="blk-row">' +
        avatarHTML(u, 'blk-av') +
        '<span class="blk-name">' +
        esc(u.name) +
        '</span><button class="btn-line btn-sm" onclick="unblockUser(\'' +
        jsStr(id) +
        '\')">Unblock</button></div>'
      );
    })
    .join('');
  document.getElementById('sidebarBody').innerHTML =
    '<div class="panel"><span class="back" onclick="bhBack()">' +
    ic('back') +
    ' ' +
    backLbl('Back') +
    '</span><h2 class="set-title">Blocked people</h2>' +
    '<p class="set-note">People you block can’t reply to or react to your posts, and you won’t see theirs. They aren’t told.</p>' +
    (rows ||
      emptyStateHTML({
        icon: ic('blocked'),
        title: 'You haven’t blocked anyone.',
        text: 'To block someone, tap ' + ic('more') + ' on their profile or on one of their reviews.',
      })) +
    '</div>';
}
// What a blocked person's profile shows: just enough to unblock them.
function blockedProfileHTML(u) {
  return (
    '<div class="panel"><span class="back" onclick="bhBack()">' +
    ic('back') +
    ' All spots</span><div style="text-align:center;padding:36px 16px"><div class="es-ico" style="margin-bottom:10px">' +
    ic('blocked-full') +
    '</div><h2 style="margin:0 0 8px">' +
    esc(u.name) +
    '</h2><p style="color:var(--muted);font-size:14px;margin:0 0 18px">You blocked this member. You won’t see their reviews, replies or photos.</p><button class="btn-line" onclick="unblockUser(\'' +
    jsStr(u.id) +
    '\')">Unblock</button></div></div>'
  );
}

// Settings → Privacy & account → Delete account. The password is confirmed with the normal sign-in
// (behind the security check); the database then does the deleting. Photo files
// are removed through storage first, because deleting database rows alone would
// leave the files behind.
function showDeleteAccount() {
  if (!cur) {
    try {
      sessionStorage.setItem('bhAfterSignIn', 'delete-account');
    } catch (e) {}
    return authModal(false);
  }
  settingsPanel(
    'delete-account',
    '<form class="acct-del" novalidate onsubmit="submitDeleteAccount();return false">' +
      '<div class="es-ico">' +
      ic('warning-full') +
      '</div><h2 class="set-title">Delete your account?</h2>' +
      '<p><b>What goes.</b> Your profile, photos, lists, saved spots, check-ins, badges and everything else tied to you will be deleted. This can’t be undone.</p>' +
      '<p><b>What stays.</b> Your reviews and ratings stay, and so do spots you added, shown as by “a former member”. Tick “Also delete my reviews” to remove your reviews too.</p>' +
      '<label class="acct-tick"><input type="checkbox" id="delReviews"> <span>Also delete my reviews</span></label>' +
      // Browsers fill the text box before a password with the saved email unless
      // the form names its username; this hidden one takes that place.
      '<input type="email" name="username" autocomplete="username" value="' +
      esc(cur.email || '') +
      '" readonly hidden tabindex="-1" aria-hidden="true">' +
      '<label class="acct-lbl" for="delWord">Type DELETE to confirm</label>' +
      '<input id="delWord" name="confirm-word" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="DELETE">' +
      '<label class="acct-lbl" for="delPw">Enter your password</label>' +
      pwField('delPw', 'Password', '6px', 'current-password') +
      '<div id="cfTurnstile" class="acct-captcha"></div>' +
      '<div class="acct-err" id="delErr" role="alert"></div>' +
      '<button id="delGo" type="submit" class="btn-danger">Delete my account</button>' +
      '<button type="button" class="btn-line acct-cancel" onclick="bhBack()">Cancel</button>' +
      '<p class="set-note" style="margin-top:14px">Forgot your password? <a onclick="delResetPassword()">Reset it</a>, then come back here.</p>' +
      '</form>',
  );
  renderCaptcha();
}
// The reset form has its own security check, so this screen's one goes first
// (two on the page would share an id).
function delResetPassword() {
  const el = document.getElementById('cfTurnstile');
  if (el && el.closest('.acct-del')) el.remove();
  forgotPasswordModal();
}
function delErr(msg) {
  const el = document.getElementById('delErr');
  if (el) el.textContent = msg || '';
}
async function submitDeleteAccount() {
  if (!cur) return;
  const word = val('delWord').normalize('NFC').toUpperCase();
  const pw = (document.getElementById('delPw') || {}).value || '';
  const alsoReviews = !!(document.getElementById('delReviews') || {}).checked;
  delErr('');
  if (word !== 'DELETE' && word !== 'XÓA' && word !== 'XOA')
    return delErr('Type DELETE in the box to confirm.');
  if (!pw) return delErr('Enter your password.');
  const btn = document.getElementById('delGo');
  const busy = (on) => {
    if (!btn) return;
    btn.disabled = on;
    btn.textContent = on ? 'Deleting…' : 'Delete my account';
  };
  const said = {
    'not signed in': 'You’ve been signed out. Sign in again to delete your account.',
    'sign in again': 'Please enter your password again.',
    'last admin': 'You’re the only admin. Make someone else an admin first.',
  };
  if (captchaPending()) return delErr(CAPTCHA_PENDING_MSG);
  busy(true);
  // 1. The password, with the normal sign-in, before anything is removed.
  const { error: pwErr } = await db.auth.signInWithPassword({
    email: cur.email,
    password: pw,
    options: { captchaToken: getCaptchaToken() },
  });
  resetCaptcha();
  if (pwErr) {
    busy(false);
    const wrong =
      pwErr.code === 'invalid_credentials' ||
      /invalid login credentials/i.test(pwErr.message || '');
    return delErr(
      wrong ? 'That password isn’t right.' : authErrorMessage(pwErr, 'Something went wrong. Please try again.'),
    );
  }
  // 2. Photo files and profile pictures, through storage.
  const files = await db.rpc('account_file_paths');
  if (files.error) {
    busy(false);
    return delErr('Something went wrong. Please try again.');
  }
  // Each photo's thumbnail too (see PHOTO SIZES).
  const paths = [
    ...new Set(
      (files.data || []).flatMap((x) => photoPaths(typeof x === 'string' ? x : Object.values(x)[0])),
    ),
  ];
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await db.storage.from('spot-photos').remove(paths.slice(i, i + 100));
    if (error) {
      busy(false);
      return delErr('Couldn’t remove your photos. Please try again.');
    }
  }
  // 3. Everything else, in the database.
  const res = await db.rpc('delete_my_account', { p_delete_reviews: alsoReviews });
  if (res.error || res.data !== 'ok') {
    busy(false);
    return delErr(said[res.data] || 'Something went wrong. Please try again.');
  }
  // Signed out on this device only: the account no longer exists to sign out of.
  try {
    await db.auth.signOut({ scope: 'local' });
  } catch (e) {}
  try {
    Object.keys(localStorage)
      .filter((k) => k.includes(cur.id))
      .forEach((k) => localStorage.removeItem(k));
  } catch (e) {}
  // A fresh start, so nothing of theirs is left on screen.
  location.replace('/?goodbye=1');
}
function showGoodbye() {
  modal(
    '<div style="text-align:center"><div class="es-ico" style="margin-bottom:8px">' +
      ic('glass-full') +
      '</div><h2 style="margin:0 0 8px;font-size:18px">Goodbye</h2><p style="font-size:14px;line-height:1.5;margin:0 0 16px">Your account has been deleted. Thanks for every glass you shared.</p><button class="btn-gold" style="width:100%" onclick="closeModal()">Close</button></div>',
  );
}
// After sign-in: open the screen that asked for it (the delete-account web page
// links to /?account=delete).
function afterSignInGo() {
  let go = '';
  try {
    go = sessionStorage.getItem('bhAfterSignIn') || '';
    sessionStorage.removeItem('bhAfterSignIn');
  } catch (e) {}
  if (go === 'delete-account' && cur) setTimeout(showDeleteAccount, 300);
  if (go === 'share' && cur) setTimeout(shareRun, 300);
  else if (cur) setTimeout(joinResumeRun, 300); // back to what they tapped, signed out
}

/* ============================================================
   ONBOARDING / LEGAL — welcome overlay, About, policies, age gate
   ============================================================ */
function dismissWelcome() {
  const w = document.getElementById('welcomeOverlay');
  if (w) w.classList.add('hidden');
  // The short card (deep links) isn't the welcome, so it stays due for a normal visit.
  if (!(w && w.classList.contains('wc-short'))) {
    try {
      if (!localStorage.getItem('welcomed'))
        localStorage.setItem('bhWelcomedAt', new Date().toISOString());
      localStorage.setItem('welcomed', '1');
    } catch (e) {}
  }
  maybeShowEmailVerified();
}
// Both buttons on the card confirm age: the wording above them says so.
// how: nothing (look around / continue), true (Sign in) or 'signup' (Create a
// free account, straight to the sign-up form).
function acceptWelcome(how) {
  try {
    localStorage.setItem('bhAge18', '1');
  } catch (e) {}
  dismissWelcome();
  checkAnnouncement();
  // A shared Bia crawl waiting behind the 18+ card.
  if (window._crawlLink) {
    const cids = window._crawlLink;
    window._crawlLink = null;
    setTimeout(() => crawlFromLink(cids), 300);
  }
  const share = shareGet();
  if (how) {
    if (share) {
      try {
        sessionStorage.setItem('bhAfterSignIn', 'share');
      } catch (e) {}
    }
    openJoin(how === 'signup');
  } else if (share) setTimeout(shareRun, 300);
}
// One-time celebration after the signup email-confirmation link signs the
// user in. Waits until the welcome card is out of the way, since it sits in
// the stack alongside the modal.
function maybeShowEmailVerified() {
  const uid = window._pendingVerifiedFor;
  if (!uid) return;
  // The card is decided on DOMContentLoaded; showWelcomeGate() calls back here.
  if (!window._welcomeGateRan) return;
  const w = document.getElementById('welcomeOverlay');
  if (w && !w.classList.contains('hidden')) return;
  window._pendingVerifiedFor = null;
  const key = 'bhVerifiedShown_' + uid;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
  } catch (e) {}
  const name = cur && cur.id === uid && cur.name ? ', ' + esc(cur.name) : '';
  fireConfetti();
  modal(`<h2>${ic('success-full')} Your email is verified. Welcome to Bác Hơi${name}!</h2>
    <p>You're signed in and ready to go. Find a spot, leave a review, and help map the best bia hơi around.</p>
    <button class="btn-gold" style="width:100%;margin-top:10px" onclick="closeModal()">Start exploring ${ic('glass-full')}</button>`);
}
function showAbout() {
  modal(
    '<div class="scroll-fade" style="text-align:center;max-height:76vh;overflow-y:auto">' +
      '<div style="font-size:42px;margin-bottom:4px">' + ic('glass-full') + '</div>' +
      '<h2 style="margin:0 0 2px">About Bác Hơi</h2>' +
      '<div style="font-size:12px;color:var(--muted);margin-bottom:14px">v' +
      APP_VERSION +
      '</div>' +
      '<div style="text-align:left;font-size:13px;line-height:1.55">' +
      '<p style="margin:0 0 8px">Bác Hơi is a free, community-run map of Vietnam\'s bia hơi and fresh draft-beer spots, born in Hanoi and growing across the country. Every spot, review and photo is added by people who love Vietnam\'s street-corner beer culture.</p>' +
      '<p style="margin:0 0 8px">Our goal is simple: help you find a good, cheap, cold glass of bia hơi near you, and to celebrate the places that make it special.</p>' +
      '<p style="margin:0 0 8px"><b>Please enjoy responsibly.</b> Bác Hơi is intended for adults of legal drinking age (18+). Look after your friends, respect the neighbourhood, and never drink and drive.</p>' +
      '</div>' +
      '<div style="display:flex;gap:12px;justify-content:center;margin:16px 0 2px;font-size:12px"><a onclick="showPrivacy()" style="color:var(--muted);cursor:pointer;text-decoration:underline">Privacy</a><a onclick="showTerms()" style="color:var(--muted);cursor:pointer;text-decoration:underline">Terms</a></div>' +
      '<button class="btn-gold btn-sm" style="margin-top:10px" onclick="closeModal()">Close</button>' +
      '</div>',
  );
}
// webPath: the same text as a public web page (bachoi.app/terms/, /privacy/).
function policyModal(title, updated, bodyHtml, webPath) {
  modal(
    '<div class="scroll-fade" style="max-height:76vh;overflow-y:auto;text-align:left;padding-right:4px">' +
      '<h2 style="margin:0 0 2px">' +
      title +
      '</h2>' +
      '<div style="font-size:12px;color:var(--muted);margin-bottom:12px">Last updated: ' +
      updated +
      (webPath
        ? ' · <a class="policy-web" href="' + webPath + '" target="_blank" rel="noopener">' + ic('link') + ' Open as a web page</a>'
        : '') +
      '</div>' +
      bodyHtml +
      '<div style="margin-top:16px;text-align:right"><button class="btn-gold btn-sm" onclick="closeModal()">Close</button></div>' +
      '</div>',
  );
}
function _pp(t) {
  return (
    '<p style="font-size:13px;line-height:1.55;margin:0 0 8px">' + t + '</p>'
  );
}
function _ph(t) {
  return '<h3 style="font-size:15px;margin:14px 0 4px">' + t + '</h3>';
}
function showPrivacy() {
  policyModal(
    'Privacy Policy',
    '22 December 2026',
    _pp(
      'Bác Hơi ("we", "us") is a free, community-run, crowdsourced map of bia hơi and draft-beer spots. This policy explains what we collect and how we use it.',
    ) +
      _ph('Information we collect') +
      _pp(
        '<b>Account.</b> When you create an account we store your email address and the display name you choose. Sign-in is handled by our authentication provider.',
      ) +
      _pp(
        '<b>Content you post.</b> Spots, reviews, ratings, photos, replies, bookmarks and reports you submit are stored so the app can display them.',
      ) +
      _pp(
        '<b>Location.</b> If you use "Near me", your device shares your location with your browser, which uses it to sort spots by distance. It is not sent to us.',
      ) +
      _pp(
        '<b>Check-ins and Hết bia.</b> When you check in or report Hết bia, your location is sent to our server once to confirm you are near the spot. We do not store your location. We do record which spot you checked in at or reported, and when.',
      ) +
      _pp(
        '<b>Who can see your check-ins.</b> Your check-ins are private: other users cannot see which spots you checked in at or when. They can see how many check-ins a spot had this week and when it was last checked in, but not by whom, and any badges you earn. The people who run Bác Hơi can access these records to operate the app.',
      ) +
      _pp(
        '<b>Adding a spot.</b> When you place a pin, its position is sent to OpenStreetMap\'s address service (Nominatim) to look up the address. If you use "Use my location", that position is your own. What you type in "Where is it?" is sent to Photon, a search service run by komoot, to suggest places, along with the area your map is showing. If Photon finds nothing and you press Enter, it is sent once to OpenStreetMap\'s Nominatim instead. Neither service receives your account details. If you paste or share a Google Maps short link, it is sent to our server only to open it and read the place’s location; the link is not stored. If a shared place has no location in it, its name and address are sent to Photon to find it.',
      ) +
      _pp(
        '<b>Searching.</b> What you type in Search is matched against spots on your device. From 3 letters it is also sent to Photon, run by komoot, to suggest places, along with the area your map is showing (or Hanoi). If Photon finds nothing and you press Enter, it is sent once to OpenStreetMap\'s Nominatim instead. Neither service receives your account details.',
      ) +
      _pp(
        '<b>Nickname suggestions.</b> Other people see the nicknames suggested for a spot and how many +1s each has, but not who suggested them or who gave a +1. The people who run Bác Hơi can see both. If your suggestion is used, your display name shows on the spot as the person who named it.',
      ) +
      _pp(
        "<b>Device storage.</b> We use your browser's local storage to remember preferences such as your theme, Animations and age confirmation, your last few searches, and when you last opened Latest. We do not use advertising cookies or trackers.",
      ) +
      _pp(
        '<b>Analytics.</b> We use Cloudflare Web Analytics to see how many people visit the app. It is cookieless and collects no personal data.',
      ) +
      _ph('How we use it') +
      _pp(
        'To operate the app, display community content, award badges, prevent abuse, and contact you about your account.',
      ) +
      _ph('Storage and sharing') +
      _pp(
        'Data is stored with our backend and cloud-storage providers, who process it on our behalf. We do not sell your data. Content you post (including your display name, spots, reviews and photos) is public to other users. We may disclose information if required by law.',
      ) +
      _ph('Your choices') +
      _pp(
        'You can edit or delete the reviews, photos and spots you add. You can delete your account and its data at any time in Settings → Privacy &amp; account → Delete account, or at <a href="/delete-account/" target="_blank" rel="noopener">bachoi.app/delete-account</a>. Your reviews and ratings stay, shown as by "a former member", unless you choose to delete them too, and spots you added stay on the map. Your photos and everything else tied to you are deleted. Copies in our backups are gone within 90 days.',
      ) +
      _pp(
        'You can block other members. Blocks are private: the other person isn’t told.',
      ) +
      _ph('Age') +
      _pp(
        'Bác Hơi is intended only for adults of legal drinking age (18+). We do not knowingly collect information from anyone under 18.',
      ) +
      _ph('Security and changes') +
      _pp(
        'We take reasonable steps to protect your data, but no online service is completely secure. We may update this policy; the "last updated" date above will change.',
      ) +
      _ph('Contact') +
      _pp(
        'Questions about privacy? Email us at <a href="mailto:contact@bachoi.app">contact@bachoi.app</a>.',
      ),
    '/privacy/',
  );
}
// The same text is on bachoi.app/terms/ (terms/index.html). Change both together.
function showTerms() {
  policyModal(
    'Terms of Use',
    TERMS_UPDATED,
    _pp(
      'By using Bác Hơi you agree to these Terms. If you don’t agree, please don’t use the app.',
    ) +
      _ph('1. Who can use Bác Hơi') +
      _pp('You must be 18 or older, and of legal drinking age where you live.') +
      _ph('2. The service') +
      _pp(
        'Bác Hơi is a free, community-run map of bia hơi spots. Spots, ratings, photos, prices and hours are added by members and may be wrong, incomplete or out of date. Check details yourself before relying on them.',
      ) +
      _ph('3. Your account') +
      _pp(
        'One account per person. Keep your password to yourself; you’re responsible for what happens on your account. You can delete your account at any time in Settings → Privacy &amp; account → Delete account, or at <a href="/delete-account/" target="_blank" rel="noopener">bachoi.app/delete-account</a>.',
      ) +
      _ph('4. Your content') +
      _pp(
        'You keep ownership of what you post. You give us a free, worldwide, non-exclusive licence to show it in Bác Hơi and on its public pages, and to keep showing it as long as it stays up. If you delete your account, your reviews and ratings stay, shown as by “a former member”, unless you choose to delete them too. Your photos are deleted. Spots you added stay on the map.',
      ) +
      _ph('5. What you can’t post') +
      _pp('Swearing is fine. These aren’t:') +
      '<ul class="policy-list">' +
      [
        'Anything illegal, or that helps someone break the law',
        'Hate or harassment aimed at a person or group, or threats',
        'Sexual content',
        'Someone else’s personal details, such as a phone number, address or plate number',
        'Photos you didn’t take, or photos that single out people who clearly didn’t want to be photographed',
        'Fake spots, fake reviews, or reviews of a spot you own or work for',
        'Ads, spam or links to sell things',
        'Pretending to be someone else',
        'Content that makes drink-driving or heavy drinking look good',
      ]
        .map((t) => '<li>' + t + '</li>')
        .join('') +
      '</ul>' +
      _ph('6. Reporting and blocking') +
      _pp(
        'Use Report on any spot, review, reply or photo that breaks these Terms. The people who run Bác Hơi review every report and remove what breaks them. You can also block another member: you’ll stop seeing their reviews, replies and photos, and they can’t reply to or react to yours. They aren’t told.',
      ) +
      _ph('7. Moderation') +
      _pp(
        'We may remove content or suspend accounts that break these Terms, or that harm Bác Hơi or its members. If you think we got it wrong, email us and we’ll look again.',
      ) +
      _ph('8. Alcohol') +
      _pp(
        'Bác Hơi lists places that serve alcohol. It doesn’t encourage heavy or fast drinking, and its table games never ask anyone to drink. Drink responsibly, follow local laws, and never drink and ride.',
      ) +
      _ph('9. No guarantees') +
      _pp(
        'The app is provided “as is”. As far as the law allows, we aren’t liable for any loss or harm from using the app, relying on its content, or visiting a listed spot.',
      ) +
      _ph('10. Other services') +
      _pp(
        'Directions, maps and links may open other services, such as Google Maps, under their own terms.',
      ) +
      _ph('11. Changes and law') +
      _pp(
        'We may update these Terms and will change the date above when we do. Using the app after a change means you accept it. These Terms are governed by the laws of Vietnam.',
      ) +
      _ph('12. Contact') +
      _pp('<a href="mailto:contact@bachoi.app">contact@bachoi.app</a>'),
    '/terms/',
  );
}
// The release date of the Terms refresh (the safety batch).
const TERMS_UPDATED = '22 December 2026';
// One card does the age check and the welcome. Deep links and returning visitors
// who never confirmed get a short version; visitors who already confirmed but
// were never welcomed get the card without the age wording.
function showWelcomeGate() {
  window._welcomeGateRan = true;
  let ageOk, welcomed;
  try {
    ageOk = !!localStorage.getItem('bhAge18');
    welcomed = !!localStorage.getItem('welcomed');
  } catch (e) {
    maybeShowEmailVerified();
    return;
  }
  const params = new URLSearchParams(window.location.search);
  const deepLink = !!(
    params.get('spot') ||
    params.get('list') ||
    params.get('account') ||
    params.get('area') ||
    /(^|[?&])share(_|=|&|$)/.test(location.search)
  );
  const full = !welcomed && !deepLink;
  if (ageOk && !full) {
    maybeShowEmailVerified();
    return;
  }
  const w = document.getElementById('welcomeOverlay');
  if (!w) return;
  w.classList.toggle('wc-short', !full);
  w.classList.toggle('wc-age-ok', ageOk);
  // The first visit leads with joining: "Create a free account", then "Look around
  // first". Shared spot and list links keep the short card: continue, or sign in.
  if (!full) {
    const btn = document.getElementById('welcomeMainBtn');
    const btn2 = document.getElementById('welcomeSecondBtn');
    const line = document.getElementById('welcomeAgeLine');
    if (btn) {
      btn.innerHTML = (ageOk ? 'Continue ' : "I'm 18+, continue ") + ic('glass-full');
      btn.setAttribute('onclick', 'acceptWelcome()');
    }
    if (btn2) {
      btn2.textContent = 'Sign in';
      btn2.setAttribute('onclick', 'acceptWelcome(true)');
    }
    if (line)
      line.innerHTML =
        "By continuing you confirm you're 18 or older and agree to our <a onclick=\"showTerms()\">Terms of Use</a> and <a onclick=\"showPrivacy()\">Privacy Policy</a>. Please enjoy responsibly.";
  }
  w.classList.remove('hidden');
}
function denyAge() {
  const card = document.getElementById('welcomeCard');
  if (!card) return;
  card.innerHTML =
    '<div class="welcome-logo">' + ic('age-full') + '</div><h2>Come back when you’re 18</h2><p class="sub" style="margin:8px 0 0">Sorry, Bác Hơi is only for adults of legal drinking age. Please close this page.</p>';
}
init().catch((e) => {
  console.error('Load error:', e);
  showLoadError();
});
window.addEventListener('DOMContentLoaded', function () {
  showWelcomeGate();
});

/* ============================================================
   BACK-BUTTON NAVIGATION (mobile history intercept)
   ============================================================ */
// _navStack mirrors the real number of history entries WE pushed (one per
// navPush call). It's the source of truth for "how many in-app levels deep
// are we" — NOT DOM inspection, which reflects the view being left, not the
// view being returned to, and caused the old code to fake a "list" level
// that had no real history entry backing it (root cause of the Saved →
// Back → Back → app-exits bug: the fake level ate the one real pop, so the
// next physical Back fell straight through to the pre-app history entry).
var _navSig = '';
var _navStack = [];
// Push ONE real history entry per navigation level, on a normal user tap (reliable —
// no push happens during the back event). Re-render-safe: same view won't stack entries.
function navPush(sig) {
  if (sig === _navSig) return;
  if (_navPendingBack > 0) {
    // Something just closed and its entry hasn't been removed yet: reuse it
    // instead of racing the browser's (async) Back.
    _navPendingBack--;
  } else if (_navTraversing) {
    _navDeferredPush++;
  } else {
    history.pushState({ bhNav: 1 }, '');
  }
  _navStack.push(sig);
  _navSig = sig;
}
// Removes the last n history entries we pushed, for things closed with their
// own button (X, Close, Cancel, the sheet handle) rather than Back, so the next
// Back isn't spent on something already gone. The browser's Back runs once,
// after the current task, so a view opened straight after reuses an entry.
var _navPendingBack = 0;
var _navTraversing = false;
var _navDeferredPush = 0;
function navTrim(n) {
  n = Math.min(n, _navStack.length);
  if (n <= 0) return;
  _navStack.length -= n;
  _navSig = _navStack.length ? _navStack[_navStack.length - 1] : '';
  const first = !_navPendingBack;
  _navPendingBack += n;
  if (first) setTimeout(navFlush, 0);
}
function navFlush() {
  const n = _navPendingBack;
  _navPendingBack = 0;
  if (n <= 0) return;
  _navTraversing = true;
  window._navSkipPop = true;
  history.go(-n);
  setTimeout(navTraverseDone, 1000); // in case no popstate arrives
}
function navTraverseDone() {
  if (!_navTraversing) return;
  _navTraversing = false;
  window._navSkipPop = false;
  for (; _navDeferredPush > 0; _navDeferredPush--) history.pushState({ bhNav: 1 }, '');
}
// The phone sheet closed by its handle, its X, a tap outside or a swipe: every
// view it held goes, and so do their Back entries.
function closeSheet() {
  // Add a spot: step 1 keeps its draft, step 2 saves what's chosen.
  if (document.querySelector('#sidebarBody > .add2')) return addMoreClose();
  if (document.getElementById('addSpotForm')) return closeAdd();
  closeSidebar();
  if (isPhoneLayout()) navTrim(_navStack.length);
}
// In-app back (← links) route through history so the browser stack stays in sync.
function bhBack() {
  if (_navStack.length) {
    history.back();
  } else {
    _navHome();
  }
}
// Reset to the map/home view — the ONE stable base a further Back is allowed to exit from.
function _navHome() {
  clearResume();
  if (document.getElementById('modal')) modalRemove();
  if (isPhoneLayout()) closeSidebar();
  renderList();
  _navSig = '';
  _navStack = [];
  _navPendingBack = 0;
}
window.addEventListener('popstate', function () {
  // closeSpotSheet() already trimmed _navStack for this jump.
  if (window._navSkipPop) {
    window._navSkipPop = false;
    navTraverseDone();
    return;
  }
  var _popped = _navStack.pop();
  if (_popped === 'drawer') {
    closeDrawerUI();
    _navSig = _navStack.length ? _navStack[_navStack.length - 1] : '';
    return;
  }
  var modalEl = document.getElementById('modal');
  if (modalEl) {
    // Only the modal goes away — whatever view was open underneath is untouched.
    modalRemove();
    _navSig = _navStack.length ? _navStack[_navStack.length - 1] : '';
    return;
  }
  // Back from the check-in sheet to the spot underneath.
  if (_popped && _popped.indexOf('checkin:') === 0) {
    ciCloseUI();
    _navSig = _navStack.length ? _navStack[_navStack.length - 1] : '';
    return;
  }
  // Back from Add a spot: step 1 keeps its draft; step 2 saves and closes.
  if (_popped === 'add') addLeaveUI();
  if (_popped && _popped.indexOf('added:') === 0 && _am) {
    addMoreClose(true);
    _navSig = _navStack.length ? _navStack[_navStack.length - 1] : '';
    return;
  }
  // Back from the rating screen to the spot underneath.
  if (_popped && _popped.indexOf('rate:') === 0) {
    closeRateUI();
    _navSig = _navStack.length ? _navStack[_navStack.length - 1] : '';
    return;
  }
  // Back from a spot's full view to the peek it was opened from.
  var _top = _navStack[_navStack.length - 1] || '';
  if (
    isPhoneLayout() &&
    _top.indexOf('peek:') === 0 &&
    _popped === 'detail:' + _top.slice(5) &&
    byId(_top.slice(5))
  ) {
    _navSig = _top;
    peekDetail(_top.slice(5));
    return;
  }
  // Back from a peek closes the sheet rather than drawing a list into it.
  var _psb = document.getElementById('sidebar');
  if (
    isPhoneLayout() &&
    _popped &&
    /^(peek|dist):/.test(_popped) &&
    _psb.classList.contains('peek')
  ) {
    closeSidebar();
    _navSig = _top;
    return;
  }
  // Back from Blocked people or Delete account to Privacy & account.
  if (_top === 'privacy-account' && cur) {
    _navSig = _top;
    showPrivacyAccount();
    return;
  }
  // Back from a game's page to the Games list.
  if (_popped && _popped.indexOf('game:') === 0 && _top === 'games') {
    _navSig = 'games';
    gamesListRender();
    return;
  }
  // Two Bia crawl entries in a row (It's closed was left with a button): one
  // Back covers both.
  if (_popped === 'crawl' && _top === 'crawl') {
    _navSig = _top;
    history.back();
    return;
  }
  // Back from a crawl opened from a spot's page (See the crawl): that spot again.
  if (_popped === 'crawl' && _top.indexOf('detail:') === 0 && byId(_top.slice(7))) {
    _navSig = _top;
    _cwView = '';
    showDetail(_top.slice(7));
    return;
  }
  // Back to Discover, Settings or Help & about from a page opened there (and to
  // Featured lists, Leaderboard or Lost spots from one opened there), not to the map.
  var _restore = {
    discover: showDiscover,
    settings: cur ? showSettings : null,
    help: showHelp,
    'featured-lists': showFeaturedLists,
    leaderboard: function () {
      showLeaderboard(window._lbTab || 'spots');
    },
    lost: showLostSpots,
    crawl: crawlRestore,
    crawls: crawlHome,
    'crawl-closed': function () {
      crawlShowOn();
    },
    fill: fillRestore,
  }[_top];
  if (_restore) {
    _navSig = _top;
    _restore();
    return;
  }
  // Back from Badges & quests or Wrapped to your profile, where their buttons are.
  if ((_popped === 'quests' || _popped === 'wrapped') && cur && _top === 'profile:' + cur.id) {
    _navSig = _top;
    showProfile(cur.id);
    return;
  }
  clearResume(); // the user chose to leave; the draft stays for when they return
  if (!_navStack.length) {
    if (isPhoneLayout()) closeSidebar();
    renderList();
    _navSig = '';
    return;
  }
  renderList();
  _navSig = _navStack[_navStack.length - 1];
});

/* ── Service Worker registration and the "new version" prompt ──
   A new deploy installs a new worker, which waits. The app then offers
   Refresh; tapping it lets the worker take over and reloads the page once.
   Nothing reloads unless the user taps. */
if ('serviceWorker' in navigator) {
  let _swRefreshTapped = false;
  let _swReloading = false;
  let _swWaiting = null;
  const swReloadOnce = () => {
    if (_swReloading) return;
    _swReloading = true;
    window.location.reload();
  };
  // Fires when the new worker takes over. Another tab's Refresh can cause it
  // too, so this page only reloads if Refresh was tapped here.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (_swRefreshTapped) swReloadOnce();
  });
  const swApplyUpdate = (btn) => {
    _swRefreshTapped = true;
    btn.disabled = true;
    btn.textContent = 'Updating…';
    // Still waiting: let it take over, and controllerchange reloads.
    // Already active (another tab took it): just reload.
    if (_swWaiting && _swWaiting.state === 'installed')
      _swWaiting.postMessage({ type: 'SKIP_WAITING' });
    else swReloadOnce();
  };
  const swShowUpdateToast = (worker) => {
    _swWaiting = worker;
    let el = document.getElementById('updateToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'updateToast';
      el.className = 'badge-toast update-toast';
      el.setAttribute('role', 'status');
      el.innerHTML =
        '<span>A new version is ready.</span><button type="button" class="btn-gold btn-sm">Refresh</button>';
      const btn = el.querySelector('button');
      btn.addEventListener('click', () => swApplyUpdate(btn));
      document.body.appendChild(el);
      void el.offsetWidth; // so the slide-in runs
    }
    el.classList.add('show');
  };
  // Only an update counts: with no controller yet, this is the first install.
  const swWatch = (worker) => {
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller)
        swShowUpdateToast(worker);
    });
  };
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('sw.js', { scope: '/' })
      .then((reg) => {
        console.log('SW registered:', reg.scope);
        // An update that finished installing while the app was closed.
        if (reg.waiting && navigator.serviceWorker.controller)
          swShowUpdateToast(reg.waiting);
        swWatch(reg.installing);
        reg.addEventListener('updatefound', () => swWatch(reg.installing));
        // Check for a new deploy whenever the app comes back to the screen,
        // so the prompt shows soon after a deploy, not only on a cold start.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible')
            reg.update().catch(() => {});
        });
      })
      .catch((e) => console.warn('SW registration failed:', e));
  });
}

/* ============================================================
   INSTALL — one set of steps for the phone and browser in use
   ============================================================
   The menu item, the banner (after saving a spot or checking in) and Help all
   show the same steps. Which steps: installed, then inside a social app, then
   Android with the browser's own prompt, Android steps, iPhone/iPad steps, and
   on a computer a QR code. "Show steps for another phone" lists the rest.
   Text: English shows. The Vietnamese sits beside it for the language switch
   later. {dots} {share} {kebab} {burger} become small icons; **x** is bold. */
const INSTALL_TEXT = {
  title: { en: 'Install Bác Hơi', vi: 'Cài Bác Hơi' },
  menu: { en: 'Install app', vi: 'Cài ứng dụng' },
  why: {
    en: 'Opens full screen, loads faster and keeps you signed in.',
    vi: 'Mở toàn màn hình, tải nhanh hơn và giữ bạn luôn đăng nhập.',
  },
  banner: {
    en: 'Add Bác Hơi to your home screen and open it in one tap.',
    vi: 'Thêm Bác Hơi vào màn hình chính để mở chỉ với một chạm.',
  },
  bannerInstall: { en: 'Install', vi: 'Cài đặt' },
  bannerLater: { en: 'Not now', vi: 'Để sau' },
  done: {
    en: 'Bác Hơi is on your home screen. Open it from there next time.',
    vi: 'Bác Hơi đã có trên màn hình chính. Lần sau hãy mở từ đó nhé.',
  },
  cantFind: {
    en: 'Menus differ between phones. Look for **Add to Home Screen** or **Install** in your browser’s menu.',
    vi: 'Menu mỗi điện thoại một khác. Hãy tìm **Thêm vào MH chính** hoặc **Cài đặt** trong menu của trình duyệt.',
  },
  another: { en: 'Show steps for another phone', vi: 'Xem hướng dẫn cho điện thoại khác' },
  pickTitle: { en: 'Which phone and browser?', vi: 'Điện thoại và trình duyệt nào?' },
  installBtn: { en: 'Install', vi: 'Cài đặt' },
  promptNote: {
    en: 'Your browser asks to confirm, then Bác Hơi is on your home screen.',
    vi: 'Trình duyệt sẽ hỏi xác nhận, rồi Bác Hơi sẽ có trên màn hình chính.',
  },
  qr: {
    en: 'Scan with your phone to open Bác Hơi there.',
    vi: 'Quét bằng điện thoại để mở Bác Hơi trên đó.',
  },
  installed: {
    en: 'Bác Hơi is already installed on this device.',
    vi: 'Bác Hơi đã được cài trên thiết bị này.',
  },
  // A. iPhone and iPad
  ios26Name: { en: 'iPhone and iPad, Safari (iOS 26 and later)', vi: 'iPhone và iPad, Safari (iOS 26 trở lên)' },
  ios26: [
    { en: 'Tap {dots} next to the address bar.', vi: 'Bấm {dots} cạnh thanh địa chỉ.' },
    { en: 'Tap **Share**.', vi: 'Bấm **Chia sẻ**.' },
    { en: 'Scroll down and tap **Add to Home Screen**.', vi: 'Kéo xuống và bấm **Thêm vào MH chính**.' },
    {
      en: 'Leave **Open as Web App** on, then tap **Add**.',
      vi: 'Để bật **Mở dưới dạng ứng dụng web**, rồi bấm **Thêm**.',
    },
  ],
  ios18Name: { en: 'iPhone and iPad, Safari (iOS 18 and earlier)', vi: 'iPhone và iPad, Safari (iOS 18 trở về trước)' },
  ios18: [
    {
      en: 'Tap the **Share** button {share} at the bottom of the screen.',
      vi: 'Bấm nút **Chia sẻ** {share} ở cuối màn hình.',
    },
    { en: 'Scroll down and tap **Add to Home Screen**.', vi: 'Kéo xuống và bấm **Thêm vào MH chính**.' },
    { en: 'Tap **Add**.', vi: 'Bấm **Thêm**.' },
  ],
  iosChromeName: { en: 'iPhone and iPad, Chrome', vi: 'iPhone và iPad, Chrome' },
  iosChrome: [
    {
      en: 'Tap the **Share** button {share} in the address bar.',
      vi: 'Bấm nút **Chia sẻ** {share} trên thanh địa chỉ.',
    },
    { en: 'Scroll down and tap **Add to Home Screen**.', vi: 'Kéo xuống và bấm **Thêm vào MH chính**.' },
    {
      en: 'Leave **Open as Web App** on if you see it, then tap **Add**.',
      vi: 'Nếu thấy **Mở dưới dạng ứng dụng web**, hãy để bật, rồi bấm **Thêm**.',
    },
  ],
  iosMissing: {
    en: '**If Add to Home Screen is missing:** scroll to the bottom of the Share list, tap **Edit Actions**, and add it.',
    vi: '**Nếu không thấy Thêm vào MH chính:** kéo xuống cuối danh sách Chia sẻ, bấm **Sửa tác vụ**, rồi thêm mục này.',
  },
  // B. Android
  chromeName: { en: 'Android, Chrome', vi: 'Android, Chrome' },
  chrome: [
    { en: 'Tap {kebab} at the top right.', vi: 'Bấm {kebab} ở góc trên bên phải.' },
    {
      en: 'Tap **Add to home screen** (or **Install app**).',
      vi: 'Bấm **Thêm vào màn hình chính** (hoặc **Cài đặt ứng dụng**).',
    },
    { en: 'Tap **Install**.', vi: 'Bấm **Cài đặt**.' },
  ],
  samsungName: { en: 'Android, Samsung Internet', vi: 'Android, Samsung Internet' },
  samsung: [
    { en: 'Tap {burger} at the bottom right.', vi: 'Bấm {burger} ở góc dưới bên phải.' },
    { en: 'Tap **Add page to**, then **Home screen**.', vi: 'Bấm **Thêm trang vào**, rồi chọn **Màn hình chờ**.' },
    { en: 'Tap **Add**.', vi: 'Bấm **Thêm**.' },
  ],
  braveName: { en: 'Android, Brave', vi: 'Android, Brave' },
  otherName: { en: 'Android, other browsers', vi: 'Android, trình duyệt khác' },
  other: {
    en: 'The menu usually has **Add to home screen**, but the icon may open in that browser rather than as an app. For the full app, open bachoi.app in Chrome.',
    vi: 'Menu thường có **Thêm vào màn hình chính**, nhưng biểu tượng có thể mở bằng trình duyệt đó chứ không phải như một ứng dụng. Để có ứng dụng đầy đủ, hãy mở bachoi.app bằng Chrome.',
  },
  // D. Inside Zalo, Facebook, Messenger, Instagram or TikTok
  inappTitle: { en: 'Open Bác Hơi in your browser', vi: 'Mở Bác Hơi bằng trình duyệt' },
  inappBody: {
    en: 'You’re inside {app}, which can’t install apps. Open this page in Safari or Chrome, then install it from there.',
    vi: 'Bạn đang mở trang trong {app}, nơi không cài được ứng dụng. Hãy mở trang này bằng Safari hoặc Chrome, rồi cài từ đó.',
  },
  openChrome: { en: 'Open in Chrome', vi: 'Mở bằng Chrome' },
  copyLink: { en: 'Copy link', vi: 'Sao chép link' },
  copied: {
    en: 'Link copied. Paste it into Safari or Chrome.',
    vi: 'Đã sao chép link. Dán vào Safari hoặc Chrome nhé.',
  },
  inZalo: {
    en: 'Tap {dots} at the top right, then **Open in browser**.',
    vi: 'Bấm {dots} ở góc trên bên phải, rồi chọn **Mở bằng trình duyệt**.',
  },
  inFacebook: {
    en: 'Tap {dots} at the top right, then **Open in browser** (on iPhone it may say **Open in Safari**).',
    vi: 'Bấm {dots} ở góc trên bên phải, rồi chọn **Mở bằng trình duyệt** (trên iPhone có thể là **Mở bằng Safari**).',
  },
  inMessenger: {
    en: 'Tap {dots} at the top right, then **Open in browser** (on iPhone it may say **Open in Safari**).',
    vi: 'Bấm {dots} ở góc trên bên phải, rồi chọn **Mở bằng trình duyệt** (trên iPhone có thể là **Mở bằng Safari**).',
  },
  inInstagram: {
    en: 'Tap {dots} at the top right, then **Open in external browser**.',
    vi: 'Bấm {dots} ở góc trên bên phải, rồi chọn **Mở bằng trình duyệt ngoài**.',
  },
  inTikTok: {
    en: 'Tap {dots} at the top right, then **Open in browser**.',
    vi: 'Bấm {dots} ở góc trên bên phải, rồi chọn **Mở bằng trình duyệt**.',
  },
  inOther: {
    en: 'Tap **Copy link**, open Safari or Chrome, and paste it in the address bar.',
    vi: 'Bấm **Sao chép link**, mở Safari hoặc Chrome, rồi dán vào thanh địa chỉ.',
  },
  inappStepsFor: { en: 'In {app}:', vi: 'Trong {app}:' },
  zaloTip: {
    en: 'Use Zalo a lot? Zalo can be set to always open links in your normal browser, in its link settings (**Mở bằng trình duyệt web**).',
    vi: 'Hay dùng Zalo? Bạn có thể cài Zalo luôn mở link bằng trình duyệt thường, trong phần cài đặt link (**Mở bằng trình duyệt web**).',
  },
  desktopName: { en: 'Computer', vi: 'Máy tính' },
};
// English for now; the language switch will pick .vi here.
function itx(key, vars) {
  const v = INSTALL_TEXT[key];
  let t = Array.isArray(v) ? '' : (v && v.en) || '';
  if (vars) Object.keys(vars).forEach((k) => (t = t.split('{' + k + '}').join(vars[k])));
  return t;
}
// A stored line as HTML: **bold**, and the button icons inline.
function itxHTML(s) {
  const icon = (name, label) =>
    '<b class="inst-key" aria-label="' + label + '" role="img">' + ic(name) + '</b>';
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .split('{dots}')
    .join(icon('more', 'the ⋯ button'))
    .split('{share}')
    .join(icon('ios-share', 'the Share button'))
    .split('{kebab}')
    .join(icon('more-vert', 'the ⋮ button'))
    .split('{burger}')
    .join(icon('menu', 'the ☰ button'));
}

// Where are we? Checked in the spec's order; the first match wins.
let _installPrompt = null; // the browser's own install prompt (Android, desktop Chrome)
function installedNow() {
  try {
    if (matchMedia('(display-mode: standalone)').matches) return true;
  } catch (e) {}
  return navigator.standalone === true;
}
function installEnv() {
  const ua = navigator.userAgent || '';
  const iPadAsMac = /Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 0; // Macs report 0
  const ios = /iPhone|iPad|iPod/.test(ua) || iPadAsMac;
  const android = /Android/i.test(ua);
  if (installedNow()) return { kind: 'installed' };
  // Each app adds its own tag. Messenger before Facebook: it carries both.
  const inApp = /Zalo/i.test(ua)
    ? 'Zalo'
    : /Messenger|Orca-Android|FB_IAB\/MESSENGER/i.test(ua)
      ? 'Messenger'
      : /FBAN|FBAV|FB_IAB|FBIOS/.test(ua)
        ? 'Facebook'
        : /Instagram/.test(ua)
          ? 'Instagram'
          : /musical_ly|BytedanceWebview|TikTok|trill_\d/i.test(ua)
            ? 'TikTok'
            : '';
  if (inApp) return { kind: 'inapp', app: inApp, android, ios };
  // Brave looks like Chrome to websites, but on Android it only makes a home
  // screen shortcut (with a Brave badge), not the app, so it never shows in
  // the Share menu. Before the prompt: Brave may offer one too.
  if (android && navigator.brave) return { kind: 'brave' };
  if (android && _installPrompt) return { kind: 'prompt' };
  if (android) {
    if (/SamsungBrowser/i.test(ua)) return { kind: 'samsung' };
    if (/Chrome\//.test(ua) && !/OPR\/|Opera|Firefox|EdgA|coc_coc|CocCoc|YaBrowser|UCBrowser/i.test(ua))
      return { kind: 'chrome' };
    return { kind: 'other' };
  }
  if (ios) {
    if (/CriOS/.test(ua)) return { kind: 'iosChrome' };
    // Safari 26 keeps "OS 18_x" in its name; the Version/ number is the real one.
    const v = /Version\/(\d+)/.exec(ua) || /OS (\d+)_/.exec(ua);
    if (/FxiOS|EdgiOS|OPiOS/.test(ua)) return { kind: 'iosChrome' };
    return { kind: v && +v[1] >= 26 ? 'ios26' : 'ios18' };
  }
  return { kind: 'desktop' };
}
// "Install app" in the menu: until it's installed.
window.bhCanInstall = function () {
  return !installedNow();
};

// The steps for one case, as HTML (the sheet and Help both use it).
function installStepsHTML(env) {
  const steps = (key) =>
    '<ol class="inst-steps">' +
    INSTALL_TEXT[key].map((s) => '<li><span>' + itxHTML(s.en) + '</span></li>').join('') +
    '</ol>';
  const named = (key) => '<div class="inst-for">' + esc(itx(key + 'Name')) + '</div>';
  const cant = '<p class="inst-note">' + itxHTML(itx('cantFind')) + '</p>';
  switch (env.kind) {
    case 'installed':
      return '<p class="inst-lead">' + esc(itx('installed')) + '</p>';
    case 'prompt':
      return (
        '<button type="button" class="btn-gold inst-big" onclick="installPromptNow()">' +
        ic('install-full') +
        ' ' +
        esc(itx('installBtn')) +
        '</button><p class="inst-note">' +
        esc(itx('promptNote')) +
        '</p>'
      );
    case 'chrome':
    case 'samsung':
      return named(env.kind) + steps(env.kind) + cant;
    case 'brave':
    case 'other':
      return named(env.kind) + '<p class="inst-lead">' + itxHTML(itx('other')) + '</p>';
    case 'ios26':
    case 'ios18':
    case 'iosChrome':
      return (
        named(env.kind) +
        steps(env.kind) +
        '<p class="inst-note">' +
        itxHTML(itx('iosMissing')) +
        '</p>' +
        cant
      );
    case 'inapp': {
      const how = inappHowKey(env.app);
      return (
        '<div class="inst-card">' +
        '<div class="inst-card-title">' +
        ic('link') +
        ' ' +
        esc(itx('inappTitle')) +
        '</div><p>' +
        esc(itx('inappBody', { app: env.app })) +
        '</p>' +
        (env.android
          ? '<a class="btn-gold inst-big" href="' + esc(chromeIntentUrl()) + '">' + esc(itx('openChrome')) + '</a>'
          : '') +
        '<button type="button" class="btn-line inst-big" onclick="installCopyLink()">' +
        ic('link') +
        ' ' +
        esc(itx('copyLink')) +
        '</button></div>' +
        '<div class="inst-for">' +
        esc(itx('inappStepsFor', { app: env.app })) +
        '</div><p class="inst-lead">' +
        itxHTML(itx(how)) +
        '</p>'
      );
    }
    case 'desktop':
    default:
      return '<div id="instQr" class="inst-qr"></div><p class="inst-lead inst-center">' + esc(itx('qr')) + '</p>';
  }
}
// Which "how to leave this app" line fits (the sheet and the top banner).
function inappHowKey(app) {
  return (
    {
      Zalo: 'inZalo',
      Facebook: 'inFacebook',
      Messenger: 'inMessenger',
      Instagram: 'inInstagram',
      TikTok: 'inTikTok',
    }[app] || 'inOther'
  );
}
// Opens this page straight in Chrome on Android.
function chromeIntentUrl() {
  return (
    'intent://' +
    location.host +
    location.pathname +
    location.search +
    '#Intent;scheme=https;package=com.android.chrome;end'
  );
}
// quiet: no toast (the in-app banner says "Link copied." itself).
function installCopyLink(quiet) {
  const url = location.origin + location.pathname + location.search;
  const done = () => quiet || showToast(esc(itx('copied')));
  if (navigator.clipboard && navigator.clipboard.writeText)
    navigator.clipboard.writeText(url).then(done, () => copyFallback(url, done));
  else copyFallback(url, done);
}
function copyFallback(text, done) {
  const t = document.createElement('textarea');
  t.value = text;
  t.setAttribute('readonly', '');
  t.style.cssText = 'position:fixed;top:-100px;opacity:0';
  document.body.appendChild(t);
  t.select();
  try {
    document.execCommand('copy');
    done();
  } catch (e) {
    showToast(esc(text));
  }
  t.remove();
}
function installQR() {
  const box = document.getElementById('instQr');
  if (box) renderQR(box, 'https://bachoi.app');
}
function installPromptNow() {
  if (!_installPrompt) return showInstall(installEnv());
  const p = _installPrompt;
  p.prompt();
  (p.userChoice || Promise.resolve()).then(() => {
    _installPrompt = null;
    installBannerHide();
    if (document.getElementById('modal')) closeModal();
  });
}

// The steps sheet. env: a case to show (from "another phone"), or detected.
function showInstall(env) {
  env = env || installEnv();
  if (env.kind === 'prompt' && !env.picked) return installPromptNow();
  modal(
    '<div class="inst">' +
      '<div class="inst-head">' +
      ic('install-full') +
      '<div><h2>' +
      esc(itx('title')) +
      '</h2><p class="inst-why">' +
      esc(itx('why')) +
      '</p></div></div>' +
      installStepsHTML(env) +
      '<button type="button" class="inst-other" onclick="installPicker()">' +
      esc(itx('another')) +
      '</button>' +
      '<button type="button" class="btn-line inst-close" onclick="closeModal()">Close</button>' +
      '</div>',
  );
  const m = document.getElementById('modal');
  if (m) m.classList.add('as-sheet');
  installQR();
}
// "Show steps for another phone": every case, to help a friend.
function installPicker() {
  const opts = [
    ['ios26', itx('ios26Name')],
    ['ios18', itx('ios18Name')],
    ['iosChrome', itx('iosChromeName')],
    ['chrome', itx('chromeName')],
    ['samsung', itx('samsungName')],
    ['brave', itx('braveName')],
    ['other', itx('otherName')],
    ['inapp:Zalo', 'Zalo'],
    ['inapp:Facebook', 'Facebook'],
    ['inapp:Messenger', 'Messenger'],
    ['inapp:Instagram', 'Instagram'],
    ['inapp:TikTok', 'TikTok'],
    ['desktop', itx('desktopName')],
  ];
  const box = document.querySelector('#modal .inst');
  if (!box) return;
  box.innerHTML =
    '<h2 class="inst-pick-title">' +
    esc(itx('pickTitle')) +
    '</h2><div class="inst-pick">' +
    opts
      .map(
        (o) =>
          '<button type="button" class="inst-pick-btn" onclick="installPicked(\'' +
          o[0] +
          '\')">' +
          esc(o[1]) +
          ic('next') +
          '</button>',
      )
      .join('') +
    '</div><button type="button" class="btn-line inst-close" onclick="closeModal()">Close</button>';
  box.scrollTop = 0;
}
function installPicked(k) {
  const env = k.indexOf('inapp:') === 0 ? { kind: 'inapp', app: k.slice(6), android: /Android/i.test(navigator.userAgent) } : { kind: k };
  env.picked = true;
  showInstall(env);
}
window.bhInstall = function () {
  showInstall();
};

// The banner, after saving a spot or checking in. At most once a week, and
// never again after "Not now" twice. Not on a computer or once installed.
const INSTALL_BANNER_KEY = 'bhInstallBanner'; // { shown: time, later: count }
function installBannerState() {
  try {
    const st = JSON.parse(localStorage.getItem(INSTALL_BANNER_KEY) || '{}') || {};
    // The old banner's "dismissed" mark counts as one "Not now".
    if (!('later' in st) && localStorage.getItem('pwaPrompted')) st.later = 1;
    return st;
  } catch (e) {
    return {};
  }
}
function installBannerSave(st) {
  try {
    localStorage.setItem(INSTALL_BANNER_KEY, JSON.stringify(st));
  } catch (e) {}
}
function installBannerHide() {
  const el = document.getElementById('pwaPrompt');
  if (el) el.classList.remove('show');
}
window.offerInstall = function () {
  const env = installEnv();
  if (env.kind === 'installed' || env.kind === 'desktop') return;
  const st = installBannerState();
  if ((st.later || 0) >= 2) return;
  if (st.shown && Date.now() - st.shown < 7 * 86400000) return;
  // Let the "saved" or "checked in" message land first.
  setTimeout(() => {
    const el = document.getElementById('pwaPrompt');
    if (!el || installedNow()) return;
    st.shown = Date.now();
    installBannerSave(st);
    el.classList.add('show');
  }, 1500);
};
(function () {
  const ins = document.getElementById('pwaInstallBtn');
  const later = document.getElementById('pwaDismissBtn');
  const txt = document.getElementById('pwaText');
  if (txt) txt.textContent = itx('banner');
  if (ins) {
    ins.textContent = itx('bannerInstall');
    ins.addEventListener('click', () => {
      installBannerHide();
      showInstall();
    });
  }
  if (later) {
    later.textContent = itx('bannerLater');
    later.addEventListener('click', () => {
      const st = installBannerState();
      st.later = (st.later || 0) + 1;
      installBannerSave(st);
      installBannerHide();
    });
  }
})();
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  _installPrompt = e;
  renderDrawerIfOpen();
});
// Done: right after installing, and the first time it opens from the home screen.
window.addEventListener('appinstalled', () => {
  _installPrompt = null;
  installBannerHide();
  if (document.querySelector('#modal .inst')) closeModal();
  showToast(ic('success-full') + ' ' + esc(itx('done')), 5000);
  try {
    localStorage.setItem('bhInstallDone', '1');
  } catch (e) {}
  renderDrawerIfOpen();
});
(function () {
  if (!installedNow()) return;
  let seen = '';
  try {
    seen = localStorage.getItem('bhInstallDone');
    localStorage.setItem('bhInstallDone', '1');
  } catch (e) {}
  if (!seen) setTimeout(() => showToast(ic('success-full') + ' ' + esc(itx('done')), 5000), 2500);
})();

/* ── IN-APP BROWSER BANNER ──
   Opened inside Zalo, Facebook, Messenger, Instagram or TikTok (installEnv's
   "inapp"), a small banner at the top suggests the real browser. Android opens
   Chrome straight away (the same intent link as the install sheet); iPhone, or
   Android if Chrome didn't open, copies the link and shows that app's steps.
   It shows after the splash, and once × is tapped never again on this device.
   Never in a normal browser or the installed app. */
const INAPP_BANNER_KEY = 'bhInappBanner';
function inappBannerShow() {
  const env = installEnv();
  if (env.kind !== 'inapp' || document.getElementById('inappBanner')) return;
  try {
    if (localStorage.getItem(INAPP_BANNER_KEY)) return;
  } catch (e) {}
  const browser = env.ios ? 'Safari' : 'Chrome';
  const el = document.createElement('div');
  el.id = 'inappBanner';
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', 'Open in ' + browser);
  el.innerHTML =
    '<div class="iab-row"><span class="iab-ico">' +
    ic('link') +
    '</span><span class="iab-text">Opened in ' +
    esc(env.app) +
    '? Open in ' +
    browser +
    ' for the full app</span>' +
    '<button type="button" class="iab-x" aria-label="Close" onclick="inappBannerClose()">' +
    ic('close') +
    '</button></div>' +
    (env.android
      ? '<a class="iab-go" href="' + esc(chromeIntentUrl()) + '" onclick="inappBannerWent()">Open in Chrome</a>'
      : '<button type="button" class="iab-go" onclick="inappBannerSteps()">Open in ' + browser + '</button>') +
    '<div class="iab-steps" id="inappSteps" aria-live="polite"></div>';
  document.body.appendChild(el);
  inappBannerFit();
}
// Copies the link and shows how to leave this app for the browser.
function inappBannerSteps() {
  const box = document.getElementById('inappSteps');
  if (!box) return;
  const env = installEnv();
  installCopyLink(true);
  box.innerHTML = '<b>Link copied.</b> ' + itxHTML(itx(inappHowKey(env.app)));
  box.classList.add('show');
  inappBannerFit();
}
// Android: if Chrome didn't open (still here a moment later), offer the steps.
function inappBannerWent() {
  setTimeout(() => {
    if (document.visibilityState === 'visible') inappBannerSteps();
  }, 1500);
}
function inappBannerClose() {
  try {
    localStorage.setItem(INAPP_BANNER_KEY, '1');
  } catch (e) {}
  const el = document.getElementById('inappBanner');
  if (el) el.remove();
  document.documentElement.classList.remove('iab-on');
}
// Just below the header, so the logo, Sign in and the menu stay usable; the
// welcome card moves down to clear it.
function inappBannerFit() {
  const el = document.getElementById('inappBanner');
  if (!el) return;
  const hd = document.querySelector('header');
  const below = hd && hd.offsetHeight ? hd.getBoundingClientRect().bottom : 0;
  if (below > 0) el.style.top = Math.round(below + 8) + 'px';
  const h = document.documentElement;
  h.style.setProperty('--iab-h', Math.round(el.getBoundingClientRect().bottom) + 'px');
  h.classList.add('iab-on');
}
// After the splash (hideSplash calls it); a fallback in case that never comes.
setTimeout(inappBannerShow, 8000);
window.addEventListener('resize', inappBannerFit);
