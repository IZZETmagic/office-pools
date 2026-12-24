# Showdown walk-out: "Fight Night" (Rive)

The walk-out from `drafts/2026-12-16_showdown_walkout_review/review.md`, built as a Rive file with the
Rive CLI. The website plays it (`app/pools/[pool_id]/ShowdownWalkoutRive.tsx`); the app will play it in
the 1.4.0 build.

- `walkout.rml`: the scene, the view model, the beats and the state machine. Two stages:
  - `Walkout` (390 x 844): the phone.
  - `Walkout Wide` (1440 x 900): desktop and any landscape window. Ryan, 2026-12-19: "the same, just use
    the space better". It is the phone stage, unchanged and scaled 1.2, in the middle of an arena whose crowd,
    floor light, corner glows and flash run the full width, plus a fainter outer pair of spotlights. Ids are
    the phone's with a `5:` prefix. It was generated from the phone stage by `tools-wide.py` then `tools-wide2.py`
    (beside this file): to re-derive it after a phone-stage change, delete the `Walkout Wide` artboard and run
    both on `walkout.rml`, rather than editing both stages by hand.
    The website picks it when the window is at least 1.2 times as wide as it is tall; it covers the window
    up to 2:1, and is letterboxed past that.
- `images/`: the example faces (Priya, Sarah) the preview shows. Members' own faces replace them at play time.
- `avatars/silhouette.rml`: the red corner's shape during the lines. `you.rml` / `them.rml` are v1's vector
  faces, kept for reference and excluded from the build (`rive.yaml`).
- `fonts/`: the app's own faces (Nunito, Geist Mono), both under the SIL Open Font License.

## The contract with the website and the app

**View model `Walkout`.** The host makes a NEW instance, fills every property, binds it, then plays.
Binding after the first frame would flash the example names at a real member.

| Property | Type | Who sets it |
|---|---|---|
| `matchweekCaps`, `matchweekTitle`, `youName`, `youLine`, `line1`–`line3`, `themNameCaps`, `themSub`, `themName`, `youRecord`, `youPoints`, `youStanding`, `themRecord`, `themPoints`, `themStanding` | string | host: `lib/league/walkoutCard.ts` (the lines come from `/api/pools/:id/walkout`) |
| `youAvatar`, `themAvatar` | image | host: a **768 x 768 PNG**, transparent ground (`lib/avatar/walkoutAvatar.ts`) |
| `youDisc`, `youDiscLight`, `youRing`, `youHalo`, `youWash`, `youWashClear`, `youBeam`, `youLabel` and the same eight `them*` | colour | host: `lib/league/walkoutColours.ts` — each member's picked colour, the pair resolved by `duelColourIndices` |
| `skip` | trigger | host: cut to the face-off |
| `cueBlue`, `cueLine`, `cueHit`, `cueFaceoff`, `cueHold` | trigger | the file, as each beat starts: haptics in the app, the end card at `cueHold` |

⚠ **The image size is a contract.** A Rive `Image` takes its size from the picture; the file scales the
avatars by 236 / 768 (`You Art`, `Them Art`). A test holds the two together.

⚠⚠ **No red or blue corners** (Ryan, 2026-12-20). Each side is its member's own colour. The opponent's side is
the app's slate (`#8B97B8`) until the hit: their colour identifies them as surely as their name, so the file
cuts to the `them*` colours under the hit's flash (the hidden and shown glow and spotlight twins). The
wording is "In this corner" / "And in this corner…", and the plates say "You" and "Opponent".
`walkoutColours.test.ts` checks that nothing on the waiting side is bound to a `them*` colour.

⚠ **The silhouette is a picture** (`images/silhouette.png`), not vector shapes: Rive fades each shape on its own,
and mid-fade the vector silhouette's eyes, nose and mouth showed through as a skull. `tools-colours.py` made
these changes to the phone stage; the wide stage was then re-derived.

⚠ **Rename nothing on one side only.** `walkoutCard.test.ts` checks the string properties against this file.

## The beats

One `LinearAnimation` per beat, chained by exit time, each keyed in full at its frame 0 so `skip` can cut
into the face-off from anywhere before it (frames are v1's, at 60 fps):

| Beat | Frames | Fires |
|---|---|---|
| Doors | 0–42 | |
| Blue Corner | 42–102 | `cueBlue` |
| Line 1 / 2 / 3 | 102–216 / 216–330 / 330–444 | `cueLine` |
| Breath | 444–468 | |
| Hit | 468–510 | `cueHit` |
| Faceoff | 510–576 | `cueFaceoff` (and where `skip` lands) |
| Hold | 576–660 | `cueHold` |

Names shrink to fit their plates (`fitFontSize`); the host also cuts them at 28 characters.

## Preview, check, publish

```bash
rive . --verify                              # build check
rive inspect . --summary                     # bind paths, the machine
rive . --data=youName="Someone Else"         # live preview window with other data
```

Headless frames (2x) for a video:

```bash
{ echo "fit contain"; echo "viewport 780x1688"
  for i in $(seq 0 330); do [ $i -gt 0 ] && echo "advance 2"; printf 'screenshot out/f%04d.png\n' $i; done
  echo quit; } | rive . --commands
ffmpeg -framerate 30 -i out/f%04d.png -c:v libx264 -crf 18 -pix_fmt yuv420p walkout.mp4
```

`data skip=1` in a command stream fires the skip mid-run.

**Shipping it** needs a signed-in `rive login` (Ryan approves it) on the paid SportPool workspace. On the
Free plan the file opens with ~11 s of Rive splash, and the publish prints a `watermarked:` line: never ship
a build that printed one. The first announcer line should come about 4 s after pressing Reveal.

```bash
rive . --publish                             # writes build/showdown-walkout.riv
cp build/showdown-walkout.riv ../../public/showdown/walkout-v2.riv
```

A new cut of the file gets a new name (`walkout-v3.riv`) and `WALKOUT_RIV_URL` moves with it, so no
browser plays a cached old file against new code.

## Gotcha

Opacity on a group fades each shape on its own, so a half-faded vector shape shows its overlapping
pieces. "You" is dimmed during the lines by a dark veil drawn over it (`You Shade`), not by fading.

## Sound (preview video only, 2026-12-19)

`sound/mix.py` is the cue sheet: every sound, its start in the video (Rive frame / 60) and its level.
It builds one stereo WAV with ffmpeg; `sound/check.sh` prints loudness every 0.2 s.
The Rive file itself has no audio.

- **Source:** Epidemic Sound via the Higgsfield connector (`search_sound_effects` → `download_sound_effect`).
  ⚠ Their terms: **one download covers one track in one video.** A new delivered version (even a louder
  mix) needs fresh downloads, so the MP3s are NOT kept in the repo. Whether the licence covers
  **in-app** use is unverified — check before shipping any of these sounds.
- **Phone speakers:** the boom and the heartbeat are ~30 Hz, which a phone can't play. `mix.py`
  reads harmonic-boosted copies from `sfx-proc/` (lowpass 250 → +30 dB → tanh soft clip → highpass
  170 → mixed back at −3 dB for the boom, −6 dB for the heartbeat).
- **Hard rules in the mix:** everything before the hit is on the `pre` bus, which is cut to digital
  silence at 7.40 s (the breath); the hit is at 7.80 s. The final file delays the track 25 ms so the
  hit lands on the first frame of the flash (the video samples every 33 ms).
- **Mux:** `ffmpeg -i walkout-v1.mp4 -i track-v2.wav -filter_complex "[1:a]adelay=25:all=1,atrim=duration=12.033[a]" -map 0:v:0 -map "[a]" -c:v copy -c:a aac -b:a 192k out.mp4`
