// Words for the public pages that don't come from the database: area intros,
// the two guides, and towns for spots outside Hanoi. DRAFTS: the maintainer reviews them
// before they go live. Anything marked [check] needs checking; the build leaves
// the mark out of the page (see stripCheck in build-pages.mjs) only when
// SHOW_CHECKS is false.
//
// No em dashes anywhere in these texts (house style).

// Show [check] marks on the pages? Leave true until the texts are approved.
export const SHOW_CHECKS = true;

// When these texts were last edited (the sitemap's lastmod for the guides).
export const CONTENT_DATE = '2026-12-23';

// Area intros, one or two sentences each, by the area's name in the app.
export const AREA_INTROS = {
  'Hoàn Kiếm':
    'The Old Quarter and the streets around Hoàn Kiếm Lake. Bia hơi here ranges from busy corners full of visitors to small places the regulars have used for years.',
  'Ba Đình':
    'Hanoi’s political centre, with quieter streets, Trúc Bạch Lake and plenty of neighbourhood bia hơi where locals stop after work.',
  'Tây Hồ':
    'Tây Hồ wraps around West Lake. Expect lakeside tables, a mix of locals and expats, and some of the best sunsets you can watch with a glass in your hand.',
  'Đống Đa':
    'A busy, densely packed area full of students and office workers, and the small, cheap bia hơi that come with them.',
  'Hai Bà Trưng':
    'South of the old centre, with long streets of everyday bia hơi where you’ll mostly drink alongside locals.',
  'Cầu Giấy':
    'West of the centre, with universities and new offices, and bia hơi that fill up when classes and work finish.',
  'Thanh Xuân':
    'South-west Hanoi, a lived-in residential area with bia hơi on its estates and side streets.',
  'Long Biên':
    'Across the Red River from the Old Quarter, reached by the Long Biên and Chương Dương bridges.',
  'Hoàng Mai':
    'South Hanoi, largely residential, with local bia hơi away from the tourist trail.',
  'Nam Từ Liêm':
    'West Hanoi, with new towers, the national stadium area and neighbourhood bia hơi between them. [check]',
  'Bắc Từ Liêm':
    'North-west Hanoi, mostly residential, with bia hơi that serve the neighbourhoods around them.',
  'Hà Đông':
    'South-west of the centre and once its own town, with a centre of its own and its own bia hơi.',
  'Outer Hanoi':
    'Hanoi beyond its 12 urban areas: the outer districts and towns of the city, from the suburbs to the countryside.',
  'Outside Hanoi':
    'Bia hơi elsewhere in Vietnam. Bác Hơi was born in Hanoi, but bia hơi is poured all over the country, and these spots were added by people who found them on the road.',
};

// Spots outside Hanoi whose address doesn't name the town: spot id -> town, for
// the page title ("bia hơi in <town>"). Without one, the title says Vietnam.
export const TOWN_OVERRIDES = {
  // 's1781445329197': 'Hải Phòng',
};

// The guides. Each block is ['h2', text], ['p', html], or ['ul', [html, ...]].
// Text can use <b>, <i> and links; it is written into the page as it is.
// {PRICE_RANGE} becomes the range of prices on Bác Hơi at build time, e.g.
// "between 8,000₫ and 30,000₫".
export const GUIDES = [
  {
    slug: 'what-is-bia-hoi',
    title: 'What is bia hơi?',
    seoTitle: 'What is bia hơi? Hanoi’s fresh draught beer | Bác Hơi',
    description:
      'Bia hơi is Vietnam’s light, cheap, fresh draught beer, brewed in small batches and drunk the same day on plastic stools. Here’s what it is and where to find it.',
    blocks: [
      ['p', '<b>Bia hơi</b> is Vietnam’s fresh draught beer. The name means something like “gas beer” or “air beer”: it’s poured from a keg, light and fizzy, and meant to be drunk the day it arrives. [check]'],
      ['h2', 'What it’s like'],
      ['p', 'A light lager, low in alcohol and very easy to drink, served cold in a thick, slightly cloudy glass. Some places pour it over ice. It won’t win prizes for flavour; that’s not the point. [check: typical strength]'],
      ['h2', 'Why it’s so cheap'],
      ['p', 'Bia hơi is brewed in big batches, delivered daily and sold quickly, without bottles or cans. A glass usually costs about the same as a bottle of water. On Bác Hơi, a glass costs {PRICE_RANGE}.'],
      ['h2', 'Where you drink it'],
      ['p', 'On the pavement or in an open-fronted shop, on low plastic stools around low tables. A bia hơi is part bar, part street-food stop: most have a menu of snacks to share, from roasted peanuts to grilled squid.'],
      ['p', 'Hanoi is bia hơi’s home, and the city still has hundreds of them, from busy corners in the Old Quarter to tiny places that only the street knows about. [check: “hundreds”]'],
      ['h2', 'When to go'],
      ['p', 'Late afternoon and evening, when people finish work. Bia hơi is brewed to be drunk fresh, so a busy place can run out late at night. In the app, a spot that has run out shows <b>Hết bia</b> (“out of beer”) until the next morning.'],
      ['h2', 'Find one'],
      ['p', 'Every spot on Bác Hơi was added by someone who drinks there. <a href="/">Open the map</a> to find bia hơi near you, or browse <a href="/spots/">all spots by area</a>. New to it? Read <a href="/guide/how-to-order/">how to order bia hơi</a>.'],
    ],
  },
  {
    slug: 'how-to-order',
    title: 'How to order bia hơi',
    seoTitle: 'How to order bia hơi: a short guide for first-timers | Bác Hơi',
    description:
      'Sit down, hold up fingers, say “một, hai, ba, dô!”. A short guide to ordering bia hơi in Hanoi: the words you need, the snacks to try and how paying works.',
    blocks: [
      ['p', 'Ordering bia hơi is easy, even with no Vietnamese at all. Here’s how it usually goes.'],
      ['h2', '1. Sit down'],
      ['p', 'Pick any free stool. Nobody shows you to a table, and sharing one with strangers is normal when it’s busy.'],
      ['h2', '2. Ask for beer'],
      ['p', 'Catch someone’s eye, hold up the number of glasses you want, and say <b>“bia hơi”</b>. That’s usually enough. If you want to say more:'],
      ['ul', [
        '<b>Cho tôi một cốc bia.</b> One glass of beer, please. [check]',
        '<b>Hai cốc bia.</b> Two glasses of beer. [check]',
        '<b>Thêm một cốc nữa.</b> One more glass. [check]',
      ]],
      ['p', 'Glasses keep coming as long as you keep drinking. When you’ve had enough, a wave of the hand over your glass usually does it. [check]'],
      ['h2', '3. Order something to eat'],
      ['p', 'Most bia hơi have food, and it’s part of the evening. Easy ones to start with:'],
      ['ul', [
        '<b>Lạc rang</b>: roasted peanuts.',
        '<b>Nem chua rán</b>: fried fermented pork.',
        '<b>Mực nướng</b>: grilled dried squid.',
        '<b>Đậu phụ rán</b>: fried tofu, often with fish sauce or shrimp paste.',
      ]],
      ['h2', '4. Toast'],
      ['p', 'Raise your glass with the table and shout <b>“Một, hai, ba, dô!”</b> (“One, two, three, cheers!”). You’ll hear it all night.'],
      ['h2', '5. Pay at the end'],
      ['p', 'You pay when you leave, not per round. Ask for the bill with <b>“tính tiền”</b> and the staff will count your glasses and plates. Cash is the norm; some places take a bank-transfer QR code. In the app, a spot’s <b>Payment</b> line says what it takes, when someone has added it. [check]'],
      ['h2', 'Good to know'],
      ['ul', [
        'Bia hơi is light, but it goes down fast. Pace yourself and order trà đá (iced tea) alongside.',
        'Never drink and drive. Take a taxi, a ride-hailing bike or walk.',
        'You must be of legal drinking age (18+).',
      ]],
      ['p', 'Ready? <a href="/">Open the map</a> to find a spot near you, or read <a href="/guide/what-is-bia-hoi/">what bia hơi is</a>.'],
    ],
  },
];
