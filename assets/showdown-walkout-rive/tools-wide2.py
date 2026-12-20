"""Second pass on "Walkout Wide": the corner glows spread to the sides, and a fainter outer pair of
spotlights hangs over the outer crowd, keyed off the inner pair's opacity at 60% (the opponent's
side has a hidden and a shown spotlight, so it gets an outer copy of each)."""
import re, sys
p = sys.argv[1]
s = open(p).read()
w0 = s.index('name="Walkout Wide" id="5:2">')
w1 = s.index('    </Artboard>', w0)
w = s[w0:w1]
assert 'Beam Blue Outer' not in w
def sub1(old, new):
    global w
    assert w.count(old) == 1, (old[:60], w.count(old)); w = w.replace(old, new)
sub1('<Shape x="85" y="340" scaleY="1.149" opacity="0.3" name="Glow Blue" id="5:133">',
     '<Shape x="-30" y="340" scaleX="2.1" scaleY="1.3" opacity="0.3" name="Glow Blue" id="5:133">')
sub1('<Node x="305" y="340" opacity="0.2" name="Glow Red" id="5:134">',
     '<Node x="420" y="340" scaleX="2.1" scaleY="1.13" opacity="0.2" name="Glow Red" id="5:134">')
# outer spotlights: copies of the inner beams, further out and wider
def beam(oid, new_id, name, x, rot):
    m = re.search(r'<Shape x="[-\d.]+" y="-70" rotation="[-\d.]+" opacity="[\d.]+" name="[^"]+" id="%s">.*?</Shape>' % oid, w, re.S)
    b = m.group(0)
    b = re.sub(r'^<Shape x="[-\d.]+" y="-70" rotation="[-\d.]+"', f'<Shape x="{x}" y="-90" rotation="{rot}"', b)
    b = b.replace(f'id="{oid}"', f'id="{new_id}"', 1).replace(re.search(r'name="[^"]+" id', b).group(0), f'name="{name}" id', 1)
    return m.group(0), b
for oid, nid, name, x, rot in (('5:131', '5:137', 'Beam Blue Outer', -170, -0.52),
                               ('5:132', '5:138', 'Beam Them Hidden Outer', 560, 0.52),
                               ('5:152', '5:139', 'Beam Them Shown Outer', 560, 0.52)):
    orig, copy = beam(oid, nid, name, x, rot)
    w = w.replace(orig, orig + '\n                    ' + copy, 1)
    # the copy follows the inner beam's opacity, at 60%, in every beat
    def add(m):
        track = m.group(0).replace(f'objectId="{oid}"', f'objectId="{nid}"', 1)
        track = re.sub(r'value="([\d.]+)"', lambda v: f'value="{float(v.group(1)) * 0.6:.3g}"', track)
        return m.group(0) + '\n            ' + track
    w, n = re.subn(r'<KeyedObject objectId="%s">.*?</KeyedObject>' % oid, add, w, flags=re.S)
    assert n == 9, (oid, n)
s = s[:w0] + w + s[w1:]
open(p, 'w').write(s)
print('ok')
