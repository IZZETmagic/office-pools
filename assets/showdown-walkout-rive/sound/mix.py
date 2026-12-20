#!/usr/bin/env python3
"""Build the walk-out sound track: one ffmpeg graph from a cue sheet.

Times are in seconds of the video (= Rive frame / 60). Each cue is
(name, file, file_start, file_dur, at, gain_db, fade_in, fade_out).
'pre' cues are hard-cut at the breath (7.40 s); 'post' cues start at the hit.
"""
import subprocess, sys, os
MUTE = set(filter(None, os.environ.get("MUTE", "").split(",")))

SRC = "/private/tmp/claude-501/s/187404540184/scratchpad/sfx-dl"
PROC = "/private/tmp/claude-501/s/187404540184/scratchpad/sfx-proc"   # booms with added harmonics (phone speakers)
OUT = sys.argv[1] if len(sys.argv) > 1 else "track.wav"
TOTAL = 12.033
BREATH = 7.40          # frame 444: everything stops
HIT = 7.80             # frame 468: white flash

L1, L2, L3 = 1.70, 3.60, 5.50   # frames 102, 216, 330
VS_LAND = 8.84                   # VS slam reaches full size (~frame 530)

pre, post = [], []
def cue(bus, name, f, ss, dur, at, gain, fin=0.0, fout=0.0, expr=None):
    if name in MUTE: return
    bus.append(dict(name=name, f=f, ss=ss, dur=dur, at=at, gain=gain, fin=fin, fout=fout, expr=expr))

# --- 0 Doors: crowd bed comes up, soft boom as the arena opens
cue(pre, "bed_open", "crowd_bed", 0.0, BREATH, 0.0, 0.0, fin=0.7,
    expr=f"if(lt(t,{L1}),1,1+0.6*min((t-{L1})/({BREATH}-{L1}),1))")   # swells through the red corner
cue(pre, "boom_doors", "low_boom", 0.0, 3.4, 0.0, -12)

# --- 1 Blue corner (frame 42): your spotlight clunks on
cue(pre, "switch_blue", "switch", 0.0, 3.5, 0.70 - 0.12, -7)

# --- 2-4 Red corner: red light on, a boom under each line, buzz, riser,
#     and a heartbeat that speeds up (63 -> 95 -> 126 bpm)
cue(pre, "switch_red", "switch", 0.0, 3.5, L1 - 0.12, -9)
for i, (t, g) in enumerate([(L1, -9), (L2, -4), (L3, 0)]):
    cue(pre, f"boom_line{i+1}", "low_boom", 0.0, 3.4, t - 0.05, g)
cue(pre, "neon", "neon", 0.0, BREATH - L1, L1, -9, fin=0.15)
cue(pre, "riser", "riser", 3.85, BREATH - L1, L1, -5, fin=0.8)   # its own hard stop lands on 7.40
beats = [(2.65, -5), (4.233, -3), (4.867, -3), (5.975, -1), (6.45, 0), (6.925, 1)]
for i, (t, g) in enumerate(beats):
    cue(pre, f"heart{i+1}", "heartbeat", 0.03, 0.59, t - 0.11, g, fout=0.04)

# --- 5 Breath (7.40-7.80): silence. 6 Hit (frame 468): boom, spotlight, crowd
cue(post, "hit", "heavy_hit", 0.0, 5.3, HIT - 0.01, +1)
cue(post, "switch_hit", "switch", 0.10, 3.4, HIT, -4)
cue(post, "cheer", "crowd_cheer", 4.0, TOTAL - HIT, HIT, +9, fin=0.05,
    expr="if(lt(t,8.6),1,max(0.35,1-0.65*(t-8.6)/0.25))")   # settles for the bell
cue(post, "bed_after", "crowd_bed", 20.0, TOTAL - HIT, HIT, 0.0, fin=0.3)

# --- 7 Face-off (frame 510): avatars swing to their corners, VS slams, bell
cue(post, "whoosh", "whoosh", 0.0, 0.99, 8.50 + 0.15 - 0.47, -8)
cue(post, "boom_vs", "low_boom", 0.0, 3.4, VS_LAND - 0.05, -9)
cue(post, "bell", "bell", 0.0, 2.6, VS_LAND - 0.01, +5, fout=0.8)

# Bus-level envelopes (ffmpeg volume expressions, t = output time)
# pre: bed swells through the red corner; whole bus hard-cuts at the breath.
PRE_CUT = f"if(lt(t,{BREATH}-0.012),1,max(0,({BREATH}-t)/0.012))"
# post: cheer settles from 9.8 s, everything fades out over the last 1.6 s.
POST_FADE = f"if(lt(t,{TOTAL}-1.6),1,max(0,({TOTAL}-t)/1.6))"

def graph():
    inputs, chains, labels = [], [], {"pre": [], "post": []}
    files = sorted({c["f"] for c in pre + post})
    for f in files:
        p = f"{PROC}/{f}.wav"
        inputs += ["-i", p if os.path.exists(p) else f"{SRC}/{f}.mp3"]
    idx = {f: i for i, f in enumerate(files)}
    # split each file into as many copies as cues use it
    uses = {f: [c for c in pre + post if c["f"] == f] for f in files}
    for f, cs in uses.items():
        outs = "".join(f"[{f}_{k}]" for k in range(len(cs)))
        chains.append(f"[{idx[f]}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,asplit={len(cs)}{outs}")
    counter = {f: 0 for f in files}
    for bus_name, bus in (("pre", pre), ("post", post)):
        for c in bus:
            k = counter[c["f"]]; counter[c["f"]] += 1
            parts = [f"atrim=start={c['ss']}:duration={c['dur']}", "asetpts=PTS-STARTPTS"]
            if c["fin"]:
                parts.append(f"afade=t=in:st=0:d={c['fin']}")
            if c["fout"]:
                parts.append(f"afade=t=out:st={max(c['dur']-c['fout'],0)}:d={c['fout']}")
            parts.append(f"volume={c['gain']}dB")
            ms = int(round(max(c["at"], 0) * 1000))
            parts.append(f"adelay={ms}:all=1")
            if c["expr"]:
                parts.append(f"volume='{c['expr']}':eval=frame")
            parts.append(f"apad=whole_dur={TOTAL}")
            lab = f"c_{c['name']}"
            chains.append(f"[{c['f']}_{k}]" + ",".join(parts) + f"[{lab}]")
            labels[bus_name].append(lab)
    # the crowd bed alone gets the swell; then each bus is mixed
    pre_in = "".join(f"[{l}]" for l in labels["pre"])
    post_in = "".join(f"[{l}]" for l in labels["post"])
    chains.append(f"{pre_in}amix=inputs={len(labels['pre'])}:normalize=0:duration=longest,"
                  f"volume='{PRE_CUT}':eval=frame,atrim=duration={TOTAL}[pre]")
    chains.append(f"{post_in}amix=inputs={len(labels['post'])}:normalize=0:duration=longest,"
                  f"volume='{POST_FADE}':eval=frame,atrim=duration={TOTAL}[post]")
    chains.append(f"[pre][post]amix=inputs=2:normalize=0:duration=longest,"
                  f"alimiter=limit=0.79:attack=2:release=60:level=0,atrim=duration={TOTAL}[out]")
    return inputs, ";\n".join(chains)

inputs, fg = graph()
open(OUT + ".graph.txt", "w").write(fg)
cmd = ["ffmpeg", "-v", "error", "-y", *inputs, "-/filter_complex", OUT + ".graph.txt",
       "-map", "[out]", "-ar", "48000", "-c:a", "pcm_s16le", OUT]
subprocess.run(cmd, check=True)
print("wrote", OUT)
