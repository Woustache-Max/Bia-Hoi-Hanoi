import os, re, json, shutil, sys
sys.path.insert(0, '/home/claude/mockgen')
import iconset as I
from badge_list import SECTIONS, badges
KIT = '/home/claude/kit/bachoi-design-kit'
for d in ('icons', 'badges'):
    shutil.rmtree(f'{KIT}/{d}', ignore_errors=True)
for d in ('icons', 'badges', 'css', 'source'):
    os.makedirs(f'{KIT}/{d}', exist_ok=True)

INK_S, BG_S = '#010101', '#020202'
def clean(svg):
    svg = svg.replace(INK_S, 'currentColor')
    svg = re.sub(r'(fill|stroke)="' + BG_S + '"', r'style="\1:var(--bh-surface,#fff)"', svg)
    svg = re.sub(r'\s*aria-hidden="true"', '', svg)
    svg = svg.replace('style="overflow:visible"', '', 1)
    return svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ', 1)

icons, symbols, rows = [], [], []
extra = [('crown', 'King / Queen: Cap crown (default)', 'crown', True, '👑', 'Title holder picks this or Crowned glass'),
         ('crown_glass', 'King / Queen: Crowned glass', 'crown_glass', True, '👑', 'Title holder picks this or Cap crown')]
groups = [(t, its) for t, _, its in I.SETS] + [('User titles', extra)]
for group, items in groups:
    for key, label, src, pour, emoji, uses in items:
        name = {'hetbia_full': 'hetbia-report'}.get(key, key.replace('_', '-'))
        has_full = pour and key not in ('hetbia', 'hetbia_full')
        variants = [('', False)] + ([('-full', True)] if has_full else [])
        for suf, full in variants:
            svg = clean(I.icon(src, 24, ink=INK_S, bg=BG_S, pour=pour, full=full))
            open(f'{KIT}/icons/{name}{suf}.svg', 'w').write(svg)
            vb = re.search(r'viewBox="([^"]+)"', svg).group(1)
            inner = svg[svg.index('>') + 1:svg.rindex('</svg>')]
            symbols.append(f'<symbol id="bh-{name}{suf}" viewBox="{vb}">{inner}</symbol>')
        rows.append({'name': name, 'label': label, 'group': group, 'replaces': emoji, 'used_for': uses,
                     'source': 'custom' if src in I.CUSTOM else f'phosphor:{src}', 'has_full': bool(has_full)})
sprite = '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">' + ''.join(symbols) + '</svg>'
open(f'{KIT}/icons/sprite.svg', 'w').write(sprite)
json.dump(rows, open(f'{KIT}/icons/icon-map.json', 'w'), ensure_ascii=False, indent=1)

brows = []
for cat, catname, bs in SECTIONS:
    for bid, name, desc, glyph, metal in bs:
        for state in ('earned', 'locked'):
            svg = badges.cap(120, glyph, cat, metal, state, progress=0)
            svg = re.sub(r'\s*aria-hidden="true"', '', svg).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ', 1)
            open(f'{KIT}/badges/{bid}{"" if state == "earned" else "-locked"}.svg', 'w').write(svg)
        brows.append({'id': bid, 'name': name, 'section': catname, 'enamel': badges.CATS[cat][0], 'rim': metal, 'picture': glyph, 'desc': desc})
json.dump(brows, open(f'{KIT}/badges/badges.json', 'w'), ensure_ascii=False, indent=1)
json.dump({'enamel': {k: v[0] for k, v in badges.CATS.items()}, 'rims': {k: v[:3] for k, v in badges.METALS.items()},
           'gold': badges.GOLD, 'cream': badges.CREAM, 'ink': badges.INK},
          open(f'{KIT}/badges/colours.json', 'w'), indent=1)

for f in ('iconset.py', 'badges.py', 'badge_glyphs.py', 'badge_list.py', 'badges_all.py', 'motion.py', 'titles.py', 'dcpage.py', 'build_kit.py'):
    shutil.copy(f'/home/claude/mockgen/{f}', f'{KIT}/source/{f}')
shutil.copy('/home/claude/phos/node_modules/@phosphor-icons/core/LICENSE', f'{KIT}/icons/PHOSPHOR-LICENSE.txt')
print(len(rows), 'icons,', len(symbols), 'symbols,', len(brows), 'badges')
ids = re.findall(r' id="([^"]+)"', sprite)
print('duplicate ids in sprite:', len(ids) - len(set(ids)))
