"""One-off: add "Walkout Wide" (1440 x 900) to walkout.rml — the phone stage, unchanged inside,
scaled 1.2 into the middle of a landscape arena whose crowd, floor glow and flash span the width."""
import re, sys
p = sys.argv[1]
s = open(p).read()
a0 = s.index('    <Artboard x="0" y="0" defaultStateMachineId="0:7"')
a1 = s.index('    </Artboard>', a0) + len('    </Artboard>')
port = s[a0:a1]
assert 'Walkout Wide' not in s

W, H, S, CX, CY = 1440, 900, 1.2, 720, 520   # Stage pivot: phone (195, 422) lands at (720, 520)
ids = set(re.findall(r'\bid="(0:\d+)"', port))
def remap(m):
    v = m.group(1)
    return f'"5:{v[2:]}"' if v in ids else f'"{v}"'
w = re.sub(r'"(0:\d+)"', remap, port)
w = w.replace('<Artboard x="0" y="0"', f'<Artboard x="500" y="0"', 1)
w = w.replace('width="390" height="844"', f'width="{W}" height="{H}"', 1)
w = w.replace('name="Walkout" id="5:2">', 'name="Walkout Wide" id="5:2">', 1)

def sub1(old, new):
    global w
    assert w.count(old) == 1, (old, w.count(old)); w = w.replace(old, new)
# the flash covers the whole arena
sub1('<Shape x="195" y="422" opacity="0" name="Flash" id="5:20">', f'<Shape x="{W/2:g}" y="{H/2:g}" opacity="0" name="Flash" id="5:20">')
sub1('<Rectangle width="390" height="844" originX="0.5" originY="0.5" name="Path"/>', f'<Rectangle width="{W}" height="{H}" originX="0.5" originY="0.5" name="Path"/>')
# the stage: same tree, scaled into the middle
sub1('<Node x="195" y="422" opacity="0" scaleX="0.88" scaleY="0.88" name="Stage" id="5:21">',
     f'<Node x="{CX}" y="{CY}" opacity="0" scaleX="{0.88*S:g}" scaleY="{0.88*S:g}" name="Stage" id="5:21">')
# the crowd runs the full width: phone x -20..410 -> the arena's edges in stage coordinates
lo, hi = 195 - (CX + 20) / S, 195 + (W - CX + 20) / S
c0 = w.index('name="Crowd" id="5:136">'); c1 = w.index('</Node>', w.index('name="Crowd White"', c0))
crowd = w[c0:c1].replace('<StraightVertex x="-20"', f'<StraightVertex x="{lo:.1f}"').replace('<StraightVertex x="410"', f'<StraightVertex x="{hi:.1f}"')
w = w[:c0] + crowd + w[c1:]
# the floor light spreads with it
sub1('<Shape x="195" y="360" scaleY="0.403" name="Floor Glow">', '<Shape x="195" y="360" scaleX="2.4" scaleY="0.403" name="Floor Glow">')
# the doors' rise is keyed on the stage: phone y 272 -> 422 and scale 0.88 -> 1, in arena units
def rekey(m):
    prop, body = m.group(1), m.group(2)
    if prop == 'y':
        body = re.sub(r'value="([-\d.]+)"', lambda v: f'value="{CY + (float(v.group(1)) - 422) * S:g}"', body)
    elif prop in ('scaleX', 'scaleY'):
        body = re.sub(r'value="([-\d.]+)"', lambda v: f'value="{float(v.group(1)) * S:g}"', body)
    return f'<KeyedProperty property="{prop}">{body}</KeyedProperty>'
def stage_tracks(m):
    return re.sub(r'<KeyedProperty property="(\w+)">(.*?)</KeyedProperty>', rekey, m.group(0), flags=re.S)
w, n = re.subn(r'<KeyedObject objectId="5:21">.*?</KeyedObject>', stage_tracks, w, flags=re.S)
assert n == 9, n
w = w.replace('    <Artboard x="500"', '\n    <!-- Desktop: the same stage, scaled 1.2 into a landscape arena. Built by\n         scratchpad tools/wide.py from the phone artboard; re-derive it rather than hand-edit\n         both when the phone stage changes. -->\n    <Artboard x="500"', 1)
s = s[:a1] + '\n' + w + s[a1:]
open(p, 'w').write(s)
print('ok', len(ids), 'ids', f'crowd x {lo:.1f}..{hi:.1f}')
