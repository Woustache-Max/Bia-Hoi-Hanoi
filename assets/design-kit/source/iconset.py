import os, re, json, math, itertools
from svgpathtools import parse_path

PH = '/home/claude/phos/node_modules/@phosphor-icons/core/assets'
OUT = '/home/claude/mock/project'
INK = '#241d14'; NAV = '#241b12'; GOLD = '#f5b301'; GOLD_D = '#b9780f'; SURF = '#d99400'
CARD = '#f6f1e7'; MUTED = '#6b6457'; LINE = '#e2dacb'; CREAM = '#fff3c4'; DARK = '#2a251f'; DARK_INK = '#ece5d8'
FONT = "'Be Vietnam Pro', system-ui, sans-serif"
_u = itertools.count()

def ph_parts(name):
    reg = open(f'{PH}/regular/{name}.svg').read()
    duo = open(f'{PH}/duotone/{name}-duotone.svg').read()
    outline = re.findall(r'<path d="([^"]+)"', reg)
    fills = re.findall(r'<path d="([^"]+)" opacity="0.2"', duo)
    return outline, fills

def bbox(ds):
    xs0, xs1, ys0, ys1 = [], [], [], []
    for d in ds:
        p = parse_path(d)
        x0, x1, y0, y1 = p.bbox()
        xs0.append(x0); xs1.append(x1); ys0.append(y0); ys1.append(y1)
    return min(xs0), max(xs1), min(ys0), max(ys1)

def wave(scale, amp, wl):
    # wavy liquid surface at y=0, spans wide, goes down to +big
    seg = wl / 2
    d = f'M{-3*scale} 0'
    x = -3 * scale
    d += f'q{seg/2:.2f} {-amp:.2f} {seg:.2f} 0'
    n = int((30 * scale) / seg) + 2
    for _ in range(n):
        d += f't{seg:.2f} 0'
    return d + f'V{30*scale}H{-3*scale}Z'

WAVE256 = wave(10.6667, 10, 48)
WAVE24 = wave(1, 1.0, 6)

def pour_block(clips, level, cx, scale, full=False, bub=True, base=None):
    uid = f'c{next(_u)}'
    if scale == 256:
        w = WAVE256; r1, r2, sw = 7, 5, 3
    else:
        w = WAVE24; r1, r2, sw = .7, .5, .35
    bubbles = ''
    if bub:
        k = 1 if scale == 24 else 10.667
        bubbles = (f'<circle cx="{cx - 2.2*k:.1f}" cy="{2.6*k:.1f}" r="{r1}" fill="{CREAM}"/>'
                   f'<circle cx="{cx + 1.6*k:.1f}" cy="{4.4*k:.1f}" r="{r2}" fill="{CREAM}"/>')
    b = f'<rect x="0" y="0" width="{scale}" height="{scale}" fill="{base}"/>' if base else ''
    # .lvl is the hook for the motion board: CSS moves the liquid inside the clip (fill / drain)
    return (f'<clipPath id="{uid}">{"".join(clips)}</clipPath>'
            f'<g clip-path="url(#{uid})">{b}<g transform="translate(0 {level:.1f})"><g class="lvl"><path d="{w}" fill="{GOLD}" stroke="{SURF}" stroke-width="{sw}"/>{bubbles}</g></g></g>')

# ---------- custom hero icons (24 grid, 1.5 stroke = Phosphor regular weight) ----------
GLASS = 'M6.2 6.9h11.6l-1.3 13.3a1.7 1.7 0 0 1-1.7 1.55H9.2a1.7 1.7 0 0 1-1.7-1.55z'
FOAM = 'M6 8.9c-1.5-1-.9-3.5 1.1-3.5.1-1.9 2.5-2.8 3.9-1.4 1.1-1.4 3.5-1.2 4 .5 1.9-.5 3.6 1.1 2.9 2.9.7.5.6 1.3 0 1.5z'
PIN = 'M12 21.6c-.45 0-7.2-6.1-7.2-11.5a7.2 7.2 0 0 1 14.4 0c0 5.4-6.75 11.5-7.2 11.5z'
HAT = 'M12 3.4c3.6 4.1 6.8 8.1 9.6 12.4-6.2 2.7-13 2.7-19.2 0C5.2 11.5 8.4 7.5 12 3.4z'
CANDLE = 'M8.8 11h6.4v9.3a1.3 1.3 0 0 1-1.3 1.3h-3.8a1.3 1.3 0 0 1-1.3-1.3z'
FLAME = 'M12 2.8c1.7 1.9 2.4 3.3 2.4 4.6a2.4 2.4 0 0 1-4.8 0c0-1.3.7-2.7 2.4-4.6z'
LANT = 'M12 5.8c4.2 0 6.6 2.7 6.6 6.2s-2.4 6.2-6.6 6.2-6.6-2.7-6.6-6.2 2.4-6.2 6.6-6.2z'

def crimp(cx=12, cy=12, ro=10.2, ri=9.0, n=21):
    pts = []
    for i in range(n * 2):
        a = math.pi * 2 * i / (n * 2) - math.pi / 2
        r = ro if i % 2 == 0 else ri
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    mids = [((pts[i][0] + pts[(i + 1) % len(pts)][0]) / 2, (pts[i][1] + pts[(i + 1) % len(pts)][1]) / 2) for i in range(len(pts))]
    d = f'M{mids[-1][0]:.2f} {mids[-1][1]:.2f}' + ''.join(f'Q{pts[i][0]:.2f} {pts[i][1]:.2f} {mids[i][0]:.2f} {mids[i][1]:.2f}' for i in range(len(pts)))
    return d + 'Z'
CAP = crimp()

def S(d, ink, w=1.5, fill='none', extra=''):
    return f'<path d="{d}" fill="{fill}" stroke="{ink}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'

def custom(key, ink, bg, full=False):
    p = []
    if key == 'glass':
        p.append(pour_block([f'<path d="{GLASS}"/>'], 9.6, 11.4, 24))
        p.append('<path d="M10.2 12.8v6M13.8 12.8v6" stroke="#fff3c4" stroke-width="1" stroke-linecap="round" opacity=".85"/>')
        p.append(S(GLASS, ink)); p.append(S(FOAM, ink, 1.3, fill='#fffaf0'))
    elif key == 'pin':
        p.append(pour_block([f'<path d="{PIN}"/>'], 3 if full else 12.2, 12, 24, bub=False))
        p.append(S(PIN, ink))
        p.append(S('M9.5 6.6h5l-.55 5.4a.8.8 0 0 1-.8.72h-2.3a.8.8 0 0 1-.8-.72z', ink, 1.25, fill='#fffaf0'))
        p.append('<path d="M9.9 8.6h4.2l-.35 3.4a.6.6 0 0 1-.6.5h-2.3a.6.6 0 0 1-.6-.5z" fill="' + GOLD + '"/>')
    elif key == 'checkin':
        p.append(pour_block([f'<path d="{GLASS}"/>'], 6.4 if full else 12.4, 11.4, 24))
        p.append(S(GLASS, ink))
        p.append(f'<g class="tick"><circle cx="17.6" cy="17.4" r="5" fill="{bg}"/><circle cx="17.6" cy="17.4" r="3.8" fill="{GOLD}" stroke="{ink}" stroke-width="1.3"/>')
        p.append(S('M15.9 17.5l1.15 1.15 2.25-2.4', ink, 1.3) + '</g>')
    elif key == 'hetbia_full':
        # the report button: a full glass. Tapping it drains the glass (motion board)
        p.append(pour_block([f'<path d="{GLASS}"/>'], 8.4, 11.4, 24))
        p.append(S(GLASS, ink)); p.append(S(FOAM, ink, 1.3, fill='#fffaf0'))
    elif key == 'hetbia':
        # the status: drained, with the slash. Shown once the beer is marked finished
        p.append(pour_block([f'<path d="{GLASS}"/>'], 20.2, 12, 24, bub=False))
        p.append(S(GLASS, ink)); p.append(S('M7.4 11.2c1.5.6 3 .6 4.6 0s3.1-.6 4.6 0', ink, 1, extra='opacity=".45"'))
        p.append(S('M3.8 3.6l16.4 17', bg, 4.4)); p.append(S('M3.8 3.6l16.4 17', ink, 1.6))
    elif key == 'crown':
        # Bia Hơi King / Queen: a crown whose three points are bottle caps, filled with gold beer
        p.append(pour_block([f'<path d="{CROWN}"/>', f'<path d="{CROWN_BAND}"/>'], 9.0, 12, 24, bub=True))
        p.append(S(CROWN, ink)); p.append(S(CROWN_BAND, ink))
        for x, y in [(2.2, 7.6), (12, 4.4), (21.8, 7.6)]:
            p.append(f'<g transform="translate({x} {y}) scale(.17) translate(-12 -12)"><path d="{CAP}" fill="{GOLD}" stroke="{ink}" stroke-width="7"/></g>')
    elif key == 'cane':
        # Grand Uncle / Auntie (option A): an elder's cane with a bottle-cap knob
        p.append(S('M14.6 21.6V10.4a2.8 2.8 0 0 0-5.6 0v2.2', ink, 1.6))
        p.append(S('M12.9 21.6h3.4', ink, 1.6))
        p.append(f'<g transform="translate(9 12.6) scale(.2) translate(-12 -12)"><path d="{CAP}" fill="{GOLD}" stroke="{ink}" stroke-width="7"/></g>')
    elif key == 'tap':
        # Grand Uncle / Auntie: the bia hoi keg tap. Tower, spout, gold lever, a drop
        p.append(S('M4.2 9.6h3.6v11.2H4.2z', ink, 1.5))
        p.append(S('M3.2 20.8h5.6', ink, 1.6))
        p.append(S('M7.8 11h8.4a1.6 1.6 0 0 1 1.6 1.6v2.2h-2.6v-1.2H7.8z', ink, 1.5, fill='#fffaf0'))
        p.append(S('M11.4 11l1.4-8.2', bg, 4.6))
        p.append(S('M10.4 2.6a1.4 1.4 0 0 1 2.7-.2l.9 7.2-2.8.4z', ink, 1.4, fill=GOLD, extra='transform="rotate(12 12 10)"'))
        p.append(S('M16.5 17.2c.9 1.2 1.3 2 1.3 2.6a1.3 1.3 0 0 1-2.6 0c0-.6.4-1.4 1.3-2.6z', ink, 1.2, fill=GOLD))
    elif key == 'crown_glass':
        # King/Queen B: a bia hoi glass wearing a little crown
        T = 'transform="translate(12 9.6) scale(.8) translate(-12 -6.9)"'
        p.append(pour_block([f'<path d="{GLASS}" {T}/>'], 13.2, 11.4, 24))
        p.append(f'<g {T}>' + S(GLASS, ink, 1.85) + S(FOAM, ink, 1.6, fill='#fffaf0') + '</g>')
        p.append(S('M8.6 7.2L7.9 2.8l2.3 1.6L12 1.6l1.8 2.8 2.3-1.6-.7 4.4z', ink, 1.3, fill=GOLD))
    elif key == 'crown_stool':
        # King/Queen C: the plastic stool as a throne, crown resting on the seat
        T = 'transform="translate(12 21.9) scale(.78) translate(-12 -20.4)"'
        p.append(f'<g {T}>'
                 + S('M4.1 7.3c0-.9.7-1.6 1.6-1.6h12.6c.9 0 1.6.7 1.6 1.6v1.5c0 .6-.4 1-1 1H5.1c-.6 0-1-.4-1-1z', ink, 1.9, fill='#fffaf0')
                 + S('M6 9.9L4.6 20.4M18 9.9l1.4 10.5M8.9 9.9l-.35 4.3M15.1 9.9l.35 4.3', ink, 1.9)
                 + S('M5.3 14.4c4.5 1.3 8.9 1.3 13.4 0', ink, 1.8) + '</g>')
        p.append(S('M7.2 9.3L6.4 3.4l3.1 2.2L12 2l2.5 3.6 3.1-2.2-.8 5.9z', ink, 1.4, fill=GOLD))
        for x, y in [(6.4, 3.4), (12, 2), (17.6, 3.4)]:
            p.append(f'<circle cx="{x}" cy="{y}" r=".9" fill="{CREAM}" stroke="{ink}" stroke-width="1"/>')
    elif key == 'crown_cap':
        # King/Queen D: a bottle cap turned upside down is a crown (they are called crown caps)
        TEETH = 'M4.2 14L5.76 7.6L7.32 11.8L8.88 7.6L10.44 11.8L12.00 7.6L13.56 11.8L15.12 7.6L16.68 11.8L18.24 7.6L19.8 14z'
        BAND = 'M4.2 14h15.6v4.4a1.8 1.8 0 0 1-1.8 1.8H6a1.8 1.8 0 0 1-1.8-1.8z'
        p.append(pour_block([f'<path d="{TEETH}"/>', f'<path d="{BAND}"/>'], 10.6, 12, 24))
        p.append(S(TEETH, ink, 1.4)); p.append(S(BAND, ink, 1.5))
        p.append(S('M7.2 17.2h.01M10.4 17.2h.01M13.6 17.2h.01M16.8 17.2h.01', ink, 1.6, extra='opacity=".55"'))
    elif key == 'stool':
        p.append(S('M4.1 7.3c0-.9.7-1.6 1.6-1.6h12.6c.9 0 1.6.7 1.6 1.6v1.5c0 .6-.4 1-1 1H5.1c-.6 0-1-.4-1-1z', ink, 1.5, fill=GOLD))
        p.append(S('M10.2 7.75h3.6', ink, 1.3))
        p.append(S('M6 9.9L4.6 20.4M18 9.9l1.4 10.5M8.9 9.9l-.35 4.3M15.1 9.9l.35 4.3', ink))
        p.append(S('M5.3 14.4c4.5 1.3 8.9 1.3 13.4 0', ink, 1.4))
    elif key == 'nonla':
        p.append(pour_block([f'<path d="{HAT}"/>'], 3 if full else 12.6, 12, 24, bub=False, base='#f9dc8a'))
        p.append(S(HAT, ink)); p.append(S('M12 3.4L9 17.8M12 3.4l3 14.4', ink, 1.1, extra='opacity=".7"'))
        p.append(S('M6.3 17.6c1.7 2.6 3.6 3.9 5.7 3.9s4-1.3 5.7-3.9', ink, 1.3))
    elif key == 'candle':
        p.append(pour_block([f'<path d="{CANDLE}"/>'], 11.8 if full else 16.2, 12, 24, bub=False))
        p.append(S(CANDLE, ink)); p.append(S('M12 11V9.9', ink, 1.3))
        p.append(S(FLAME, ink, 1.3, fill=GOLD))
        p.append(S('M8.8 13.2c.8.5 1.5.4 2.1-.3', ink, 1.1, extra='opacity=".6"'))
    elif key == 'lantern':
        p.append(pour_block([f'<path d="{LANT}"/>'], 3 if full else 12.4, 12, 24, bub=False, base='#f3c27a'))
        p.append(S(LANT, ink)); p.append(S('M12 5.8v12.4M8.6 7c-1.5 3.2-1.5 6.8 0 10M15.4 7c1.5 3.2 1.5 6.8 0 10', ink, 1.1, extra='opacity=".7"'))
        p.append(S('M9.6 4.4h4.8M9.6 19.6h4.8M12 19.6v2.4M12 2.6v1.8', ink, 1.4))
    elif key == 'cap':
        p.append(pour_block(['<circle cx="12" cy="12" r="6.9"/>'], 6 if full else 12.6, 12, 24))
        p.append(S(CAP, ink, 1.4)); p.append(f'<circle cx="12" cy="12" r="6.9" fill="none" stroke="{ink}" stroke-width="1.2"/>')
    elif key in ('gold', 'silver', 'bronze'):
        col = {'gold': ('#ffd86b', '#b98a00'), 'silver': ('#e4e4e0', '#8d8d88'), 'bronze': ('#e0a46c', '#8a5225')}[key]
        num = {'gold': '1', 'silver': '2', 'bronze': '3'}[key]
        p.append(S(CAP, col[1], 1.2, fill=col[0])); p.append(f'<circle cx="12" cy="12" r="6.6" fill="none" stroke="{col[1]}" stroke-width="1"/>')
        p.append(f'<text x="12" y="15.4" text-anchor="middle" font-family="Be Vietnam Pro, sans-serif" font-weight="800" font-size="9.5" fill="{INK}">{num}</text>')
    return p

CUSTOM = {'glass', 'pin', 'checkin', 'hetbia', 'hetbia_full', 'stool', 'nonla', 'candle', 'lantern', 'cap', 'gold', 'silver', 'bronze', 'crown', 'cane', 'tap', 'crown_glass', 'crown_stool', 'crown_cap'}
CROWN = 'M3.4 17.4L2.2 7.6l5.6 3.8L12 4.4l4.2 7 5.6-3.8-1.2 9.8z'
CROWN_BAND = 'M3.4 17.4h17.2v2.6a1.2 1.2 0 0 1-1.2 1.2H4.6a1.2 1.2 0 0 1-1.2-1.2z'

def silhouette(name):
    # Phosphor's thumbs-up outline: the first subpath is the whole hand and cuff, the rest are holes.
    # Pouring into that shape fills the hand too, not just the cuff.
    outline, _ = ph_parts(name)
    return outline[0].split('M32,112')[0]

SILHOUETTE = {'thumbs-up': silhouette('thumbs-up')}

def icon(src, size, ink=INK, bg='#fff', pour=True, full=False, level_frac=0.5):
    if src in CUSTOM:
        body = ''.join(custom(src, ink, bg, full))
        return f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" aria-hidden="true" style="overflow:visible">{body}</svg>'
    outline, fills = ph_parts(src)
    if src in SILHOUETTE:
        fills = [SILHOUETTE[src]]
    parts = []
    if pour and fills:
        x0, x1, y0, y1 = bbox(fills)
        h = y1 - y0
        lvl = y0 + (0.08 if full else level_frac) * h
        parts.append(pour_block([f'<path d="{d}"/>' for d in fills], lvl, (x0 + x1) / 2, 256))
    parts += [f'<path d="{d}" fill="{ink}"/>' for d in outline]
    return f'<svg width="{size}" height="{size}" viewBox="0 0 256 256" aria-hidden="true">{"".join(parts)}</svg>'

# ---------- the set: (key, label, source, pour, replaces, used for) ----------
SETS = [
    ('Bác Hơi hero icons', 'Drawn for Bác Hơi in the same line weight as Phosphor. These carry the brand.', [
        ('glass', 'Bia hơi', 'glass', True, '🍺', 'Brand, rating score, "Beer\'s back"'),
        ('pin', 'Spot pin', 'pin', True, '🍺 📍', 'Map pins and "a spot"'),
        ('checkin', 'Check in', 'checkin', True, '🍺', 'Check in, check-in history'),
        ('hetbia_full', 'Hết bia (report)', 'hetbia_full', True, '🚫', 'The report button. Full glass; tapping drains it'),
        ('hetbia', 'Hết bia (drained)', 'hetbia', True, '🚫', 'Status once marked finished: drained, with the slash'),
        ('stool', 'Plastic stool', 'stool', True, '🪑', 'Street seating, Plastic Stool Regular'),
        ('nonla', 'Nón lá', 'nonla', True, 'new', 'Local favourite, nicknames'),
        ('candle', 'Lost spot', 'candle', True, '🕯️', 'Closed spots, Lost spots, "Closed down"'),
        ('tap', 'Bia hơi tap', 'tap', True, '🏮', 'Grand Uncle / Auntie title'),
        ('cap', 'Badges', 'cap', True, '🎯 🏅', 'Badges & Quests (bottle cap)'),
        ('gold', '1st', 'gold', False, '🥇', 'Leaderboard 1st'),
        ('silver', '2nd', 'silver', False, '🥈', 'Leaderboard 2nd'),
        ('bronze', '3rd', 'bronze', False, '🥉', 'Leaderboard 3rd'),
    ]),
    ('Navigation', 'Lines never hold beer. Only shapes that could hold a drink get the pour.', [
        ('back', 'Back', 'caret-left', False, '←', 'Back links'),
        ('next', 'Next', 'caret-right', False, '→', '"View details", menu paths'),
        ('close', 'Close', 'x', False, '✕', 'Close, clear'),
        ('menu', 'Menu', 'list', False, '☰', 'Menu (until the drawer)'),
        ('more', 'More', 'dots-three', False, '⋯', 'More options'),
        ('search', 'Search', 'magnifying-glass', True, '🔍 🔎', 'Search tab, no results'),
        ('random', 'Random', 'shuffle', False, '🔀', 'Random spot (header)'),
        ('filters', 'Filters', 'sliders-horizontal', True, '⚲', 'Filters'),
        ('latest', 'Latest', 'sparkle', True, '✨', 'Latest tab'),
        ('home', 'Home', 'house', True, '🏠', 'Home'),
        ('down', 'Expand', 'caret-down', False, '▾ ▼', 'Dropdowns'),
        ('up', 'Collapse', 'caret-up', False, '↑ ▲', 'Full details, scroll cue'),
        ('help', 'Help', 'question', True, '❓', 'Help & FAQ'),
        ('settings', 'Settings', 'gear', True, '⚙', 'Settings, admin Status'),
        ('dark', 'Dark mode', 'moon', True, '🌙', 'Dark mode on'),
        ('light', 'Light mode', 'sun', True, '☀️', 'Light mode on'),
        ('motion', 'Animations', 'film-strip', True, '✨', 'Animations setting'),
        ('signout', 'Sign out', 'sign-out', False, 'text', 'Sign out'),
    ]),
    ('Map and spot details', 'The spot pin is a hero icon above; these sit around it.', [
        ('locate', 'My location', 'crosshair-simple', False, '📡', 'Use my location'),
        ('nearme', 'Near me', 'navigation-arrow', True, '📍', 'Nearby tab, Near me'),
        ('directions', 'Directions', 'signpost', False, '🧭', 'Directions button on the spot page'),
        ('addspot', 'Add a spot', 'map-pin-plus', True, '➕', 'Add spot'),
        ('movepin', 'Move pin', 'arrows-out-cardinal', False, '↺', 'Move pin'),
        ('droppin', 'Drag pin', 'hand-pointing', False, '📌', 'Drag-the-pin hints'),
        ('areas', 'Areas', 'map-trifold', True, '🗺️', 'Areas, explorer'),
        ('hours', 'Hours', 'clock', True, '🕓', 'Opening hours'),
        ('lastcheckin', 'Last check-in', 'clock-counter-clockwise', True, '🕓', 'Freshness, last checked in'),
        ('opennow', 'Open now', 'door-open', True, 'text', 'Open now filter'),
        ('price', 'Price', 'coins', True, 'text', 'Price per glass'),
        ('popular', 'This week', 'fire', True, '🔥', 'Popular this week'),
        ('photos', 'Photos', 'camera', True, '📷', 'Photos, add photo'),
        ('gallery', 'Gallery', 'images', True, '📷', 'Photo counter'),
        ('cover', 'Cover photo', 'image', True, '★ ☆', 'Set as cover'),
        ('featured', 'Featured', 'star', True, '⭐ 🌟', 'Featured lists'),
        ('topspots', 'Top spots', 'list-numbers', False, '★', 'A profile\'s top spots'),
        ('verified', 'Verified', 'seal-check', True, '✅ ✓', 'Verified chip, verify'),
        ('unverified', 'Unverified', 'seal-question', True, '⚠ ✗', 'Unverified chip'),
        ('atrisk', 'At risk', 'warning', True, '⚠', 'At risk, warnings'),
        ('ghost', 'Ghost pins', 'ghost', True, '👻', 'Ghost pins'),
    ]),
    ('Actions', 'Tap the icon, something happens. Selected states (Saved, Liked) fill to the top.', [
        ('save', 'Save', 'bookmark-simple', True, '🔖', 'Save, Saved tab'),
        ('share', 'Share', 'share-network', True, '📲 📤', 'Share spot, list, invite'),
        ('link', 'Copy link', 'link', False, '🔗', 'Copy link'),
        ('edit', 'Edit', 'pencil-simple', False, '✎ ✏️', 'Edit'),
        ('delete', 'Delete', 'trash', True, '🗑', 'Delete forever'),
        ('report', 'Report', 'flag', True, '⚑', 'Report, Reports tab'),
        ('lists', 'Lists', 'list-bullets', False, '📋', 'Lists'),
        ('addtolist', 'Add to list', 'list-plus', False, '➕', 'Add to list'),
        ('like', 'Like', 'heart', True, '❤️ 🤍', 'Like photo'),
        ('helpful', 'Helpful', 'thumbs-up', True, '👍', 'Helpful vote'),
        ('reply', 'Reply', 'chat-circle', True, '💬', 'Reply'),
        ('review', 'Review', 'note-pencil', True, '✍️ 📝', 'Write a review, Reviews'),
        ('private', 'Private', 'lock', True, '🔒', 'Private list, sign-in walls'),
        ('public', 'Public', 'globe', True, '🌐', 'Public list'),
        ('confirm', 'Confirm', 'check', False, '✓', 'Confirm, Dismiss'),
        ('undo', 'Redo', 'arrow-counter-clockwise', False, '↺', 'Recalculate (admin)'),
        ('install', 'Install app', 'device-mobile', True, '📲', 'Install Bác Hơi'),
        ('download', 'Download', 'download-simple', False, '⬇ 📥', 'Backup, export CSV'),
    ]),
    ('People and community', '', [
        ('profile', 'Profile', 'user', True, '👤', 'Profile, avatar placeholder'),
        ('community', 'Community', 'users', True, '👥', 'Community, Users tab'),
        ('invite', 'Invite', 'user-plus', True, '👥', 'Invite a friend'),
        ('admin', 'Admin', 'shield-star', True, '👑', 'Admin'),
        ('bell', 'Notifications', 'bell', True, '🔔', 'Notifications'),
        ('announce', 'Announcement', 'megaphone', True, '📣', 'Announcements'),
        ('whatsnew', "What's new", 'gift', True, '✨ 🎁', "What's new"),
        ('key', 'Password', 'key', True, '🔑', 'Password, account'),
        ('email', 'Email', 'envelope', True, '📧 📨', 'Email'),
        ('age', '18+', 'identification-card', True, '🔞', 'Age check'),
        ('leaderboard', 'Leaderboard', 'ranking', True, '🏆', 'Leaderboard'),
        ('awards', 'Monthly award', 'medal', True, '🏅', 'Monthly awards'),
        ('legend', 'Legend', 'trophy', True, '🏆 🌟', 'Hall of Fame, Legend'),
        ('prestige', 'Prestige', 'bank', True, '🏛️', 'Award prestige'),
        ('celebrate', 'Celebrate', 'confetti', True, '🎉', 'Unlocked, upgraded'),
        ('games', 'Games', 'dice-five', True, '🎲', 'Games at the Hơi'),
        ('cards', 'Card games', 'cards', True, '🃏', 'Card games'),
        ('wrapped', 'Wrapped', 'chart-bar', True, '📊', 'Your year in bia hơi'),
    ]),
    ('Messages and report reasons', 'Toasts and the "Report" sheet.', [
        ('success', 'Done', 'check-circle', True, '✅', 'Success toasts'),
        ('warning', 'Warning', 'warning', True, '⚠️', 'Warnings'),
        ('blocked', 'Not allowed', 'prohibit', True, '🚫', 'Blocked, refused'),
        ('wait', 'Loading', 'spinner-gap', False, '⏳', 'Uploading (spins)'),
        ('info', 'Info', 'info', True, 'text', 'Hints and tips'),
        ('error', 'Error', 'x-circle', True, 'text', 'Errors'),
        ('closing', 'Might close', 'hourglass-medium', True, '⏳', 'Reason: might be closing'),
        ('wrongloc', 'Wrong place', 'push-pin-slash', False, '📍', 'Reason: wrong location'),
        ('duplicate', 'Duplicate', 'copy', True, '👯', 'Reason: duplicate'),
        ('inapprop', 'Inappropriate', 'eye-slash', False, '🔞 ⚠️', 'Reason: inappropriate'),
        ('spam', 'Advertising', 'tag', True, '📢', 'Reason: advertising'),
        ('other', 'Other', 'dots-three-circle', True, '✏️', 'Reason: other'),
    ]),
]

def tile(key, label, src, pour, rep, use):
    return (f'<div style="background:#fff;border:1px solid {LINE};border-radius:14px;padding:14px 10px 12px;display:flex;flex-direction:column;align-items:center;gap:7px;text-align:center">'
            f'{icon(src, 40, pour=pour)}'
            f'<div style="font-size:13px;font-weight:700;line-height:1.2">{label}</div>'
            f'<div style="font-size:11px;color:{MUTED};line-height:1.35;min-height:30px">{use}</div>'
            f'<div style="font-size:12px;line-height:1">{"" if rep in ("new","text") else rep}<span style="font-size:10px;color:{MUTED}">{" new" if rep=="new" else (" was text" if rep=="text" else "")}</span></div>'
            f'<div style="font-size:9.5px;color:#9a9285;font-family:ui-monospace,monospace">{src if src not in CUSTOM else "custom"}</div></div>')

def page(title, body, w, h):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&amp;display=swap" rel="stylesheet">
<style>
body{{margin:0}}
a{{color:{GOLD_D}}}a:hover{{color:#8a5a0b}}
</style>
</helmet>
{body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
  renderVals() {{
    return {{}};
  }}
}}
</script>
</body>
</html>
'''

W = 1180
COLS = 6
boards = []
for i, (title, sub, items) in enumerate(SETS):
    rows = math.ceil(len(items) / COLS)
    h = 36 + 44 + (22 if sub else 0) + 18 + rows * 150 + (rows - 1) * 12 + 36
    grid = ''.join(tile(*it) for it in items)
    body = (f'<div style="width:{W}px;height:{h}px;box-sizing:border-box;padding:36px;background:{CARD};font-family:{FONT};color:{INK};display:flex;flex-direction:column;gap:18px">'
            f'<div><h1 style="margin:0;font-size:26px;font-weight:800;letter-spacing:-.2px">{title} <span style="font-size:15px;color:{MUTED};font-weight:600">{len(items)} icons</span></h1>'
            + (f'<p style="margin:6px 0 0;font-size:14px;color:{MUTED};line-height:1.5">{sub}</p>' if sub else '') +
            f'</div><div style="display:grid;grid-template-columns:repeat({COLS}, minmax(0, 1fr));gap:12px">{grid}</div></div>')
    fname = f'Icons{i+1}.dc.html'
    open(os.path.join(OUT, fname), 'w').write(page(title, body, W, h))
    boards.append((fname, title, h))

# ---------- overview board: rules, real size light + dark, states ----------
allitems = [it for _, _, its in SETS for it in its]
def strip(ink, bg):
    return ''.join(f'<span style="display:flex" title="{it[1]}">{icon(it[2], 20, ink=ink, bg=bg, pour=it[3])}</span>' for it in allitems)
states = ''
for src, lbl in [('bookmark-simple', 'Save'), ('heart', 'Like'), ('star', 'Featured'), ('pin', 'Spot'), ('checkin', 'Check in'), ('cap', 'Badges')]:
    states += (f'<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><div style="display:flex;gap:14px">'
               f'{icon(src, 36)}{icon(src, 36, full=True)}</div><div style="font-size:12px;font-weight:600;color:{MUTED}">{lbl}</div></div>')
tabs = ''
for src, lbl, on in [('sparkle', 'Latest', False), ('bookmark-simple', 'Saved', False), (None, 'Add', False), ('navigation-arrow', 'Nearby', False), ('magnifying-glass', 'Search', True)]:
    if src is None:
        tabs += (f'<div style="display:flex;justify-content:center"><span style="width:42px;height:42px;border-radius:99px;background:{GOLD};display:flex;align-items:center;justify-content:center">'
                 f'{icon("plus", 22, ink=INK, pour=False)}</span></div>')
        continue
    col = GOLD if on else 'rgba(255,255,255,0.74)'
    tabs += (f'<div style="display:flex;flex-direction:column;align-items:center;gap:4px;color:{col}">{icon(src, 24, ink=col, bg=NAV, full=on)}'
             f'<span style="font-size:10px;font-weight:600">{lbl}</span></div>')
ow, oh = W, 700
ov = (f'<div style="width:{ow}px;height:{oh}px;box-sizing:border-box;padding:36px;background:{CARD};font-family:{FONT};color:{INK};display:flex;flex-direction:column;gap:18px">'
      f'<div><h1 style="margin:0;font-size:30px;font-weight:800;letter-spacing:-.3px">Icon set v1: Phosphor + the pour</h1>'
      f'<p style="margin:6px 0 0;font-size:15px;color:{MUTED};line-height:1.55;max-width:900px">{len(allitems)} icons replace the app\'s emoji. '
      f'Everyday icons come from Phosphor (MIT licence); 12 Bác Hơi icons are drawn to match. One rule makes it a family: '
      f'shapes that could hold a drink hold a little gold beer, lines don\'t, and a selected icon fills to the top.</p></div>'
      f'<div style="font-size:11px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:{MUTED}">Every icon at real size, light and dark</div>'
      f'<div style="display:flex;flex-wrap:wrap;gap:12px 14px;background:#fff;border:1px solid {LINE};border-radius:14px;padding:16px">{strip(INK, "#fff")}</div>'
      f'<div style="display:flex;flex-wrap:wrap;gap:12px 14px;background:{DARK};border-radius:14px;padding:16px">{strip(DARK_INK, DARK)}</div>'
      f'<div style="display:flex;gap:22px;align-items:stretch">'
      f'<div style="flex-grow:1;background:#fff;border:1px solid {LINE};border-radius:14px;padding:16px 20px;display:flex;flex-direction:column;gap:12px">'
      f'<div style="font-size:11px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:{MUTED}">Normal and selected</div>'
      f'<div style="display:flex;justify-content:space-between;gap:10px">{states}</div></div>'
      f'<div style="width:420px;flex-shrink:0;display:flex;flex-direction:column;gap:10px">'
      f'<div style="font-size:11px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:{MUTED}">In the tab bar</div>'
      f'<div style="background:{NAV};border-radius:40px;padding:8px;display:grid;grid-template-columns:repeat(5, minmax(0, 1fr));align-items:center">{tabs}</div></div>'
      '</div></div>')
open(os.path.join(OUT, 'IconsOverview.dc.html'), 'w').write(page('Icon set overview', ov, ow, oh))
json.dump({'boards': boards, 'overview': oh, 'count': len(allitems)}, open('/home/claude/mock/iconset_meta.json', 'w'))
print(len(allitems), [(b[0], b[2]) for b in boards])
