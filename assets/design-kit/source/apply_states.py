"""Post-process the drawn icons (run after build_kit.py, from the kit folder).

1. Half levels: every half-full icon gets the beer level from half-levels.json, so
   it is 50% full by area (iconset.py sets 50% of the height, which reads as
   nearly empty on shapes that narrow at the top).
2. Beer colour: the beer inside <g class="lvl"> takes its colours from CSS
   custom properties, falling back to the kit's gold:
       --bh-beer       (fill,   default #f5b301)
       --bh-beer-edge  (stroke, default #d99400)
       --bh-bubble     (bubbles, default #fff3c4)
   Custom properties inherit into <use>, so a page can switch the beer to cream on
   gold buttons and coloured chips.
3. verified-cut: the Verified chip's icon, a fully filled seal with the tick cut
   out (Phosphor seal-check, fill weight, for the body; seal, regular, for the
   outline). Needs PH pointing at @phosphor-icons/core@2.1.1/assets.

Safe to re-run. Usage: python3 apply_states.py [PH]
"""
import json
import os
import re
import sys

KIT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICONS = os.path.join(KIT, 'icons')
PH = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/phos/node_modules/@phosphor-icons/core/assets'
LEVELS = json.load(open(os.path.join(KIT, 'source', 'half-levels.json'), encoding='utf-8'))['levels']

BEER = 'fill:var(--bh-beer,#f5b301);stroke:var(--bh-beer-edge,#d99400)'
BUBBLE = 'fill:var(--bh-bubble,#fff3c4)'


def recolour(body):
    """Beer colours as custom properties, only inside <g class="lvl">...</g>."""
    def fix(m):
        g = m.group(0)
        g = g.replace('fill="#f5b301" stroke="#d99400"', f'style="{BEER}"')
        g = g.replace('fill="#fff3c4"', f'style="{BUBBLE}"')
        return g
    # .lvl holds one wave path and up to a few bubbles; it never nests another <g>.
    return re.sub(r'<g class="lvl">.*?</g>', fix, body, flags=re.S)


def relevel(body, y):
    return re.sub(r'(<g transform="translate\(0 )[-0-9.]+(\)"><g class="lvl">)',
                  lambda m: f'{m.group(1)}{y}{m.group(2)}', body, count=1)


def verified_cut():
    fill = open(os.path.join(PH, 'fill', 'seal-check-fill.svg'), encoding='utf-8').read()
    seal = open(os.path.join(PH, 'regular', 'seal.svg'), encoding='utf-8').read()
    body = re.search(r'<path d="([^"]+)"', fill).group(1)
    line = re.search(r'<path d="([^"]+)"', seal).group(1)
    return (f'<path d="{body}" style="{BEER.split(";")[0]}"/>'
            f'<path d="{line}" fill="currentColor"/>')


# Single files
changed = 0
for f in sorted(os.listdir(ICONS)):
    if not f.endswith('.svg') or f == 'sprite.svg':
        continue
    p = os.path.join(ICONS, f)
    s = open(p, encoding='utf-8').read()
    new = recolour(s)
    name = f[:-4]
    if name in LEVELS:
        new = relevel(new, LEVELS[name]['y'])
    if new != s:
        open(p, 'w', encoding='utf-8', newline='\n').write(new)
        changed += 1
cut = verified_cut()
open(os.path.join(ICONS, 'verified-cut.svg'), 'w', encoding='utf-8', newline='\n').write(
    f'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 256 256">{cut}</svg>')

# Sprite
sp = os.path.join(ICONS, 'sprite.svg')
s = open(sp, encoding='utf-8').read()


def sym(m):
    sid, head, body = m.group(1), m.group(0)[: m.start(3) - m.start(0)], m.group(3)
    body = recolour(body)
    if sid[3:] in LEVELS:
        body = relevel(body, LEVELS[sid[3:]]['y'])
    return head + body + '</symbol>'


s = re.sub(r'<symbol id="(bh-[^"]+)" viewBox="([^"]+)">(.*?)</symbol>', sym, s, flags=re.S)
s = re.sub(r'<symbol id="bh-verified-cut".*?</symbol>', '', s, flags=re.S)
m = re.search(r'<symbol id="bh-verified-full".*?</symbol>', s, re.S)
s = s[: m.end()] + f'<symbol id="bh-verified-cut" viewBox="0 0 256 256">{cut}</symbol>' + s[m.end():]
open(sp, 'w', encoding='utf-8', newline='\n').write(s)
print('files changed:', changed, '| levels:', len(LEVELS), '| verified-cut added')
