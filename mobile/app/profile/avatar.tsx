import { HugeiconsIcon } from '@hugeicons/react-native';
import {
  BackgroundIcon,
  HatIcon,
  Relieved02Icon,
  ScissorIcon,
} from '@hugeicons-pro/core-solid-rounded';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  View,
  Text as RNText,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';

import { Icon, Pressable } from '@/components/ui';
import { composeAvatar, headOnly, PALETTE, type AvatarConfig } from '@/lib/avatar/compose';
import { GlassesIcon, HeadIcon, MoustacheIcon } from '@/lib/avatar/stepIcons';
import {
  isStoredAvatarBuild,
  ownedSource,
  pickableKeys,
  readStoredAvatarBuild,
  toAvatarConfig,
  toStoredAvatarBuild,
  type AvatarAccess,
  type GateableSlot,
  type StoredAvatarBuild,
} from '@/lib/avatar/storedConfig';
import {
  AVATAR_COLOUR_NAMES,
  avatarBackgroundFor,
  avatarIndexFor,
  GROUND_INK_DARK,
  inkOn,
  isAvatarColourName,
} from '@/lib/avatarGradient';
import { useAuth } from '@/lib/auth';
import { hapticFailure, hapticPress, hapticSelection, hapticSuccess } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';
import { useAvatarAccess } from '@/lib/useAvatarAccess';
import { useAvatarAssets } from '@/lib/useAvatarAssets';
import { invalidateMyAvatar } from '@/lib/useMyAvatar';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

// =============================================================
// The avatar editor
// =============================================================
// Ryan's layout, verbatim: "the card expands to fill the entire top quarter of the screen edge to
// edge on the top left and right sides. the avatar section is frozen there and the bottom part
// will also be 'edge to edge' (no cards) ... split into 3 part. top is the avatar card expanded
// edge to edge ... then a strip for selecting the different customization groups. then the bottom
// section will be where the user selects the assets"
//
// ⭐⭐ THIS COMPOSES LOCALLY, unlike the card on the profile screen. An editor previews on every
// tap and /api/avatar/me measured 284–476ms warm before phone latency; composing here is 0.8ms.
// That is the whole reason `mobile/lib/avatar/compose.ts` exists as a guarded verbatim copy —
// see its banner, and `lib/design/__tests__/avatarMirror.guard.test.ts`.
//
// ⚠ Display = server, editing = local. The card still uses the endpoint so that merely viewing a
// profile never pulls the 169 KB bundle; only this screen, which needs the art anyway, takes it.
// =============================================================

const STEPS = [
  { key: 'skin', label: 'Skin tone', icon: HeadIcon, size: 26 },
  { key: 'eyes', label: 'Eyes', icon: Relieved02Icon, size: 26 },
  { key: 'hair', label: 'Hair', icon: ScissorIcon, size: 26 },
  { key: 'eyewear', label: 'Glasses', icon: GlassesIcon, size: 34 },
  { key: 'facialhair', label: 'Facial hair', icon: MoustacheIcon, size: 34 },
  { key: 'wearables', label: 'Shirt', icon: HatIcon, size: 26 },
  { key: 'colour', label: 'Colour', icon: BackgroundIcon, size: 26 },
] as const;
type Step = (typeof STEPS)[number]['key'];

/**
 * ⚠ THE SENTINEL, mirrored from the web builder. A tile's head is composed on a colour nothing
 * ships and that path is then deleted, leaving the preview transparent so the TILE supplies the
 * background. Composing on a real colour would put an opaque square over the selected tint.
 * The colour is deliberately hideous: if the strip ever stops matching, tiles turn MAGENTA rather
 * than quietly reverting to a square.
 */
/**
 * ⭐ The two metals offered, gold then silver — Ryan on the web build: "one for gold and one for
 * silver and show both".
 *
 * ⚠ `PALETTE.metal` has six. The other four are reachable in the admin builder and are
 * deliberately not offered here: this surface is the member's, and two is the decision they
 * actually make.
 */
const METALS = [PALETTE.metal[0], PALETTE.metal[1]] as const;

/** "Gift" on a tile this member was given (migration 183). Nothing for anyone else. */
const giftTag = (slot: GateableSlot, access: AvatarAccess) => (key: string | null) =>
  ownedSource(slot, key, access) === 'gift' ? 'Gift' : null;

const HEAD_GROUND = '#FF00FF';
const HEAD_CANVAS = /<path[^>]*fill="rgb\(255,0,255\)"[^>]*\/?>/;
/** ⚠ Reaches OUTSIDE the 2048 canvas, which is why the tile carries the same colour behind it. */
const HEAD_CROP = '-63 -55 2166 2166';

/** ⚠ A STARTING FACE, not the admin default: no SP chest mark, no beard fade. */
const STARTING_BUILD: StoredAvatarBuild = {
  base: 'base-neck-100',
  skin: '#F5C9A6',
  hair: 'm03-quiff',
  hairColour: '#4A3B32',
  facialHair: null,
  glasses: null,
  earrings: null,
  garment: null,
  expression: 'x-happy',
  eyes: null,
  mouth: null,
  eyeColour: '#5B3A1E',
  mouthColour: '#B67A70',
  shirt: '#3B6EFF',
};

export default function AvatarEditorScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const { user } = useAuth();
  const { assets, error: assetsError } = useAvatarAssets();
  // ⚠ The grids wait for this as they wait for the art — without the gated list a gated asset
  // and a free one look identical (migration 183).
  const { access, error: accessError } = useAvatarAccess(!!user);

  const [userId, setUserId] = useState<string | null>(null);
  const [storedRaw, setStoredRaw] = useState<unknown>(null);
  const [colour, setColour] = useState<string | null>(null);
  const [build, setBuild] = useState<StoredAvatarBuild | null>(null);
  const [step, setStep] = useState<Step>('skin');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // ⚠ Read straight from Supabase rather than through `useHomeData`, which carries no avatar
  // columns. The phone talks to the production database directly, and migration 147 is applied
  // there, so this works even while the API half of the feature is only on dev.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('users')
        .select('user_id, avatar_colour, avatar_build')
        .eq('auth_user_id', user.id)
        .single();
      if (cancelled) return;
      // ⚠ The error is not discarded — a swallowed 400 would look exactly like "no avatar yet"
      // and quietly start this member from scratch over the top of a face they already built.
      if (error) console.warn('[avatar editor] could not read the profile:', error.message);
      setUserId(data?.user_id ?? null);
      setColour(data?.avatar_colour ?? null);
      setStoredRaw(data?.avatar_build ?? null);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  // ⚠ The TOLERANT reader, and it needs the art: it drops anything this bundle cannot draw rather
  // than throwing. Until the assets land there is nothing to resolve against, so this stays null.
  const stored = useMemo(
    () => (assets && storedRaw ? readStoredAvatarBuild(storedRaw, assets) : null),
    [assets, storedRaw],
  );
  const current = build ?? stored ?? STARTING_BUILD;

  const ground = avatarBackgroundFor(avatarIndexFor(userId ?? '', colour));

  const cfg: AvatarConfig = useMemo(
    () => ({ ...current, background: ground, mark: false }),
    [current, ground],
  );

  const preview = useMemo(
    () => (assets ? composeAvatar(cfg, assets) : ''),
    [assets, cfg],
  );

  const set = useCallback(
    <K extends keyof StoredAvatarBuild>(k: K, v: StoredAvatarBuild[K]) => {
      setBuild((b) => ({ ...(b ?? stored ?? STARTING_BUILD), [k]: v }));
    },
    [stored],
  );

  async function save() {
    if (!userId) return;
    setSaving(true);
    const payload = toStoredAvatarBuild({ ...current, background: ground, mark: false });
    // ⚠ The STRICT guard before it leaves. The column's CHECK is shape-only by design (147), so
    // this is the only thing between a malformed config and a member whose own profile cannot
    // render. It also enforces that `facialHairColour` is absent rather than null — unset means
    // "follow the hair, lifted", and writing it as a copy renders every beard 12 per channel off.
    if (!isStoredAvatarBuild(payload)) {
      setSaving(false);
      hapticFailure();
      console.warn('[avatar editor] refusing to save a malformed config');
      return;
    }
    const { error } = await supabase
      .from('users')
      .update({
        avatar_build: payload,
        avatar_colour: isAvatarColourName(colour) ? colour : null,
      })
      .eq('user_id', userId);
    setSaving(false);
    if (error) {
      hapticFailure();
      console.warn('[avatar editor] save failed:', error.message);
      return;
    }
    // ⚠ ONLY ON SUCCESS, and only a MARK. The profile card behind this modal never unmounted, so
    // without this it would keep drawing the face that was just replaced. It deliberately does not
    // fetch: this screen is about to unmount and the card may not be mounted yet, so a request
    // fired here would race the navigation. The card refetches on focus.
    hapticSuccess();
    invalidateMyAvatar();
    router.back();
  }

  /**
   * ⚠⚠ THE SQUARE FITS THE BAND — no overflow. Ryan: "the avatar is being cropped in and we
   * cannot see the shirt design."
   *
   * It used to render at 1.2× the band's height, borrowed from the web CARD where cropping to a
   * head and shoulders is the intent. In an EDITOR it is exactly wrong: the body runs to the
   * bottom of the 2048 canvas, so the 20% that overflowed was the shirt — the one thing the
   * wearables step exists to choose. A preview that hides what you are picking is not a preview.
   *
   * ⚠ Fitting costs apparent size: the figure is smaller than a cropped one in the same band.
   * The way to make it bigger is therefore the BAND, not the scale — grow `height / 3` and the
   * avatar grows with it, still whole.
   *
   * ⚠ Still clamped to the width. Fitting makes that far less likely to bite (the square is now
   * the band's height, not 1.2× it) but a short wide screen would still overflow sideways, and
   * losing the ears is worse than letterboxing.
   */
  /**
   * ⚠⚠ THE STATUS BAR WAS EATING THE HEADROOM. Ryan: "the hair is too close to the top of the
   * screen." The band is edge to edge and starts at y=0, and the avatar filled it exactly — so
   * the canvas's own headroom (the art starts about an eighth down) sat UNDER the status bar and
   * the hair emerged right at the clock. Making the band taller alone would not have fixed it:
   * with an exact fit the headroom is a PERCENTAGE, so it scales up and stays proportionally just
   * as close to the top.
   *
   * ⭐ So the band grows by exactly the inset and the figure starts below it. The ground still
   * runs under the status bar — the edge-to-edge look Ryan asked for is intact — but the avatar
   * no longer competes with the clock. The avatar's own size is unchanged, which is the point:
   * this is a clearance fix, not a scale one.
   *
   * ⚠ The lever for "bigger" remains the divisor below. A third of the screen is the figure; the
   * inset is added on top of it, so the band lands near 39% on a notched phone.
   */
  /**
   * ⚠ THREE PER ROW — Ryan: "each asset card should be big enough to able to fit three per row."
   * Derived from the real width rather than hardcoded, so it holds from an SE to a Pro Max:
   * the 16pt gutters either side and two 12pt gaps come out first, and the rest splits three ways.
   * `Math.floor` because a fractional width rounds up somewhere and wraps the third tile.
   */
  const tileSize = Math.floor((width - 32 - 24) / 3);

  const avatarSize = Math.min(height / 3, width);
  const bandHeight = insets.top + avatarSize;

  if (assetsError || accessError) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.snow, padding: 24, paddingTop: insets.top + 24 }}>
        <RNText style={{ fontFamily: fontFamilies.medium, color: theme.colors.ink }}>
          {assetsError ?? accessError}
        </RNText>
        <Pressable onPress={() => router.back()} style={{ marginTop: 16 }}>
          <RNText style={{ fontFamily: fontFamilies.bold, color: theme.colors.primaryText }}>Close</RNText>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.snow }}>
      {/* ---- 1. the avatar, FROZEN, edge to edge ------------------------------------------- */}
      <View style={{ height: bandHeight, backgroundColor: ground, overflow: 'hidden' }}>
        {/* ⚠ Centred both ways, not pinned to the top. At the normal size the square fills the
            band exactly and this makes no difference — it matters only when the width clamp
            above kicks in and the square is shorter than the band. Any spare room is the
            member's ground on both sides of a square painted that same colour, so the
            letterboxing is invisible rather than a visible band of dead space. */}
        {preview ? (
          <View
            style={{
              position: 'absolute',
              top: insets.top,
              left: 0,
              right: 0,
              bottom: 0,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <SvgXml xml={preview} width={avatarSize} height={avatarSize} />
          </View>
        ) : null}

        {/* ⚠ Near-white chips with dark ink, not theme colours: the ground is the member's colour
            and the SAME value in both themes, so anything theme-aware on it fails in one of them.
            Measured on the web palette, white text fails on all 22 grounds. */}
        <View
          style={{
            position: 'absolute',
            top: insets.top + 8,
            left: 12,
            right: 12,
            flexDirection: 'row',
            justifyContent: 'space-between',
          }}
        >
          <Chip label="Cancel" onPress={() => router.back()} />
          <Chip label={saving ? 'Saving…' : 'Done'} onPress={save} disabled={saving || !loaded} />
        </View>
      </View>

      {/* ---- 2. the group strip ------------------------------------------------------------ */}
      <View
        style={{
          flexDirection: 'row',
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.silver,
          backgroundColor: theme.colors.surface,
        }}
      >
        {STEPS.map((s) => {
          const active = s.key === step;
          return (
            <Pressable
              key={s.key}
              // ⚠ Chooses its own feel below; `false` stops the wrapper's
              // default landing on top of it.
              haptic={false}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={s.label}
              onPress={() => {
                hapticPress();
                setStep(s.key);
              }}
              style={{
                flex: 1,
                alignItems: 'center',
                paddingVertical: 12,
                borderBottomWidth: 2,
                marginBottom: -1,
                borderBottomColor: active ? theme.colors.primary : 'transparent',
              }}
            >
              <HugeiconsIcon
                icon={s.icon}
                size={s.size}
                color={active ? theme.colors.primary : theme.colors.slate}
              />
            </Pressable>
          );
        })}
      </View>

      {/* ---- 3. the assets, scrolling, edge to edge ----------------------------------------- */}
      {!assets || !loaded || !access ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingVertical: 16, paddingBottom: insets.bottom + 32 }}>
          {step === 'skin' && (
            <Section title="Skin tone">
              <Swatches
                colours={PALETTE.skin}
                value={current.skin}
                onPick={(c) => set('skin', c)}
                wrap
              />
            </Section>
          )}

          {step === 'eyes' && (
            <>
              <Section title="Eye colour">
                <Swatches
                  colours={PALETTE.eye}
                  value={current.eyeColour}
                  onPick={(c) => set('eyeColour', c)}
                />
              </Section>
              <Section title="Expression">
                <Heads
                  assets={assets}
                  cfg={current}
                  field="expression"
                  options={Object.keys(assets.expressions)}
                  value={current.expression}
                  onPick={(k) => set('expression', k)}
                  tileSize={tileSize}
                />
              </Section>
            </>
          )}

          {step === 'hair' && (
            <>
              <Section title="Hair colour">
                <Swatches
                  colours={PALETTE.hair}
                  value={current.hairColour}
                  onPick={(c) => set('hairColour', c)}
                />
              </Section>
              <Section title="Hair">
                <Heads
                  assets={assets}
                  cfg={current}
                  field="hair"
                  options={[null, ...pickableKeys('hair', Object.keys(assets.hair), access)]}
                  tag={giftTag('hair', access)}
                  value={current.hair}
                  onPick={(k) => set('hair', k)}
                  tileSize={tileSize}
                />
              </Section>
            </>
          )}

          {step === 'eyewear' && (
            <>
              <Section title="Glasses colour">
                <Swatches
                  colours={PALETTE.frame}
                  value={current.frameColour ?? PALETTE.frame[0]}
                  onPick={(c) => set('frameColour', c)}
                />
              </Section>
              <Section title="Glasses">
                <Heads
                  assets={assets}
                  cfg={current}
                  field="glasses"
                  options={[null, ...pickableKeys('glasses', Object.keys(assets.glasses ?? {}), access)]}
                  tag={giftTag('glasses', access)}
                  value={current.glasses}
                  onPick={(k) => set('glasses', k)}
                  tileSize={tileSize}
                />
              </Section>

              {/* ⭐ ONE GRID, EACH STYLE'S METALS SIDE BY SIDE — the web's arrangement, and its
                  reasoning holds here: the real choice is the PAIR, so stud-gold sits next to
                  stud-silver and you pick along the row. Two labelled rows made the metal look
                  like a section and the style like a choice within it.
                  ⚠ "None" is a TILE, not a text link. It was words once and Ryan could not find
                  it — an option that looks nothing like the options is not an option. */}
              <Section title="Earrings">
                <Heads
                  assets={assets}
                  cfg={current}
                  field="earrings"
                  options={[
                    null,
                    ...pickableKeys('earrings', Object.keys(assets.earrings ?? {}), access).flatMap(
                      (e) => METALS.map((m) => `${e}|${m}`),
                    ),
                  ]}
                  tag={(k) => giftTag('earrings', access)(k ? k.split('|')[0] : null)}
                  value={
                    current.earrings
                      ? `${current.earrings}|${current.metalColour ?? METALS[0]}`
                      : null
                  }
                  onPick={(k) => {
                    if (!k) {
                      set('earrings', null);
                      return;
                    }
                    const [style, metal] = k.split('|');
                    set('earrings', style);
                    set('metalColour', metal);
                  }}
                  tileSize={tileSize}
                />
              </Section>
            </>
          )}

          {step === 'facialhair' && (
            <>
              <Section title="Facial hair colour">
                {/* ⚠⚠ "MATCH HAIR" IS UNSET, NOT A COLOUR, and that distinction is load-bearing.
                    Absent means "follow the hair, LIFTED by BEARD_LIFT"; a colour means "use this
                    verbatim". Storing it as a copy of the hair colour would look identical in the
                    picker and render every beard 12 per channel darker than it should be.
                    `toStoredAvatarBuild` deletes the key on `== null`, and `isStoredAvatarBuild`
                    short-circuits on `!== undefined`, so passing `undefined` here is safe all the
                    way to the column.

                    ⚠ THE WEB DELIBERATELY KEEPS THIS OUT OF THE GRID — "a tile in a colour grid
                    promises to be a colour" — and Ryan asked for the opposite here: its own card,
                    first in the row. The platforms diverge on purpose. What keeps it honest as a
                    tile is that it paints the LIFTED tone, which is the colour the beard will
                    actually be, under a link glyph saying it FOLLOWS something rather than being
                    a choice of its own. */}
                <Swatches
                  colours={PALETTE.hair}
                  value={current.facialHairColour ?? null}
                  onPick={(c) => set('facialHairColour', c)}
                  leading={
                    <MatchHairTile
                      hairColour={current.hairColour}
                      selected={!current.facialHairColour}
                      onPress={() => set('facialHairColour', undefined)}
                    />
                  }
                />
              </Section>
              <Section title="Facial hair">
                <Heads
                  assets={assets}
                  cfg={current}
                  field="facialHair"
                  options={[null, ...pickableKeys('facialHair', Object.keys(assets.facialhair), access)]}
                  tag={giftTag('facialHair', access)}
                  value={current.facialHair}
                  onPick={(k) => set('facialHair', k)}
                  tileSize={tileSize}
                />
              </Section>
            </>
          )}

          {step === 'wearables' && (
            <>
              {/* ⭐⭐ ONE COLOUR DRIVES ALL OF THEM. Every garment asset carries the shirt token,
                  so this row recolours the base shirt AND every pattern. The alternative — a
                  card per garment per colour — would be seven designs x eight colours to say
                  what one row of swatches says. */}
              <Section title="Shirt colour">
                <Swatches
                  colours={PALETTE.shirt}
                  value={current.shirt}
                  onPick={(c) => set('shirt', c)}
                />
              </Section>

              {/* ⚠ "None" is the BASE SHIRT, not the absence of clothing — the avatar always
                  wears something — so the first tile is a real choice and shows what it gives. */}
              <Section title="Shirt">
                <Heads
                  assets={assets}
                  cfg={current}
                  field="garment"
                  options={[null, ...pickableKeys('garment', Object.keys(assets.garments ?? {}), access)]}
                  tag={giftTag('garment', access)}
                  value={current.garment}
                  onPick={(k) => set('garment', k)}
                  tileSize={tileSize}
                />
              </Section>
            </>
          )}

          {step === 'colour' && (
            <Section title="Your colour">
              <Swatches
                wrap
                colours={AVATAR_COLOUR_NAMES.map((_, i) => avatarBackgroundFor(i))}
                value={ground}
                onPick={(c) => {
                  const i = AVATAR_COLOUR_NAMES.findIndex((_, n) => avatarBackgroundFor(n) === c);
                  if (i >= 0) setColour(AVATAR_COLOUR_NAMES[i]);
                }}
              />
            </Section>
          )}
        </ScrollView>
      )}
    </View>
  );
}

/**
 * The fill behind a chosen tile — Ryan: "when selected the background should be shaded and
 * outlined." Outline alone was doing all the work.
 *
 * ⚠⚠ NOT `theme.colors.primaryLight`, which is the obvious token and the wrong one. On mobile
 * that is #F7F9FF — the web's `primary-50`, the exact value AvatarBuilder's own comment rejects:
 * "primary-50 is #F7F9FF and reads as white on a white panel, which is how the tab strip's
 * active pill went unnoticed." The web uses `primary-100` for this, and mobile has no equivalent
 * token.
 *
 * ⭐ So it is the house tint recipe instead — the brand colour composited at 12%, which is what
 * `Badge` uses for every pill in the app and what `ProfileCard` used for its initials circle. It
 * follows the theme correctly because `primary` itself does, and it is visible on both grounds
 * rather than only on the dark one.
 */
const SELECTED_TINT = (theme: ReturnType<typeof useTheme>) =>
  withOpacity(theme.colors.primary, 0.12);

function Chip({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={{
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.9)',
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <RNText style={{ fontFamily: fontFamilies.bold, fontSize: 13, color: GROUND_INK_DARK }}>
        {label}
      </RNText>
    </Pressable>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ marginBottom: 24 }}>
      <RNText
        style={{
          fontFamily: fontFamilies.bold,
          fontSize: 17,
          color: theme.colors.ink,
          marginBottom: 12,
          paddingHorizontal: 16,
        }}
      >
        {title}
      </RNText>
      {children}
    </View>
  );
}

/**
 * A colour row.
 *
 * ⭐ HORIZONTAL BY DEFAULT — Ryan: "For the colours except for the skin tone and background they
 * should be horizontally scrollable to take up less vertical space." A hair or eye row that wraps
 * pushes the asset grid below the fold, and the assets are what the step is actually for.
 *
 * ⚠ SKIN TONE AND BACKGROUND WRAP INSTEAD, and that is the exception rather than an inconsistency.
 * Those two are the only rows a member scans as a SET to find themselves in — fifteen skin tones
 * and twenty-two grounds — and a set you have to swipe through is a set you cannot compare. The
 * other three are a handful of options each where the current one is the only one that matters.
 */
function Swatches({
  colours,
  value,
  onPick,
  wrap = false,
  leading,
}: {
  colours: readonly string[];
  value: string | null;
  onPick: (c: string) => void;
  /** Lay out as a wrapping grid instead of a horizontal scroller. */
  wrap?: boolean;
  /** A bespoke first tile — see `MatchHairTile` in the facial-hair step. */
  leading?: React.ReactNode;
}) {
  const theme = useTheme();

  const items = colours.map((c) => (
        <Pressable
          key={c}
          haptic={false}
          accessibilityRole="button"
          accessibilityState={{ selected: value === c }}
          onPress={() => {
            hapticSelection();
            onPick(c);
          }}
          style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            borderWidth: 2,
            // ⚠ The unselected border needs its own dark-mode step, as on the web: the resting
            // token is very nearly the surface it sits on and reads as no border at all.
            borderColor: value === c ? theme.colors.primary : theme.colors.silver,
            backgroundColor: value === c ? SELECTED_TINT(theme) : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c }} />
        </Pressable>
  ));

  if (wrap) {
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16 }}>
        {leading}
        {items}
      </View>
    );
  }

  // ⚠ A horizontal scroller nested in the screen's vertical one. RN handles the gesture split by
  // axis, so this does not fight the page scroll.
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}
    >
      {leading}
      {items}
    </ScrollView>
  );
}

/**
 * "Match hair" as the first card in the facial-hair colour row.
 *
 * ⚠⚠ IT IS THE ABSENCE OF A COLOUR, wearing the costume of one. Picking it clears
 * `facialHairColour` entirely; the beard then follows the head hair LIFTED by BEARD_LIFT, which
 * exists so a beard cannot vanish into hair of the same shade.
 *
 * ⭐ So the swatch paints the LIFTED tone, not the raw hair colour — the colour the beard will
 * ACTUALLY be. Painting the raw one would make this tile a lie that is only visible on the face,
 * and choosing the neighbouring swatch of the same hex would render something different.
 *
 * ⚠ The glyph is what stops it reading as just another colour, which is the objection the web
 * builder raises to putting it in the grid at all. `inkOn` picks dark or light against the
 * lifted tone, so it stays legible across the whole hair ramp rather than only the dark half.
 */
function MatchHairTile({
  hairColour,
  selected,
  onPress,
}: {
  hairColour: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  // ⚠ BEARD_LIFT is 12 and is not exported from compose — mirrored here rather than imported,
  // and clamped the same way (`Math.min(255, …)`). If that constant ever moves, this tile starts
  // lying about the colour it is promising.
  const lifted = `#${[1, 3, 5]
    .map((i) => Math.min(255, parseInt(hairColour.slice(i, i + 2), 16) + 12))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;

  return (
    <Pressable
      haptic={false}
      accessibilityRole="button"
      accessibilityLabel="Match hair"
      accessibilityState={{ selected }}
      onPress={() => {
        hapticSelection();
        onPress();
      }}
      style={{
        width: 56,
        height: 56,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: selected ? theme.colors.primary : theme.colors.silver,
        backgroundColor: selected ? SELECTED_TINT(theme) : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: 10,
          backgroundColor: lifted,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="link" size={16} tint={inkOn(lifted)} />
      </View>
    </Pressable>
  );
}

/**
 * Asset tiles: a bare head wearing only the thing being chosen.
 *
 * ⚠⚠ EVERY OTHER SLOT IS NULLED, and the first version of this got it wrong — it composed the
 * member's FULL config per tile, so all twelve expression cards wore his sunglasses, his beard
 * and his shirt. Ryan: "just like on web each card should JUST have the base avatar head and the
 * asset on it." The card is the asset; anything else on it is noise competing with the choice.
 *
 * ⭐ BUT THE HAIR STAYS, deliberately, for every family except hair itself. The web note records
 * why: long hair covers the ears, so an earring on `m15-locs` either floats or vanishes, and a
 * member has to be able to SEE that before choosing. `base` keeps `cfg.hair`; the hair family
 * simply overrides it, so one expression covers both cases.
 *
 * ⚠ `headOnly` is given the BACKFILL and BEHIND layers for whichever hair is drawn. Without them
 * a long style loses the piece that sits behind the neck — the fix recorded in the fullbeard work.
 *
 * 🔴 25 hair tiles are 25 composed SVGs and SvgXml re-parses per render. Memoised on the narrow
 * set that actually changes a bare head — NOT on `cfg`, which would recompose all of them on
 * every unrelated tap.
 */
function Heads({
  assets,
  cfg,
  field,
  options,
  value,
  onPick,
  tileSize,
  tag,
}: {
  assets: NonNullable<ReturnType<typeof useAvatarAssets>['assets']>;
  cfg: StoredAvatarBuild;
  /**
   * The one slot this grid varies. Setting it to `hair` makes the cards bare heads.
   *
   * ⚠ `earrings` is the odd one: its key is a COMPOSITE `style|metal`, because the real choice
   * is the pair. A metal swatch beside a list of style names cannot show what the combination
   * looks like, which is the whole point of the grid.
   */
  field: 'hair' | 'expression' | 'glasses' | 'facialHair' | 'earrings' | 'garment';
  options: (string | null)[];
  value: string | null | undefined;
  onPick: (k: string | null) => void;
  tileSize: number;
  /** A word pinned to the tile's corner — today only "Gift", on an asset this member was given. */
  tag?: (k: string | null) => string | null;
}) {
  const theme = useTheme();

  const tiles = useMemo(() => {
    const base = {
      ...cfg,
      expression: null,
      eyes: null,
      mouth: null,
      facialHair: null,
      glasses: null,
      earrings: null,
      garment: null,
      mark: false,
      background: HEAD_GROUND,
    } as AvatarConfig;

    return options.map((k) => {
      // ⚠ `base` already carries cfg.hair, so this one spread covers both cases: the hair family
      // overrides it with the option, every other family leaves it alone.
      const full = (
        field === 'earrings'
          ? k
            ? { ...base, earrings: k.split('|')[0], metalColour: k.split('|')[1] }
            : { ...base, earrings: null }
          : { ...base, [field]: k }
      ) as AvatarConfig;
      // ⚠⚠ A SHIRT CANNOT USE THE HEAD CARD. `headOnly` finds the body and DELETES it — that is
      // its entire job — so it is the one helper that cannot show a garment. Garment tiles are
      // the avatar composed WHOLE, keeping the default full-canvas viewBox; every other family
      // crops to the head so the asset is not a speck on a full figure.
      const head =
        field === 'garment'
          ? composeAvatar(full, assets).replace(HEAD_CANVAS, '')
          : headOnly(
              composeAvatar(full, assets),
              { skin: full.skin, shirt: full.shirt, hair: full.hairColour },
              (full.hair && assets.hairBackfill?.[full.hair]) || '',
              (full.hair && assets.hairBehind?.[full.hair]) || '',
            )
              .replace(/viewBox="[^"]*"/, `viewBox="${HEAD_CROP}"`)
              .replace(HEAD_CANVAS, '');
      return { k, head };
    });
    // ⚠ THE DEPENDENCY LIST IS THE CONTRACT: everything a card draws, and nothing else. `cfg`
    // itself must never appear here — a new object every render would defeat the whole memo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    assets,
    options,
    field,
    cfg.base,
    cfg.skin,
    cfg.shirt,
    cfg.hair,
    cfg.hairColour,
    cfg.eyeColour,
    cfg.mouthColour,
    // ⚠ The accessory COLOURS matter even though the accessories themselves are nulled: the
    // glasses grid draws frames and the earrings grid draws metal, so a card changes when
    // either does.
    cfg.frameColour,
    cfg.metalColour,
    cfg.facialHairColour,
  ]);

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16 }}>
      {tiles.map(({ k, head }) => (
        <Pressable
          key={k ?? 'none'}
          haptic={false}
          accessibilityRole="button"
          accessibilityState={{ selected: value === k }}
          onPress={() => {
            hapticSelection();
            onPick(k);
          }}
          style={{
            width: tileSize,
            height: tileSize,
            borderRadius: 20,
            borderWidth: 2,
            borderColor: value === k ? theme.colors.primary : theme.colors.silver,
            backgroundColor: value === k ? SELECTED_TINT(theme) : theme.colors.surface,
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SvgXml xml={head} width={tileSize - 12} height={tileSize - 12} />
          {(() => {
            const t = tag?.(k) ?? null;
            if (!t) return null;
            // ⭐ The app's pill recipe (the mode pill in PoolDetailHeader) on an OPAQUE surface:
            // the tint alone is 10% primary, and over the art the hair would show through the word.
            return (
              <View
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 6,
                  borderRadius: theme.radii.pill,
                  backgroundColor: theme.colors.surface,
                }}
              >
                <View
                  style={{
                    paddingHorizontal: theme.spacing.sm,
                    paddingVertical: 3,
                    borderRadius: theme.radii.pill,
                    backgroundColor: withOpacity(theme.colors.primary, 0.1),
                  }}
                >
                  <RNText
                    style={{ fontFamily: fontFamilies.semibold, fontSize: 11, color: theme.colors.primaryText }}
                  >
                    {t}
                  </RNText>
                </View>
              </View>
            );
          })()}
        </Pressable>
      ))}
    </View>
  );
}
