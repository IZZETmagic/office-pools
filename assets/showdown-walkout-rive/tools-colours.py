"""One-off (2026-12-20, Ryan): no red/blue corners, and no skull.

Run on walkout.rml with the `Walkout Wide` stage REMOVED; re-derive the wide stage afterwards with
tools-wide.py then tools-wide2.py.

1. Colour: every red or blue in the phone stage is bound to the Walkout view model, which the host
   fills with each member's own colour, resolved for the pair by `duelColourIndices`. The opponent's
   side is the app's slate neutral until the hit: their colour identifies them as surely as their
   name, so it arrives with the name, under the flash.
2. Wording: "In the blue corner" / "And in the red corner…" become "In this corner" / "And in this
   corner…"; the plates say "You" and "Opponent".
3. The skull: the waiting silhouette was vector shapes, and Rive fades each shape on its own, so
   mid-fade its eyes, nose and mouth showed through. It is one flat picture now.
"""
import re
import sys

p = sys.argv[1]
s = open(p).read()
assert 'Walkout Wide' not in s, 'remove the wide stage first'
assert 'youDisc' not in s, 'already applied'

VM = '0:300'
NEUTRAL = '8B97B8'  # --sp-slate on a dark ground: the colour a hidden opponent already wears in the app

colours = [  # (id, name, default ARGB) — defaults are v1's look, for the preview only
    ('0:370', 'youDisc', 'FF41A6FA'), ('0:371', 'youDiscLight', 'FF9FD3FF'), ('0:372', 'youRing', 'FF3B6EFF'),
    ('0:373', 'youHalo', '8C3B6EFF'), ('0:374', 'youWash', '8C3B6EFF'), ('0:375', 'youWashClear', '003B6EFF'),
    ('0:376', 'youBeam', '80AAC3FF'), ('0:377', 'youLabel', 'FF7395FF'),
    ('0:380', 'themDisc', 'FFEA7CB4'), ('0:381', 'themDiscLight', 'FFF7B5D6'), ('0:382', 'themRing', 'FFEF4444'),
    ('0:383', 'themHalo', '99EF4444'), ('0:384', 'themWash', '8CEF4444'), ('0:385', 'themWashClear', '00EF4444'),
    ('0:386', 'themBeam', '80FFAAAA'), ('0:387', 'themLabel', 'FFF47575'),
]
cid = {n: i for i, n, _ in colours}

a0 = s.index('name="Walkout" id="0:2">')
sm = s.index('<StateMachine name="Walkout Machine" id="0:7">', a0)
end = s.index('    </Artboard>', a0)
scene, machine_and_anims = s[a0:sm], s[sm:end]


def block(text, start_pat):
    """The element starting at `start_pat` through its matching close tag (same tag name)."""
    i = text.index(start_pat)
    tag = re.match(r'<(\w+)', text[i:]).group(1)
    depth, j = 0, i
    for m in re.finditer(r'<(/?)%s\b[^>]*?(/?)>' % tag, text[i:]):
        if m.group(2):
            if depth == 0:
                return i, i + m.end()
            continue
        depth += -1 if m.group(1) else 1
        if depth == 0:
            return i, i + m.end()
    raise ValueError(start_pat)


def bind_in(text, start_pat, mapping, key_for):
    """Within one element, bind each colour in `mapping` (hex → property) to the view model."""
    i, j = block(text, start_pat)
    part = text[i:j]
    for hexv, prop in mapping.items():
        def one(m):
            tag, attrs = m.group(1), m.group(2)
            key = key_for[tag]
            return f'<{tag}{attrs}><DataBindContext sourcePathIds="{VM}-{cid[prop]}" propertyKey="{key}"/></{tag}>'
        part, n = re.subn(r'<(SolidColor|GradientStop)( [^>]*colorValue="%s"[^>]*?)\s*/>' % hexv, one, part)
        assert n >= 1, (start_pat, hexv)
    return text[:i] + part + text[j:]


KEYS = {'SolidColor': 37, 'GradientStop': 38}

# ---- your side, bound -------------------------------------------------------
scene = bind_in(scene, '<Shape y="11.8" name="You Disc">',
                {'8C3B6EFF': 'youHalo', 'FF9FD3FF': 'youDiscLight', 'FF41A6FA': 'youDisc', 'FF3B6EFF': 'youRing'}, KEYS)
scene = bind_in(scene, '<Shape x="85" y="340"', {'8C3B6EFF': 'youWash', '003B6EFF': 'youWashClear'}, KEYS)
scene = bind_in(scene, '<Shape x="80" y="-70"', {'80AAC3FF': 'youBeam', '003B6EFF': 'youWashClear'}, KEYS)
scene = bind_in(scene, '<Text x="24" y="424" width="342" sizingValue="autoHeight" alignValue="left" name="Blue Label">',
                {'FF7395FF': 'youLabel'}, KEYS)
scene = bind_in(scene, '<Text x="12" y="293"', {'FF7395FF': 'youLabel'}, KEYS)

# ---- their side once revealed, bound ---------------------------------------
scene = bind_in(scene, '<Shape y="11.8" name="Them Disc">',
                {'99EF4444': 'themHalo', 'FFF7B5D6': 'themDiscLight', 'FFEA7CB4': 'themDisc', 'FFEF4444': 'themRing'}, KEYS)
scene = bind_in(scene, '<Shape name="Name Glow">', {'80EF4444': 'themBeam'}, KEYS)
scene = bind_in(scene, '<Shape x="195" y="487" name="Bar">', {'FFEA7CB4': 'themDisc'}, KEYS)
scene = bind_in(scene, '<Text x="210" y="293"', {'FFF47575': 'themLabel'}, KEYS)

# ---- their side while hidden: neutral ---------------------------------------
def recolour(text, start_pat, pairs):
    i, j = block(text, start_pat)
    part = text[i:j]
    for old, new in pairs:
        assert f'colorValue="{old}"' in part, (start_pat, old)
        part = part.replace(f'colorValue="{old}"', f'colorValue="{new}"')
    return text[:i] + part + text[j:]

scene = recolour(scene, '<Shape y="-6" name="Silhouette Rim">', [('CCEF4444', 'CC' + NEUTRAL)])
scene = recolour(scene, '<Shape y="83.5" scaleY="0.185" name="Silhouette Floor">',
                 [('73EF4444', '73' + NEUTRAL), ('00EF4444', '00' + NEUTRAL)])
scene = recolour(scene, '<Text x="24" y="424" width="342" sizingValue="autoHeight" alignValue="right" name="Red Label">',
                 [('FFF47575', 'FF' + NEUTRAL)])
scene = recolour(scene, '<Shape x="338" y="581" name="Tick 1" id="0:65">', [('FFF47575', 'FFFFFFFF')])

# The red glow and spotlight: a neutral one while hidden, a twin in their colour from the hit
gi, gj = block(scene, '<Shape scaleY="1.149" name="Glow Red Shape">')
glow = scene[gi:gj]
neutral_glow = (glow.replace('<Shape scaleY="1.149" name="Glow Red Shape">',
                             '<Shape scaleY="1.149" name="Glow Them Hidden" id="0:150">')
                .replace('colorValue="8CEF4444"', f'colorValue="8C{NEUTRAL}"')
                .replace('colorValue="00EF4444"', f'colorValue="00{NEUTRAL}"'))
shown_glow = glow.replace('<Shape scaleY="1.149" name="Glow Red Shape">',
                          '<Shape scaleY="1.149" opacity="0" name="Glow Them Shown" id="0:151">')
shown_glow = bind_in(shown_glow, '<Shape scaleY', {'8CEF4444': 'themWash', '00EF4444': 'themWashClear'}, KEYS)
scene = scene[:gi] + shown_glow + '\n                            ' + neutral_glow + scene[gj:]

bi, bj = block(scene, '<Shape x="310" y="-70"')
beam = scene[bi:bj]
neutral_beam = beam.replace('colorValue="80FFAAAA"', f'colorValue="80{NEUTRAL}"').replace(
    'colorValue="00EF4444"', f'colorValue="00{NEUTRAL}"')
shown_beam = re.sub(r'opacity="[\d.]+" name="Beam Red" id="0:132"', 'opacity="0" name="Beam Them Shown" id="0:152"', beam)
shown_beam = bind_in(shown_beam, '<Shape x="310"', {'80FFAAAA': 'themBeam', '00EF4444': 'themWashClear'}, KEYS)
scene = scene[:bi] + neutral_beam + '\n                    ' + shown_beam + scene[bj:]

# ---- wording -----------------------------------------------------------------
for old, new in (('text="IN THE BLUE CORNER"', 'text="IN THIS CORNER"'),
                 ('text="AND IN THE RED CORNER…"', 'text="AND IN THIS CORNER…"'),
                 ('text="BLUE CORNER · YOU"', 'text="YOU"'),
                 ('text="RED CORNER"', 'text="OPPONENT"')):
    assert scene.count(old) == 1, old
    scene = scene.replace(old, new)

# ---- the silhouette: one flat picture -----------------------------------------
old = re.search(r'<NestedArtboard artboardId="3:1"[^>]*name="Silhouette Art"/>', scene).group(0)
# v1's nested face filled 214 pt (460.8 of a 512 artboard at 0.4644); the picture is the full 768 square
scene = scene.replace(old, f'<Image assetId="0:362" scaleX="{214 / 768:.6f}" scaleY="{214 / 768:.6f}" name="Silhouette Art"/>')

# ---- the beats: hidden/shown twins cut over at the hit, under the flash ---------
HIT_BEATS = {'Hit', 'Faceoff', 'Hold'}
def per_beat(m):
    anim, name = m.group(0), m.group(1)
    shown = name in HIT_BEATS
    # the neutral spotlight goes dark from the hit; its twin takes over its keys
    k = re.search(r'<KeyedObject objectId="0:132">.*?</KeyedObject>', anim, re.S)
    red = k.group(0)
    twin = red.replace('objectId="0:132"', 'objectId="0:152"')
    off = lambda oid: (f'<KeyedObject objectId="{oid}">\n                <KeyedProperty property="opacity">\n'
                       f'                    <KeyFrameDouble value="0" frame="0" interpolationType="hold"/>\n'
                       f'                </KeyedProperty>\n            </KeyedObject>')
    on = lambda oid: off(oid).replace('value="0"', 'value="1"')
    if shown:
        anim = anim.replace(red, off('0:132') + '\n            ' + twin)
        extra = on('0:151') + '\n            ' + off('0:150')
    else:
        anim = anim.replace(red, red + '\n            ' + off('0:152'))
        extra = off('0:151') + '\n            ' + on('0:150')
    # the ticks: "said" in white rather than red
    anim = anim.replace('<KeyFrameColor value="FFF47575"', '<KeyFrameColor value="FFFFFFFF"')
    return anim.replace('</LinearAnimation>', '    ' + extra + '\n        </LinearAnimation>')
machine_and_anims, n = re.subn(r'<LinearAnimation duration="\d+" name="([^"]+)" id="0:6\d\d">.*?</LinearAnimation>',
                               per_beat, machine_and_anims, flags=re.S)
assert n == 9, n
assert 'F47575' not in machine_and_anims

s = s[:a0] + scene + machine_and_anims + s[end:]

# ---- the view model, the picture ------------------------------------------------
vm_anchor = '            <ViewModelInstanceTrigger viewModelPropertyId="0:340"/>'
assert s.count(vm_anchor) == 1
s = s.replace(vm_anchor, ''.join(
    f'            <ViewModelInstanceColor propertyValue="{d}" viewModelPropertyId="{i}"/>\n' for i, _, d in colours) + vm_anchor)
prop_anchor = '        <ViewModelPropertyTrigger name="skip" id="0:340"/>'
assert s.count(prop_anchor) == 1
s = s.replace(prop_anchor, ''.join(
    f'        <ViewModelPropertyColor name="{n}" id="{i}"/>\n' for i, n, _ in colours) + prop_anchor)
img_anchor = '    <ImageAsset file="images/example-them.png" name="Example Them" id="0:361"/>'
assert s.count(img_anchor) == 1
s = s.replace(img_anchor, img_anchor + '\n    <!-- The opponent before the hit: one flat picture, so it fades as one -->\n'
              '    <ImageAsset file="images/silhouette.png" name="Silhouette" id="0:362"/>')
s = s.replace('    <ComponentAsset artboardId="3:1" name="Avatar_silhouette"/>\n', '')
open(p, 'w').write(s)
print('ok')
