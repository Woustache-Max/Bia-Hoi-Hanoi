// Words for the public pages that don't come from the database: area intros,
// the two guides, towns for spots outside Hanoi, and a few switches.
// Keep them short and about the beer: no claims about areas or how people behave.
//
// A draft text can mark a line with [check]; while SHOW_CHECKS is true the
// pages show it as a yellow "check" label, and when false it's left out.
//
// No em dashes anywhere in these texts (house style).

// Show [check] marks on the pages? Only while texts are drafts.
export const SHOW_CHECKS = false;

// The "Spotted the sticker?" box on spot pages (scan the table sticker to rate).
// Off until there are stickers on tables; set to true to bring it back.
export const SHOW_STICKER_BOX = false;

// When these texts were last edited (the sitemap's lastmod for the guides).
export const CONTENT_DATE = '2026-12-23';

// Area intros, one sentence each, by the area's name in the app.
const hanoiArea = (a) => `Bia hơi spots in ${a}, Hanoi, added and rated by the people who drink there.`;
export const AREA_INTROS = {
  'Hoàn Kiếm': hanoiArea('Hoàn Kiếm'),
  'Ba Đình': hanoiArea('Ba Đình'),
  'Tây Hồ': hanoiArea('Tây Hồ'),
  'Đống Đa': hanoiArea('Đống Đa'),
  'Hai Bà Trưng': hanoiArea('Hai Bà Trưng'),
  'Cầu Giấy': hanoiArea('Cầu Giấy'),
  'Thanh Xuân': hanoiArea('Thanh Xuân'),
  'Long Biên': hanoiArea('Long Biên'),
  'Hoàng Mai': hanoiArea('Hoàng Mai'),
  'Nam Từ Liêm': hanoiArea('Nam Từ Liêm'),
  'Bắc Từ Liêm': hanoiArea('Bắc Từ Liêm'),
  'Hà Đông': hanoiArea('Hà Đông'),
  'Outer Hanoi': "Bia hơi spots in Hanoi's outer districts, added and rated by the people who drink there.",
  'Outside Hanoi': 'Bia hơi spots outside Hanoi, added by people who found them on the road.',
};

// Spots outside Hanoi whose address doesn't name the town: spot id -> town, for
// the page title ("bia hơi in <town>"). Without one, the title says Vietnam.
export const TOWN_OVERRIDES = {
  s1782114821052: 'Cát Bà', // Beach Side Hơi
  s1782128664209: 'Cát Bà', // Bia Hơi Hải Phòng
  s1782144319485: 'Cát Bà', // Local Hơi
};

// The guides. Each block is ['h2', text], ['p', html], ['ul', [html, ...]] or
// ['ol', [html, ...]]. Text can use <b>, <i> and links; it is written into the
// page as it is. {PRICE_RANGE} becomes the range of prices on Bác Hơi at build
// time, e.g. "between 8,000₫ and 30,000₫".
export const GUIDES = [
  {
    slug: 'what-is-bia-hoi',
    title: 'What is bia hơi?',
    seoTitle: "What is bia hơi? Vietnam's fresh draught beer | Bác Hơi",
    description:
      "Bia hơi is Vietnam's fresh draught beer: a light, low-alcohol lager, brewed in small batches and best drunk the day it's made. Find a spot near you on Bác Hơi.",
    blocks: [
      ['p', "<b>Bia hơi</b> is Vietnam's fresh draught beer. It's a light, low-alcohol lager, brewed in small batches, poured straight from the keg and best drunk the day it's made. That's why it's so cheap."],
      ['p', "You'll usually find it at simple street-side places with low plastic stools. Because it's brewed fresh, a busy spot can run out. On Bác Hơi, that spot shows <b>Hết bia</b> (“out of beer”)."],
      ['p', 'Every spot on Bác Hơi was added by someone who drinks there. <a href="/">Open the map</a> to find one near you, or browse <a href="/spots/">all spots by area</a>.'],
    ],
  },
  {
    slug: 'how-to-order',
    title: 'How to order bia hơi',
    seoTitle: 'How to order bia hơi: a short guide for first-timers | Bác Hơi',
    description:
      'How to order bia hơi: sit down, say “bia hơi” and hold up how many glasses you want, toast with “Một, hai, ba, dô!” and ask for “tính tiền” at the end.',
    blocks: [
      ['ol', [
        '<b>Sit down</b> at any free stool.',
        '<b>Ask for beer:</b> say <b>“bia hơi”</b> and hold up how many glasses you want.',
        '<b>Toast:</b> <b>“Một, hai, ba, dô!”</b> (“One, two, three, cheers!”).',
        '<b>Pay at the end:</b> ask for <b>“tính tiền”</b> (the bill).',
      ]],
      ['p', 'Bia hơi is light, but it goes down fast, so pace yourself. Never drink and drive. 18+ only.'],
    ],
  },
];
