import os, sys
sys.path.insert(0, '/home/claude/mockgen')
from iconset import icon, INK, MUTED, LINE, CARD, FONT, GOLD, DARK, DARK_INK, OUT
from dcpage import page2

KEEP = [
    ('crown', 'Cap crown', 'Default. A crown with a bottle cap on each point, full of gold beer. Reads best at small sizes.'),
    ('crown_glass', 'Crowned glass', 'The bia hơi glass wearing a little crown. The most "bia hơi" of the set.'),
]
def chip(key, ink, bg, sub, name, title):
    return (f'<div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:12px;background:{bg}">'
            f'<span style="width:34px;height:34px;border-radius:99px;background:{GOLD};color:{INK};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px">{name[0]}</span>'
            f'<div style="display:flex;flex-direction:column;gap:2px"><span style="font-size:14px;font-weight:700;color:{ink}">{name}</span>'
            f'<span style="display:flex;align-items:center;gap:5px;font-size:12px;font-weight:600;color:{sub}">{icon(key, 16, ink=ink, bg=bg)}{title}</span></div></div>')

cards = ''
for key, lbl, desc in KEEP:
    cards += (f'<div style="background:#fff;border:1px solid {LINE};border-radius:16px;padding:18px 16px;display:flex;flex-direction:column;gap:12px">'
              f'<div style="display:flex;align-items:flex-end;gap:16px">{icon(key, 72)}{icon(key, 32)}{icon(key, 20)}</div>'
              f'<div><div style="font-size:15px;font-weight:800">{lbl}</div><div style="font-size:12px;color:{MUTED};line-height:1.45;margin-top:3px;min-height:34px">{desc}</div></div>'
              f'{chip(key, INK, CARD, MUTED, "Linh", "Bia Hơi Queen")}'
              f'{chip(key, DARK_INK, DARK, "#b5ab99", "Minh", "Bia Hơi King")}</div>')

def opt(key, lbl, n):
    return (f'<button type="button" onClick="{{{{ pick{n} }}}}" aria-pressed="{{{{ on{n} }}}}" style="flex:1 1 0;display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 8px;border-radius:14px;border:{{{{ ring{n} }}}};background:#fff;font:700 12px {FONT};color:{INK};cursor:pointer">'
            f'{icon(key, 36)}{lbl}</button>')
picker = (f'<div style="background:#fff;border:1px solid {LINE};border-radius:16px;padding:18px 16px;display:flex;flex-direction:column;gap:12px">'
          f'<div><div style="font-size:15px;font-weight:800">Your crown <span style="font-size:11px;font-weight:700;color:{INK};background:{GOLD};padding:3px 8px;border-radius:99px;margin-left:4px">Try it</span></div>'
          f'<div style="font-size:12px;color:{MUTED};line-height:1.45;margin-top:3px">In Profile → Edit, only for whoever holds King / Queen. Their pick shows everywhere their title does.</div></div>'
          f'<div style="display:flex;gap:10px">{opt("crown", "Cap crown", 0)}{opt("crown_glass", "Crowned glass", 1)}</div>'
          f'<sc-if value="{{{{ isCap }}}}" hint-placeholder-val="{{{{ true }}}}">{chip("crown", INK, CARD, MUTED, "Linh", "Bia Hơi Queen")}</sc-if>'
          f'<sc-if value="{{{{ isGlass }}}}" hint-placeholder-val="{{{{ false }}}}">{chip("crown_glass", INK, CARD, MUTED, "Linh", "Bia Hơi Queen")}</sc-if>'
          f'<div style="font-size:11.5px;color:{MUTED};line-height:1.45">New title holders start on the cap crown. The choice is saved with their profile and goes if they lose the title.</div></div>')

uncle = (f'<div style="background:#fff;border:1px solid {LINE};border-radius:16px;padding:18px 20px;display:flex;align-items:center;gap:24px">'
         f'<div style="display:flex;align-items:flex-end;gap:16px">{icon("tap", 72)}{icon("tap", 32)}{icon("tap", 20)}</div>'
         f'<div style="flex-grow:1"><div style="font-size:15px;font-weight:800">Grand Uncle / Auntie · the tap <span style="font-size:11px;font-weight:700;color:#fff;background:{INK};padding:3px 8px;border-radius:99px;margin-left:6px">Chosen</span></div>'
         f'<div style="font-size:12px;color:{MUTED};line-height:1.45;margin-top:3px">The bia hơi keg tap with a gold lever. Replaces 🏮 and the lantern.</div></div>'
         f'{chip("tap", INK, CARD, MUTED, "Hùng", "Grand Uncle")}{chip("tap", DARK_INK, DARK, "#b5ab99", "Lan", "Grand Auntie")}</div>')

script = f'''class Component extends DCLogic {{
  renderVals() {{
    const glass = (this.state || {{}}).crown === 'glass';
    const on = '2px solid {GOLD}', off = '2px solid {LINE}';
    return {{
      isCap: !glass, isGlass: glass,
      on0: String(!glass), on1: String(glass),
      ring0: glass ? off : on, ring1: glass ? on : off,
      pick0: () => this.setState({{ crown: 'cap' }}),
      pick1: () => this.setState({{ crown: 'glass' }}),
    }};
  }}
}}'''
W, H = 1180, 640
body = (f'<div style="width:{W}px;height:{H}px;box-sizing:border-box;padding:36px;background:{CARD};font-family:{FONT};color:{INK};display:flex;flex-direction:column;gap:18px">'
        f'<div><h1 style="margin:0;font-size:26px;font-weight:800;letter-spacing:-.2px">User titles <span style="font-size:15px;color:{MUTED};font-weight:600">King / Queen picks their crown</span></h1>'
        f'<p style="margin:6px 0 0;font-size:14px;color:{MUTED};line-height:1.5">Two crowns kept; the title holder chooses which one sits next to their name. Shown at 72, 32 and 20 px, then beside a name in light and dark.</p></div>'
        f'<div style="display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:14px">{cards}{picker}</div>{uncle}</div>')
open(os.path.join(OUT, 'Icons7.dc.html'), 'w').write(page2('User titles', body, W, H, '', script))
print('ok')
