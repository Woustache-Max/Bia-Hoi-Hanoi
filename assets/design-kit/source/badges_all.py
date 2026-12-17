import os, sys
sys.path.insert(0, '/home/claude/mockgen')
from badge_list import SECTIONS, badges
from dcpage import page2
INK, MUTED, LINE, CARD, FONT, GOLD = badges.INK, badges.MUTED, badges.LINE, badges.CARD, badges.FONT, badges.GOLD
NOTES = {
    'hoi_hopper': 'Grasshopper replaces the old scooter, so no drinking and driving.',
    'all_districts': 'Compass replaces the old crown, which now means King / Queen.',
    'night_owl': 'Now an owl; the moon moved to Bia Crawl.',
    'hall_of_fame': 'Special unlock, not one of the 40.',
}
def card(bid, name, desc, glyph, cat, metal):
    col, catname = badges.CATS[cat]
    note = NOTES.get(bid, '')
    note_html = (f'<div style="font-size:10.5px;font-weight:600;color:{badges.GOLD_D};line-height:1.35">{note}</div>' if note else '')
    return (f'<div style="background:#fff;border:1px solid {LINE};border-radius:16px;padding:14px 10px 12px;display:flex;flex-direction:column;align-items:center;gap:7px;text-align:center">'
            f'{badges.cap(100, glyph, cat, metal)}'
            f'<div style="font-size:14px;font-weight:800;line-height:1.25">{name}</div>'
            f'<div style="font-size:11.5px;color:{MUTED};line-height:1.4;min-height:32px">{desc}</div>'
            f'{note_html}'
            f'<div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:center;margin-top:auto"><span style="font-size:10.5px;font-weight:700;color:#fff;background:{col};border-radius:999px;padding:3px 8px">{catname}</span>'
            f'<span style="font-size:10.5px;font-weight:700;color:{INK};background:{LINE};border-radius:999px;padding:3px 8px">{badges.METALS[metal][3]}</span></div></div>')
cards = ''.join(card(bid, n, d, g, c, m) for c, _, bs in SECTIONS for bid, n, d, g, m in bs)
legend = ''.join(f'<span style="display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600"><span style="width:14px;height:14px;border-radius:99px;background:{badges.CATS[c][0]}"></span>{label}</span>'
                 for c, label, _ in SECTIONS)
rules = [
    '<b>Enamel colour</b> = the badge\'s section in the app (Spots, Reviews, Check-ins, Photos, Areas, Time &amp; vibe, People, Lists &amp; saves, Legend). Verified badges sit with Spots; Community, invites and Part of the Family make up People.',
    '<b>Rim</b> = how hard it is: bronze for a first step, silver for the middle, gold for the big ones. Legend and Hall of Fame are gold on black.',
    '<b>Beer</b> inside fills as you get closer, the same as the demo on the Mockups page. That demo\'s 8 sample caps are replaced by this board (Tây Hồ is now silver, Night Owl an owl, Plastic Stool joins Time &amp; vibe).',
]
W, H = 1400, 1800
body = (f'<div style="width:{W}px;height:{H}px;box-sizing:border-box;padding:36px;background:{CARD};font-family:{FONT};color:{INK};display:flex;flex-direction:column;gap:20px">'
        f'<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:24px"><div><h1 style="margin:0;font-size:30px;font-weight:800;letter-spacing:-.3px">All 40 badges <span style="font-size:16px;color:{MUTED};font-weight:600">+ Hall of Fame</span></h1>'
        f'<p style="margin:6px 0 0;font-size:14px;line-height:1.5;color:{MUTED};max-width:620px">Every badge in the app as a bottle cap, in the app\'s order. Earned state shown. Gold notes mark the pictures that changed from the old emoji.</p></div>'
        f'<div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:flex-end;max-width:560px">{legend}</div></div>'
        f'<div style="display:grid;grid-template-columns:repeat(7, minmax(0, 1fr));gap:12px">{cards}</div>'
        f'<div style="background:#fff;border:1px solid {LINE};border-radius:14px;padding:14px 18px;font-size:13px;line-height:1.6;display:flex;flex-direction:column;gap:4px">'
        + ''.join(f'<div>{r}</div>' for r in rules) + '</div></div>')
open('/home/claude/mock/project/BadgesAll.dc.html', 'w').write(page2('All badges', body, W, H))
print('ok', os.path.getsize('/home/claude/mock/project/BadgesAll.dc.html'))
