import json, math, os, itertools

OUT = '/home/claude/mock/project'
INK = '#241d14'; NAV = '#241b12'; GOLD = '#f5b301'; GOLD_D = '#b9780f'
CARD = '#f6f1e7'; MUTED = '#6b6457'; LINE = '#e2dacb'; CREAM = '#fff6e0'
FONT = "'Be Vietnam Pro', system-ui, sans-serif"
EASE_IO = 'cubic-bezier(0.65, 0, 0.35, 1)'
_u = itertools.count()

METALS = {
    'bronze': ('#f0c08f', '#c4844d', '#7c4a22', 'Bronze'),
    'silver': ('#ffffff', '#c9c9c4', '#7d7d78', 'Silver'),
    'gold': ('#fff0a8', '#f2bd2c', '#9a6a00', 'Gold'),
    'dull': ('#d8d3ca', '#b3ada3', '#827c72', ''),
}
CATS = {
    'spots': ('#11706c', 'Spots'),
    'reviews': ('#b3452f', 'Reviews'),
    'photos': ('#2f5b8c', 'Photos'),
    'areas': ('#3d7a57', 'Areas'),
    'times': ('#2e2f5c', 'Times'),
    'regulars': ('#c9602a', 'Regulars'),
}

def crimp(cx=60, cy=60, ro=56.5, ri=51.5, n=21):
    pts = []
    for i in range(n * 2):
        a = math.pi * 2 * i / (n * 2) - math.pi / 2
        r = ro if i % 2 == 0 else ri
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    # smooth with quadratic curves through midpoints
    d = []
    mids = [((pts[i][0] + pts[(i + 1) % len(pts)][0]) / 2, (pts[i][1] + pts[(i + 1) % len(pts)][1]) / 2) for i in range(len(pts))]
    d.append(f'M{mids[-1][0]:.2f} {mids[-1][1]:.2f}')
    for i in range(len(pts)):
        d.append(f'Q{pts[i][0]:.2f} {pts[i][1]:.2f} {mids[i][0]:.2f} {mids[i][1]:.2f}')
    return ''.join(d) + 'Z'
CRIMP = crimp()

def star(cx, cy, ro, ri):
    p = []
    for i in range(10):
        a = math.pi * 2 * i / 10 - math.pi / 2
        r = ro if i % 2 == 0 else ri
        p.append(f'{cx + r * math.cos(a):.2f} {cy + r * math.sin(a):.2f}')
    return 'M' + 'L'.join(p) + 'Z'

def P(d, w=3.2, fill='none', stroke=CREAM, extra=''):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'

def pagoda():
    out = [P('M60 41v-6', 2.6)]
    for y, w in [(46, 9), (53, 14), (60, 19), (67, 24)]:
        x0, x1 = 60 - w / 2 - 3, 60 + w / 2 + 3
        out.append(P(f'M{x0} {y}q2.5-.4 4-3h{w - 2}q1.5 2.6 4 3', 2.6, fill=GOLD))
    out.append(P('M55 67v-4M65 67v-4', 2.2))
    return ''.join(out)

GLYPHS = {
    'glass': (P('M46.5 49h27l-2.9 27.5a3 3 0 0 1-3 2.7H52.4a3 3 0 0 1-3-2.7z', 3.2, fill=GOLD)
              + P('M46 53c-3.6-2.2-2.2-8 2.6-7.6.4-4.6 6.2-6.4 9.2-3 2.7-3.4 8.6-3 9.7 1.2 4.6-1.2 8.6 2.7 6.9 6.9 1.7 1.2 1.4 3.2 0 3.6z', 2.8, fill=CREAM)
              + '<circle cx="55" cy="63" r="1.7" fill="#fffaf0"/><circle cx="64" cy="69" r="1.3" fill="#fffaf0"/>'
              + P('M55.5 70v5.5M64.5 59v5', 1.6, stroke='#fff3c4', extra='opacity=".85"')),
    'binoculars': (P('M43.5 51.5l3.5-8h8l1.5 8M76.5 51.5l-3.5-8h-8l-1.5 8', 2.8)
                   + '<circle cx="50" cy="64" r="10" fill="' + GOLD + '" stroke="' + CREAM + '" stroke-width="3.2"/>'
                   + '<circle cx="70" cy="64" r="10" fill="' + GOLD + '" stroke="' + CREAM + '" stroke-width="3.2"/>'
                   + P('M57 56.5h6', 3) + P('M45.5 61a5 5 0 0 1 4-4M65.5 61a5 5 0 0 1 4-4', 2, stroke='#fffaf0')),
    'map': (P('M40 47.5l13.3-5 13.4 5 13.3-5v31l-13.3 5-13.4-5-13.3 5z', 3)
            + P('M53.3 42.5v31M66.7 47.5v31', 2.2, extra='opacity=".7"')
            + P('M44.5 70c5-7 10 1 15.5-5s8-5 12.5-10', 2.6, stroke=GOLD, extra='stroke-dasharray="1 5.2"')
            + '<circle cx="73.5" cy="53" r="4.4" fill="' + GOLD + '" stroke="' + CREAM + '" stroke-width="2.4"/>'),
    'critic': (P('M41.5 46.5a6 6 0 0 1 6-6h25a6 6 0 0 1 6 6v16.5a6 6 0 0 1-6 6H57l-8.5 7.5v-7.5h-1a6 6 0 0 1-6-6z', 3)
               + P(star(60, 54.8, 9.6, 4.2), 2.2, fill=GOLD)),
    'camera': (P('M41.5 52a4.5 4.5 0 0 1 4.5-4.5h5.5l3.3-5.2h10.4l3.3 5.2H74a4.5 4.5 0 0 1 4.5 4.5v20a4.5 4.5 0 0 1-4.5 4.5H46a4.5 4.5 0 0 1-4.5-4.5z', 3)
               + '<circle cx="60" cy="62" r="8.6" fill="' + GOLD + '" stroke="' + CREAM + '" stroke-width="3"/>'
               + P('M56 59.5a4.6 4.6 0 0 1 3.6-2.4', 1.8, stroke='#fffaf0') + '<circle cx="72.4" cy="53.6" r="1.8" fill="' + CREAM + '"/>'),
    'pagoda': (pagoda() + P('M39.5 74q5-3.4 10 0t10 0t10 0t10 0', 2.6) + P('M44.5 80.5q3.8-2.6 7.6 0t7.6 0t7.6 0', 2.2, extra='opacity=".8"')),
    'moon': (P('M64.5 40.5a17.5 17.5 0 1 0 8.8 30.4 14.2 14.2 0 1 1-8.8-30.4z', 2.8, fill=GOLD)
             + P(star(75, 47, 4.2, 1.6), 1.4, fill=CREAM) + P(star(46.5, 45, 3, 1.2), 1.2, fill=CREAM)
             + '<circle cx="78" cy="61" r="1.4" fill="' + CREAM + '"/>'),
    'stool': (P('M41.5 50.5a3.2 3.2 0 0 1 3.2-3.2h30.6a3.2 3.2 0 0 1 3.2 3.2v3.2a2.2 2.2 0 0 1-2.2 2.2H43.7a2.2 2.2 0 0 1-2.2-2.2z', 2.8, fill=GOLD)
              + P('M56 51.2h8', 2.4) + P('M46.5 56l-3.4 22.5M73.5 56l3.4 22.5M52.5 56l-.9 9.5M67.5 56l.9 9.5', 3)
              + P('M44.6 66.5c10.3 3 20.5 3 30.8 0', 2.6)),
}

def cap(size, glyph, cat, metal, state='earned', level_hole=None, earn_hole=None, progress=1.0):
    """state: earned | progress | locked. For the interactive cap pass level_hole and earn_hole."""
    u = f'b{next(_u)}'
    hi, mid, lo, _ = METALS[metal if state == 'earned' or earn_hole else 'dull']
    if earn_hole:
        hi, mid, lo, _ = METALS[metal]
    enamel = CATS[cat][0]
    face_r = 40.5
    defs = (f'<defs>'
            f'<linearGradient id="{u}m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{hi}"/><stop offset=".45" stop-color="{mid}"/><stop offset="1" stop-color="{lo}"/></linearGradient>'
            f'<linearGradient id="{u}r" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="{hi}"/><stop offset=".5" stop-color="{mid}"/><stop offset="1" stop-color="{lo}"/></linearGradient>'
            f'<radialGradient id="{u}e" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#ffffff" stop-opacity=".28"/><stop offset=".55" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity=".22"/></radialGradient>'
            f'<clipPath id="{u}c"><circle cx="60" cy="60" r="{face_r}"/></clipPath>'
            f'<filter id="{u}s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>'
            f'</defs>')
    body = [defs,
            f'<ellipse cx="60" cy="112" rx="40" ry="5" fill="#000" opacity=".16" filter="url(#{u}s)"/>',
            f'<path d="{CRIMP}" fill="url(#{u}m)" stroke="{lo}" stroke-width="1.2" stroke-linejoin="round"/>',
            f'<circle cx="60" cy="60" r="46.5" fill="url(#{u}r)"/>',
            f'<circle cx="60" cy="60" r="44" fill="none" stroke="{hi}" stroke-width="1" opacity=".7"/>']
    grey = '#4a443b'
    # face
    if state == 'earned' and not earn_hole:
        body.append(f'<circle cx="60" cy="60" r="{face_r}" fill="{enamel}"/>')
        body.append(GLYPHS[glyph])
        body.append(f'<circle cx="60" cy="60" r="{face_r}" fill="url(#{u}e)"/>')
        body.append(f'<g clip-path="url(#{u}c)"><path d="M14 52 L62 4 L78 4 L30 52 Z" fill="#fff" opacity=".16"/></g>')
    else:
        lvl = 100.5 - 81 * progress
        mv = (f'style="transform: translateY({{{{{level_hole}}}}}px); transition: transform 800ms {EASE_IO}"' if level_hole
              else f'transform="translate(0 {lvl:.1f})"')
        body.append(f'<circle cx="60" cy="60" r="{face_r}" fill="{grey}"/>')
        body.append(f'<g clip-path="url(#{u}c)"><g {mv}><path d="M10 0q5-3.2 10 0t10 0t10 0t10 0t10 0t10 0t10 0t10 0t10 0t10 0V90H10z" fill="{GOLD}" stroke="#d99400" stroke-width="1"/>'
                    f'<circle cx="47" cy="9" r="2" fill="#fff3c4"/><circle cx="70" cy="16" r="1.5" fill="#fff3c4"/><circle cx="58" cy="24" r="1.2" fill="#fff3c4"/></g></g>')
        body.append(f'<g opacity="{0.35 if state == "locked" else 0.95}">{GLYPHS[glyph].replace(GOLD, "none") if state == "locked" else GLYPHS[glyph].replace(GOLD, "rgba(36,29,20,0.55)")}</g>')
        body.append(f'<circle cx="60" cy="60" r="{face_r}" fill="url(#{u}e)"/>')
        if earn_hole:
            body.append(f'<g style="opacity: {{{{{earn_hole}}}}}; transition: opacity 420ms {EASE_IO}">'
                        f'<circle cx="60" cy="60" r="{face_r}" fill="{enamel}"/>{GLYPHS[glyph]}'
                        f'<circle cx="60" cy="60" r="{face_r}" fill="url(#{u}e)"/>'
                        f'<g clip-path="url(#{u}c)"><path d="M14 52 L62 4 L78 4 L30 52 Z" fill="#fff" opacity=".16"/></g></g>')
        if state == 'locked':
            body.append(f'<g transform="translate(84 78)"><circle cx="9" cy="9" r="11" fill="{INK}" stroke="#d8d3ca" stroke-width="2"/>'
                        f'<rect x="4.5" y="8" width="9" height="7" rx="1.6" fill="#d8d3ca"/><path d="M6.4 8V6.4a2.6 2.6 0 0 1 5.2 0V8" fill="none" stroke="#d8d3ca" stroke-width="1.8"/></g>')
    return f'<svg width="{size}" height="{size}" viewBox="0 0 120 120" aria-hidden="true" style="overflow:visible">{"".join(body)}</svg>'

BADGES = [
    ('First Pour', 'Added your first bia hơi spot', 'glass', 'spots', 'bronze'),
    ('Scout', 'Added 10 spots to the map', 'binoculars', 'spots', 'silver'),
    ('Cartographer', 'Added 25 spots to the map', 'map', 'spots', 'gold'),
    ('Bia Hơi Critic', 'Wrote 30 reviews', 'critic', 'reviews', 'silver'),
    ('Photographer', 'Uploaded your first photo', 'camera', 'photos', 'bronze'),
    ('Tây Hồ Regular', 'Reviewed 10 spots in Tây Hồ', 'pagoda', 'areas', 'gold'),
    ('Night Owl', 'Reviewed 3 places between 10pm and 3am', 'moon', 'times', 'silver'),
    ('Plastic Stool Regular', 'Reviewed 12 street-side spots', 'stool', 'regulars', 'bronze'),
]

def badge_card(name, desc, glyph, cat, metal):
    col, catname = CATS[cat]
    return (f'<div style="background:#fff;border:1px solid {LINE};border-radius:18px;padding:18px 14px 16px;display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center">'
            f'{cap(128, glyph, cat, metal)}'
            f'<div style="font-size:16px;font-weight:800;line-height:1.25">{name}</div>'
            f'<div style="font-size:12.5px;color:{MUTED};line-height:1.4;min-height:35px">{desc}</div>'
            f'<div style="display:flex;gap:6px"><span style="font-size:11px;font-weight:700;color:#fff;background:{col};border-radius:999px;padding:3px 9px">{catname}</span>'
            f'<span style="font-size:11px;font-weight:700;color:{INK};background:{LINE};border-radius:999px;padding:3px 9px">{METALS[metal][3]}</span></div></div>')

grid = ''.join(badge_card(*b) for b in BADGES)

def state_col(svg, title, sub):
    return (f'<div style="display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center">{svg}'
            f'<div style="font-size:14px;font-weight:700">{title}</div><div style="font-size:12px;color:{MUTED}">{sub}</div></div>')

arrow = f'<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="#b3ada3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
states = (state_col(cap(104, 'binoculars', 'spots', 'silver', 'locked', progress=0), 'Locked', '0 of 10 spots')
          + arrow + state_col(cap(104, 'binoculars', 'spots', 'silver', 'progress', progress=0.7), 'Filling up', '7 of 10 spots')
          + arrow + state_col(cap(104, 'binoculars', 'spots', 'silver', 'earned'), 'Earned', 'Scout'))

live = cap(176, 'binoculars', 'spots', 'silver', 'progress', level_hole='lvl', earn_hole='earnO')
demo = (f'<div style="background:{NAV};border-radius:22px;padding:24px;display:flex;flex-direction:column;align-items:center;gap:14px;color:#fff">'
        f'<div style="font-size:12px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:rgba(255,255,255,.6)">Try it</div>'
        f'{live}'
        f'<div style="font-size:20px;font-weight:800;color:{GOLD}">{{{{title}}}}</div>'
        f'<div style="font-size:14px;color:rgba(255,255,255,.75)">{{{{countText}}}}</div>'
        f'<div style="display:flex;gap:10px;margin-top:4px">'
        f'<button onClick="{{{{addOne}}}}" style="height:46px;padding:0 18px;border-radius:14px;border:none;background:{GOLD};color:{INK};font-family:inherit;font-size:15px;font-weight:700;cursor:pointer">Add a spot</button>'
        f'<button onClick="{{{{reset}}}}" style="height:46px;padding:0 16px;border-radius:14px;border:1px solid rgba(255,255,255,.25);background:transparent;color:#fff;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer">Reset</button></div></div>')

legend = ''.join(f'<span style="display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;color:{INK}"><span style="width:14px;height:14px;border-radius:99px;background:{c}"></span>{n}</span>'
                 for c, n in CATS.values())

W, H = 1240, 1140
body = (f'<div style="width:{W}px;height:{H}px;box-sizing:border-box;padding:36px;background:{CARD};font-family:{FONT};color:{INK};display:flex;flex-direction:column;gap:22px">'
        f'<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:24px"><div><h1 style="margin:0;font-size:32px;font-weight:800;letter-spacing:-0.3px">Badges as bottle caps</h1>'
        f'<p style="margin:6px 0 0;font-size:15px;line-height:1.5;color:{MUTED};max-width:640px">Every badge is a crown cap. The enamel colour says what it is for, the metal rim says how hard it was, and the beer inside fills up as you get closer.</p></div>'
        f'<div style="display:flex;flex-wrap:wrap;gap:14px;justify-content:flex-end;max-width:420px">{legend}</div></div>'
        f'<div style="display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:16px">{grid}</div>'
        f'<div style="display:flex;gap:22px;align-items:stretch">'
        f'<div style="flex-grow:1;background:#fff;border:1px solid {LINE};border-radius:22px;padding:22px 26px;display:flex;flex-direction:column;gap:14px">'
        f'<div style="font-size:12px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:{MUTED}">How a badge is earned</div>'
        f'<div style="display:flex;align-items:center;justify-content:space-around;gap:10px;flex-grow:1">{states}</div></div>'
        f'<div style="width:330px;flex-shrink:0">{demo}</div></div>'
        '</div>')

js = r'''class Component extends DCLogic {
  constructor(props) {
    super(props);
    this.state = { n: 7 };
  }
  renderVals() {
    const n = this.state.n;
    const done = n >= 10;
    return {
      lvl: (100.5 - 81 * Math.min(n, 10) / 10).toFixed(1),
      earnO: done ? 1 : 0,
      title: done ? 'Scout earned!' : 'Scout',
      countText: done ? 'You added 10 spots to the map' : n + ' of 10 spots added',
      addOne: () => this.setState({ n: Math.min(10, n + 1) }),
      reset: () => this.setState({ n: 7 }),
    };
  }
}'''

html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Badges as bottle caps</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&amp;display=swap" rel="stylesheet">
<style>
body{{margin:0}}
a{{color:{GOLD_D}}}a:hover{{color:#8a5a0b}}
button:focus-visible{{outline:3px solid {GOLD};outline-offset:2px}}
</style>
</helmet>
{body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{W},"height":{H}}}}}'>
{js}
</script>
</body>
</html>
'''
open(os.path.join(OUT, 'Badges.dc.html'), 'w').write(html)
print(len(html))
