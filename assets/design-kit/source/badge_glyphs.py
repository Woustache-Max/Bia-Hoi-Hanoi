import math, re
from badges import P, star, GLYPHS as OLD, GOLD, CREAM
PH = '/home/claude/phos/node_modules/@phosphor-icons/core/assets'

def ph(name, s=.2, cy=60, fill_d=None):
    reg = open(f'{PH}/regular/{name}.svg').read()
    duo = open(f'{PH}/duotone/{name}-duotone.svg').read()
    outline = re.findall(r'<path d="([^"]+)"', reg)
    fills = fill_d or re.findall(r'<path d="([^"]+)" opacity="0.2"', duo)
    T = f'transform="translate(60 {cy}) scale({s}) translate(-128 -128)"'
    return (''.join(f'<path d="{d}" fill="{GOLD}" {T}/>' for d in fills)
            + ''.join(f'<path d="{d}" fill="{CREAM}" {T}/>' for d in outline))

def thumb_sil():
    reg = open(f'{PH}/regular/thumbs-up.svg').read()
    return [re.findall(r'<path d="([^"]+)"', reg)[0].split('M32,112')[0]]

def mini_glass(cx, cy, rot=0, s=1.0):
    return (f'<g transform="translate({cx} {cy}) rotate({rot}) scale({s})">'
            + P('M-7 -5h14l-1.6 14.5a1.6 1.6 0 0 1-1.6 1.4h-7.6a1.6 1.6 0 0 1-1.6-1.4z', 2.6, fill=GOLD)
            + P('M-8.2 -4.4c-.4-3.2 2.8-5 5.2-3.4 1.4-2.2 5-2.2 6.2.2 2.6-1 5.2.8 5 3.2z', 2.2, fill=CREAM) + '</g>')

def pin(x, y, s=1.0):
    return (f'<g transform="translate({x} {y}) scale({s})">'
            + P('M0 8c-.5 0-6.6-5.4-6.6-10.4a6.6 6.6 0 0 1 13.2 0C6.6 2.6.5 8 0 8z', 2.4, fill=GOLD)
            + '<circle cx="0" cy="-2.4" r="2.2" fill="' + CREAM + '"/></g>')

def wreath(r=22, cy=62, t0=95, t1=255, leaves=7):
    out = []
    for side in (1, -1):
        pts = []
        for i in range(leaves * 2 + 1):
            t = math.radians(t0 + (t1 - t0) * i / (leaves * 2))
            pts.append((60 + side * r * math.cos(t), cy - r * math.sin(t)))
        out.append(P('M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts), 2.2))
        for i in range(1, leaves * 2, 2):
            (x0, y0), (x1, y1) = pts[i - 1], pts[i + 1]
            x, y = pts[i]
            ang = math.degrees(math.atan2(y1 - y0, x1 - x0))
            nx, ny = (x - 60) / r, (y - cy) / r
            for k, off in ((0, 3.2), (1, -3.2)):
                lx, ly = x + nx * off, y + ny * off
                tilt = ang + (35 if k == 0 else -35) * side * (-1)
                out.append(f'<ellipse cx="{lx:.1f}" cy="{ly:.1f}" rx="4.6" ry="2.2" transform="rotate({tilt:.0f} {lx:.1f} {ly:.1f})" fill="{GOLD}" stroke="{CREAM}" stroke-width="1.2"/>')
    return ''.join(out)

def heart(cx, cy, s=1.0, fill=GOLD, w=2.4):
    return (f'<g transform="translate({cx} {cy}) scale({s})">'
            + P('M0 8c-1 0-9-5-9-11a4.6 4.6 0 0 1 9-1.6 4.6 4.6 0 0 1 9 1.6c0 6-8 11-9 11z', w, fill=fill) + '</g>')

G = {}
G['glass'] = OLD['glass']; G['binoculars'] = OLD['binoculars']; G['map'] = OLD['map']
G['critic'] = OLD['critic']; G['camera'] = OLD['camera']; G['pagoda'] = OLD['pagoda']; G['stool'] = OLD['stool']
# Spots
G['checklist'] = (P('M46 45h28a3 3 0 0 1 3 3v29a3 3 0 0 1-3 3H46a3 3 0 0 1-3-3V48a3 3 0 0 1 3-3z', 3)
                  + P('M53 41.5h14v6.5H53z', 2.4, fill=GOLD)
                  + ''.join(P(f'M48.5 {y}l2.2 2.2 4.2-4.6', 2.6, stroke=GOLD) + P(f'M59 {y}h12', 2.6) for y in (56, 64, 72)))
G['sprout'] = (P('M60 79V58', 3) + P('M60 66c-11 .5-17-5.5-17-15 10-.6 17 5 17 15z', 2.8, fill=GOLD)
               + P('M60 59c.5-9.5 7-15 17-15 0 9.5-6.5 15-17 15z', 2.8, fill=GOLD) + P('M47 79h26', 3)
               + P('M43 39l2.5 2.5M77 36l-2 2.8M60 36v-3', 2.2, extra='opacity=".8"'))
# Reviews
G['pencil'] = (P('M70.5 40.5l8 8L56 71l-11.5 3.5L48 63z', 3, fill=GOLD) + P('M65.5 45.5l8 8', 2.4)
               + P('M44.5 74.5l3.5-11.5 8 8z', 2, fill=CREAM) + P('M41 81c4-3 7 3 11 0s7-3 11 0', 2.6))
G['cards'] = (f'<g transform="rotate(-14 60 62)">' + P('M47 43h22a3 3 0 0 1 3 3v28a3 3 0 0 1-3 3H47a3 3 0 0 1-3-3V46a3 3 0 0 1 3-3z', 2.6, extra='opacity=".7"') + '</g>'
              + P('M51 42h22a3 3 0 0 1 3 3v31a3 3 0 0 1-3 3H51a3 3 0 0 1-3-3V45a3 3 0 0 1 3-3z', 3, fill=GOLD)
              + P('M54 52h16M54 59h16M54 66h10', 2.6) + P('M70 69l3 3', 2.2))
G['century'] = (wreath() + f'<text x="60" y="68" text-anchor="middle" font-family="Be Vietnam Pro, sans-serif" font-weight="800" font-size="14" fill="{CREAM}">100</text>')
G['flag'] = (P('M50 79V40', 3) + P('M50 42h23l-5.5 7.5 5.5 7.5H50z', 2.8, fill=GOLD)
             + P('M38.5 80q21.5-11 43 0', 3) + '<circle cx="66" cy="74" r="1.6" fill="' + CREAM + '"/>')
G['nib'] = (P('M48 40h24l-2.5 17L60 81 50.5 57z', 3, fill=GOLD) + P('M60 59v19', 2.2)
            + f'<circle cx="60" cy="56" r="2.8" fill="{CREAM}"/>' + P('M47 47h26', 2.4))
_pent = lambda r: 'M' + 'L'.join(f'{60 + r * math.cos(math.radians(-90 + 72 * i)):.1f} {62 + r * math.sin(math.radians(-90 + 72 * i)):.1f}' for i in range(5)) + 'z'
G['radar'] = (P(_pent(21), 2.8, fill=GOLD) + P(_pent(11), 1.6, extra='opacity=".8"')
              + ''.join(P(f'M60 62L{60 + 21 * math.cos(math.radians(-90 + 72 * i)):.1f} {62 + 21 * math.sin(math.radians(-90 + 72 * i)):.1f}', 1.6) for i in range(5))
              + ''.join(f'<circle cx="{60 + 21 * math.cos(math.radians(-90 + 72 * i)):.1f}" cy="{62 + 21 * math.sin(math.radians(-90 + 72 * i)):.1f}" r="3" fill="{CREAM}"/>' for i in range(5)))
G['sommelier'] = (mini_glass(60, 66, 0, 1.55)
                  + P(star(45, 45, 4.4, 1.8), 1.4, fill=CREAM) + P(star(60, 40, 5.2, 2.1), 1.4, fill=CREAM) + P(star(75, 45, 4.4, 1.8), 1.4, fill=CREAM))
G['noodles'] = (P('M58.5 54.5L74 38M64 56.5L80.5 43', 3)
                + P('M40 60h40c0 11-9 19-20 19s-20-8-20-19z', 3, fill=GOLD)
                + P('M45 60c2.5-4 5 4 7.5 0s5 4 7.5 0 5 4 7.5 0 5 4 7.5 0', 2.2) + P('M52 79.5h16', 3)
                + P('M47 50c-2-3 2-4 0-7M53 49c-2-3 2-4 0-7', 2, extra='opacity=".8"'))
# Check-ins
G['loop'] = (P('M43.5 55a18 18 0 0 1 31.5-8', 3) + P('M75 40.5v7h-7', 3)
             + P('M76.5 67a18 18 0 0 1-31.5 8', 3) + P('M45 81.5v-7h7', 3) + mini_glass(60, 61, 0, 1.0))
G['grasshopper'] = (
    P('M41.5 66c3-6.5 17-10 30-7l4.5 3.5-3.5 4c-12 4-26 4.5-31-.5z', 2.8, fill=GOLD)
    + P('M71 58c2.5-5 10-5.5 12 .5 1.2 4.5-2.4 7.5-6.6 7.5l-4.6-2.4z', 2.8, fill=GOLD)
    + f'<circle cx="77.6" cy="59.4" r="2" fill="{CREAM}"/>'
    + P('M78 54.5c1.5-6 5-10.5 9.5-13M75 54c-.2-6.5 1.8-12 5-15.5', 2)
    + P('M58.5 61.5L49 46.5 42 75.5', 3.2) + P('M42 75.5l-4.5 1.5', 2.4)
    + P('M68 67.5l-2.6 9M73 66.5l3.4 8.5M63 68l-5 8', 2.4)
    + P('M46.5 63.5c8-3.5 16-4.5 23-3.2', 1.8, extra='opacity=".7"'))
G['crawl'] = (P('M43 74c6-3 9-11 15-13s9 6 15 3', 2.4, stroke=GOLD, extra='stroke-dasharray="1 5"')
              + pin(43, 71, .95) + pin(58, 59, .95) + pin(73, 63, .95)
              + P('M72 37a9.5 9.5 0 1 0 6.5 13.5 7.6 7.6 0 1 1-6.5-13.5z', 2.4, fill=CREAM)
              + P(star(54, 42, 3, 1.2), 1.2, fill=CREAM))
# Photos
G['frames'] = (f'<g transform="rotate(-10 60 60)">' + P('M42 42h28v22H42z', 2.6, extra='opacity=".7"') + '</g>'
               + P('M50 51h30v25H50z', 3, fill=GOLD) + P('M53 72l7.5-8 5 5 4.5-4.5 7.5 7.5', 2.4)
               + f'<circle cx="57.5" cy="57.5" r="2.6" fill="{CREAM}"/>')
G['polaroid'] = (P('M45 40h30a2.5 2.5 0 0 1 2.5 2.5v35a2.5 2.5 0 0 1-2.5 2.5H45a2.5 2.5 0 0 1-2.5-2.5v-35A2.5 2.5 0 0 1 45 40z', 3)
                 + P('M48 44h24v23H48z', 2.2, fill=GOLD) + heart(60, 56, .95, fill=CREAM, w=2)
                 + P(star(76, 38, 5, 2), 1.4, fill=CREAM))
# People
G['thumbs'] = ph('thumbs-up', .19, 61, fill_d=thumb_sil())
G['thumbs_wreath'] = wreath(r=24, cy=63) + ph('thumbs-up', .13, 59, fill_d=thumb_sil())
G['candle'] = (f'<circle cx="60" cy="46" r="11" fill="{GOLD}" opacity=".25"/>'
               + P('M52 56h16v21a2 2 0 0 1-2 2H54a2 2 0 0 1-2-2z', 3) + P('M52 61c2.5 1.5 4.5 1 6-1', 2.2, extra='opacity=".7"')
               + P('M60 56v-3.5', 2.4) + P('M60 35c5 5 7 9 7 12.5a7 7 0 0 1-14 0c0-3.5 2-7.5 7-12.5z', 2.6, fill=GOLD)
               + P('M45 80h30', 3))
G['handshake'] = ph('handshake', .2, 61)
G['crew'] = (mini_glass(46, 64, -16, 1.15) + mini_glass(74, 64, 16, 1.15) + mini_glass(60, 58, 0, 1.25)
             + P('M60 40v-4M51 42l-2.5-3M69 42l2.5-3', 2.4))
G['megaphone'] = ph('megaphone', .2, 61)
G['home'] = (P('M41 59l19-17 19 17', 3) + P('M45.5 55v24h29V55', 3) + heart(60, 66, 1.05))
# Lists
G['list'] = (P('M46 41h28a3 3 0 0 1 3 3v33a3 3 0 0 1-3 3H46a3 3 0 0 1-3-3V44a3 3 0 0 1 3-3z', 3)
             + ''.join(pin(51, y, .62) + P(f'M57 {y - 1.5}h13', 2.6) for y in (52, 61, 70))
             + P('M66 41v10l3.5-2.6L73 51V41', 2.2, fill=GOLD))
_bm = 'M0 0h14a2 2 0 0 1 2 2v26l-9-6.5L-2 28V2a2 2 0 0 1 2-2z'
_bm2 = 'M0 0h11a1.6 1.6 0 0 1 1.6 1.6V32l-7.1-6-7.1 6V1.6A1.6 1.6 0 0 1 0 0z'
G['bookmarks'] = ''.join(f'<g transform="translate({x} {y})">{P(_bm2, 2.6, fill=f)}</g>' for x, y, f in ((42.5, 44, 'none'), (54, 40, 'none'), (65.5, 44, GOLD)))
# Verified
G['seal'] = ph('seal-check', .2, 61)
G['nonla'] = (P('M60 40l21.5 28c-14 6.5-29 6.5-43 0z', 3, fill=GOLD) + P('M60 40l-6.5 30.5M60 40l6.5 30.5', 1.8, extra='opacity=".75"')
              + P('M46 71c4 6.5 8.6 9.5 14 9.5s10-3 14-9.5', 2.4) + P(star(77, 42, 5.4, 2.2), 1.4, fill=CREAM))
# Areas
G['skyline'] = (P('M39 78h42', 3) + P('M41 78V61h8v17M49 78V51h8v27M65 78V58h8v20M73 78V65h6v13', 2.8)
                + P('M57 78V41l4-3 4 3v37z', 2.8, fill=GOLD)
                + ''.join(f'<rect x="{x}" y="{y}" width="2.4" height="2.4" fill="{CREAM}"/>' for x, y in ((44, 65), (44, 71), (52, 56), (52, 63), (52, 70), (68, 62), (68, 69))))
G['compass'] = (f'<circle cx="60" cy="60" r="21" fill="none" stroke="{CREAM}" stroke-width="2.6"/>'
                + P('M60 38.5l5 16.5 16.5 5-16.5 5-5 16.5-5-16.5-16.5-5 16.5-5z', 2.4, fill=GOLD)
                + f'<circle cx="60" cy="60" r="2.6" fill="{CREAM}"/>'
                + P('M60 33v3M60 84v3M33 60h3M84 60h3', 2.4))
G['tubehouses'] = (P('M39 79h42', 3)
                   + P('M41 79V52l5.5-5 5.5 5v27', 2.8) + P('M68 79V54l5.5-5 5.5 5v25', 2.8)
                   + P('M52 79V45l8-6.5 8 6.5v34', 2.8, fill=GOLD)
                   + P('M56 79v-8h8v8M55 58h10M55 52h10', 2.2) + P('M44 64h5M44 70h5M71 64h5M71 70h5', 2.2))
# Times
G['alarm'] = (f'<circle cx="60" cy="62" r="16.5" fill="{GOLD}" stroke="{CREAM}" stroke-width="3"/>'
              + P('M60 53v9.5l6 4', 3) + P('M43 47.5a7.5 7.5 0 0 1 10-5M77 47.5a7.5 7.5 0 0 0-10-5', 3)
              + P('M49.5 77.5l-3.5 4M70.5 77.5l3.5 4', 3))
G['sunset'] = (P('M43 64a17 17 0 0 1 34 0z', 3, fill=GOLD) + P('M38 64h44', 3)
               + P('M60 39v-5M44.5 45.5l-3.5-3.5M75.5 45.5l3.5-3.5M38 55h-4M82 55h4', 2.6)
               + P('M46 71h28M52 77h16', 2.6, extra='opacity=".8"'))
G['owl'] = (P('M45 46l4.5 5h21l4.5-5c1.5 4 2 8 2 12 0 13-7.5 20-17 20s-17-7-17-20c0-4 .5-8 2-12z', 3)
            + f'<circle cx="53" cy="58" r="6.4" fill="{GOLD}" stroke="{CREAM}" stroke-width="2.4"/><circle cx="67" cy="58" r="6.4" fill="{GOLD}" stroke="{CREAM}" stroke-width="2.4"/>'
            + f'<circle cx="53.6" cy="58.4" r="2.2" fill="{CREAM}"/><circle cx="66.4" cy="58.4" r="2.2" fill="{CREAM}"/>'
            + P('M57.5 64.5l2.5 3.5 2.5-3.5z', 1.8, fill=GOLD) + P('M53 72c4 1.5 10 1.5 14 0', 1.8, extra='opacity=".7"')
            + P('M41 79h38', 3) + P(star(80, 40, 3.4, 1.4), 1.2, fill=CREAM))
# Legend + Hall of Fame
G['trophy'] = (P('M48 41h24v10a12 12 0 0 1-24 0z', 3, fill=GOLD) + P('M48 45h-4.5a5 5 0 0 0 4.5 8M72 45h4.5a5 5 0 0 1-4.5 8', 2.6)
               + P('M60 63v7', 3) + P('M51 71h18v6.5H51z', 2.8, fill=GOLD) + P(star(60, 50, 5, 2), 1.4, fill=CREAM))
G['fame'] = wreath(r=25, cy=62) + P(star(60, 60, 13, 5.4), 2.6, fill=GOLD)
