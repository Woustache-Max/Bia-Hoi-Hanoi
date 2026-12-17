import os, sys
sys.path.insert(0, '/home/claude/mockgen')
from iconset import icon, INK, MUTED, LINE, CARD, FONT, GOLD, CREAM, OUT
from dcpage import page2, ico

CONF = [('-34px', '-40px', '120deg', GOLD), ('30px', '-36px', '-90deg', '#2e8b7a'), ('-42px', '4px', '200deg', '#d9534f'),
        ('40px', '10px', '70deg', CREAM), ('-14px', '-48px', '40deg', '#3b6fb6'), ('18px', '-46px', '-40deg', GOLD),
        ('-26px', '28px', '-120deg', '#2e8b7a'), ('26px', '26px', '150deg', '#d9534f')]
conf_html = ''.join(f'<i style="--dx:{dx};--dy:{dy};--r:{r};background:{c}"></i>' for dx, dy, r, c in CONF)
P, C = '200px', '16px'   # how far the beer travels: Phosphor icons are 256 units tall, ours are 24
def I(key, d, **kw):
    return ico(icon(key, 72, **kw), extra=f'--d:{d};')

TILES = [
    ('Helpful vote', 'Beer fills the whole hand, then it pops, shakes and throws confetti.', I('thumbs-up', P, full=True), 'go pop confetti', ''),
    ('Like', 'Same as Helpful, on the heart. Only for a new like; un-liking stays quiet.', I('heart', P, full=True), 'go pop confetti', ''),
    ('Check in', 'Beer rises in the glass, then the tick stamps in.', I('checkin', C, full=True), 'go stamp', ''),
    ('Save', 'The bookmark fills with a small pop. No confetti: saving is everyday.', I('bookmark-simple', P, full=True), 'go pop', ''),
    ('Badge unlocked', 'The cap flips over, fills and lands, with confetti. Plays in the badge-earned popup.', I('cap', C, full=True), 'go flip confetti', ''),
    ('First spot added', 'Only the first time someone adds a spot: the pin fills and bursts.', I('pin', C, full=True), 'go pop confetti', ''),
    ('Hết bia marked', 'The glass drains, then the slash fades in. The drain is the moment; no confetti.', I('hetbia_full', C), 'drain',
     f'<span class="drained">{icon("hetbia", 72)}</span>'),
]
def tile(i, title, use, main, extra):
    return (f'<div style="background:#fff;border:1px solid {LINE};border-radius:16px;padding:18px 14px 14px;display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center">'
            f'<div class="stage {{{{ s{i} }}}}">{main}{extra}<span class="conf">{conf_html}</span></div>'
            f'<div style="font-size:14px;font-weight:700">{title}</div>'
            f'<div style="font-size:11.5px;color:{MUTED};line-height:1.4;min-height:48px">{use}</div>'
            f'<button type="button" onClick="{{{{ play{i} }}}}" style="font:600 12px {FONT};padding:7px 14px;border-radius:99px;border:1px solid {LINE};background:{CARD};color:{INK};cursor:pointer">Tap to play</button></div>')
tiles = ''.join(tile(i, t, u, m, e) for i, (t, u, m, c, e) in enumerate(TILES))
allbtn = (f'<div style="background:{INK};border-radius:16px;padding:18px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center">'
          f'<div style="font-size:15px;font-weight:800;color:#fff">Play them all</div>'
          f'<div style="font-size:11.5px;color:#cfc6b6;line-height:1.4">Runs all seven at once so you can compare them.</div>'
          f'<button type="button" onClick="{{{{ playAll }}}}" style="font:700 13px {FONT};padding:9px 18px;border-radius:99px;border:0;background:{GOLD};color:{INK};cursor:pointer">Play all</button></div>')

css = '''.stage{position:relative;width:88px;height:88px;display:flex;align-items:center;justify-content:center}
.stage .ico{width:72px;height:72px}
.stage .drained{position:absolute;opacity:0;width:72px;height:72px}
.stage .conf{position:absolute;inset:0;pointer-events:none}
.stage .conf i{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;border-radius:2px;opacity:0}
.stage.go .lvl{animation:bhFill .7s cubic-bezier(.2,.7,.3,1) both}
.stage.stamp .tick{animation:bhStamp .35s ease-out .6s both;transform-box:fill-box;transform-origin:center}
.stage.pop .ico{animation:bhPop .6s ease-out .45s both}
.stage.flip .ico{animation:bhFlip .75s ease-out both}
.stage.confetti .conf i{animation:bhConf .8s ease-out .5s both}
.stage.drain .lvl{animation:bhDrain .9s cubic-bezier(.5,0,.8,.4) both}
.stage.drain .drained{animation:bhSlash .35s ease-out .9s both}
@keyframes bhFill{from{transform:translateY(var(--d))}to{transform:translateY(0)}}
@keyframes bhDrain{from{transform:translateY(0)}to{transform:translateY(12px)}}
@keyframes bhSlash{from{opacity:0;transform:scale(1.15)}to{opacity:1;transform:scale(1)}}
@keyframes bhStamp{0%{transform:scale(1.9);opacity:0}60%{transform:scale(.9);opacity:1}100%{transform:scale(1);opacity:1}}
@keyframes bhPop{0%{transform:scale(1) rotate(0)}22%{transform:scale(1.22) rotate(-6deg)}40%{transform:scale(.9) rotate(4deg)}58%{transform:scale(1.06) rotate(-3deg)}74%{transform:scale(.98) rotate(2deg)}100%{transform:scale(1) rotate(0)}}
@keyframes bhFlip{0%{transform:perspective(300px) rotateY(0) scale(.7)}55%{transform:perspective(300px) rotateY(360deg) scale(1.18)}75%{transform:perspective(300px) rotateY(360deg) scale(.94)}100%{transform:perspective(300px) rotateY(360deg) scale(1)}}
@keyframes bhConf{0%{transform:translate(0,0) scale(.4);opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--r)) scale(1);opacity:0}}
@media (prefers-reduced-motion: reduce){.stage *{animation:none!important}.stage.drain .drained{opacity:1}.stage.drain .lvl{transform:translateY(12px)}}'''

classes = ', '.join(f"'{c}'" for _, _, _, c, _ in TILES)
script = f'''const MOVES = [{classes}];
class Component extends DCLogic {{
  play(i) {{
    this.setState({{ ['s' + i]: '' }});
    clearTimeout(this['t' + i]);
    this['t' + i] = setTimeout(() => this.setState({{ ['s' + i]: MOVES[i] }}), 40);
  }}
  componentWillUnmount() {{
    MOVES.forEach((m, i) => clearTimeout(this['t' + i]));
  }}
  renderVals() {{
    const st = this.state || {{}};
    const v = {{ playAll: () => MOVES.forEach((m, i) => this.play(i)) }};
    MOVES.forEach((m, i) => {{
      v['s' + i] = st['s' + i] || '';
      v['play' + i] = () => this.play(i);
    }});
    return v;
  }}
}}'''

rules = [
    '<b>Fill</b>: liquid rises from the bottom, 0.7 s, ease-out. <b>Stamp</b> (check-in tick): lands from 1.9× after the fill.',
    '<b>Drain</b>: liquid falls, 0.9 s, ease-in (leaving). The slash fades in after it.',
    '<b>Pop</b>: 0.6 s, after the fill. Up to 1.22×, down to 0.9×, a ±6° shake, then it settles. <b>Flip</b> (badges only): one turn, then the same landing. These are the only bounces in the app, kept for reward moments.',
    '<b>Confetti</b>: eight bits, 0.8 s, fade out. Only for Helpful, Like, Badge unlocked and First spot added. Save and Check in stay smaller.',
    '<b>Reduced motion</b>: all of this turns off when the phone asks for reduced motion, and the app\'s Animations setting turns it off too. If nothing moves here, check that setting on your own device.',
]
W, H = 1180, 830
body = (f'<div style="width:{W}px;height:{H}px;box-sizing:border-box;padding:36px;background:{CARD};font-family:{FONT};color:{INK};display:flex;flex-direction:column;gap:18px">'
        f'<div><h1 style="margin:0;font-size:26px;font-weight:800;letter-spacing:-.2px">Reward moments <span style="font-size:15px;color:{MUTED};font-weight:600">tap each to play</span></h1>'
        f'<p style="margin:6px 0 0;font-size:14px;color:{MUTED};line-height:1.5">Seven moments. The beer is the reward. It fills up when something good happens, and it drains when a bar runs dry.</p></div>'
        f'<div style="display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:14px">{tiles}{allbtn}</div>'
        f'<div style="background:#fff;border:1px solid {LINE};border-radius:14px;padding:14px 18px;font-size:13px;line-height:1.6;display:flex;flex-direction:column;gap:4px">'
        + ''.join(f'<div>{r}</div>' for r in rules) + '</div></div>')
open(os.path.join(OUT, 'Motion.dc.html'), 'w').write(page2('Reward moments', body, W, H, css, script))
print('ok')
