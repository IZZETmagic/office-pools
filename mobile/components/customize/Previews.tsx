// The preview on each Customize Design screen (build plan step 5) — the app's copy of the website's
// components/pools/customize/Previews.tsx. The REAL Pools-tab card and Home card, from this pool's own
// card with the unsaved design swapped in, plus small pictures of the top of the pool and the landing
// page. Tabs pick one; a screen shows only the tabs its settings change.

import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { View } from 'react-native';

import { PoolCard } from '@/components/home/PoolCard';
import { BannerName, BrandMark } from '@/components/pools/FullColour';
import { PoolListItem } from '@/components/pools/PoolListItem';
import { Pressable, Text } from '@/components/ui';
import { leagueColorFor } from '@/lib/design/competition';
import { cardDesign, designShade, designText, selectedTabColours, wordsOnAccent, type CardDesign } from '@/lib/poolDesign';
import type { PoolSummary } from '@/lib/useHomeData';
import { tints, useTheme, withOpacity } from '@/theme';

export type PreviewTab = 'Pool card' | 'Home card' | 'Pool page' | 'Landing page';

/** The design as it stands on screen; null fields mean "not set". */
export type DraftDesign = {
  name: string | null;
  color: string | null;
  accent: string | null;
  logoUrl: string | null;
  emoji: string | null;
};

export function PreviewPanel({
  tabs,
  summary,
  draft,
  poolName,
  league = null,
  landing,
}: {
  tabs: readonly PreviewTab[];
  /** The pool's competition, for the tile's league-logo fallback. */
  league?: number | null;
  /** This pool's card from Home's data; null leaves the card tabs out. */
  summary: PoolSummary | null;
  draft: DraftDesign;
  poolName: string;
  landing: { memberCount: number; description: string | null; slug: string | null; prizes: (string | null)[] };
}) {
  const theme = useTheme();
  const shownTabs = summary ? tabs : tabs.filter((t) => t === 'Pool page' || t === 'Landing page');
  const [active, setActive] = useState<PreviewTab>(shownTabs[0]);
  const shown = shownTabs.includes(active) ? active : shownTabs[0];
  const design = cardDesign({
    brandName: draft.name,
    brandColor: draft.color,
    brandAccent: draft.accent,
    brandLogoUrl: draft.logoUrl,
    brandEmoji: draft.emoji,
  }, leagueColorFor(league));
  const drawn: PoolSummary | null = summary
    ? {
        ...summary,
        brandName: draft.name,
        brandColor: draft.color,
        brandAccent: draft.accent,
        brandLogoUrl: draft.logoUrl,
        brandEmoji: draft.emoji,
      }
    : null;

  return (
    <View
      accessibilityLabel="Preview"
      style={{
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radii.lg,
        padding: theme.spacing.lg,
        gap: theme.spacing.md,
        ...theme.shadows.card,
      }}
    >
      <Text variant="caption" color="slate">
        Preview
      </Text>
      {shownTabs.length > 1 ? (
        <View
          accessibilityRole="tablist"
          style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: theme.radii.pill, backgroundColor: theme.colors.mist }}
        >
          {shownTabs.map((t) => (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityState={{ selected: t === shown }}
              onPress={() => setActive(t)}
              style={{
                flex: 1,
                paddingVertical: 7,
                borderRadius: theme.radii.pill,
                alignItems: 'center',
                backgroundColor: t === shown ? theme.colors.surface : 'transparent',
              }}
            >
              <Text variant="detail" color={t === shown ? 'ink' : 'slate'} numberOfLines={1} style={{ fontWeight: '700' }}>
                {t}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View pointerEvents="none">
        {shown === 'Pool card' && drawn ? <PoolListItem pool={drawn} /> : null}
        {shown === 'Home card' && drawn ? (
          <View style={{ alignItems: 'center' }}>
            <PoolCard pool={drawn} />
          </View>
        ) : null}
        {shown === 'Pool page' ? <PoolPagePreview poolName={poolName} design={design} accent={draft.accent} league={league} /> : null}
        {shown === 'Landing page' ? <LandingPreview poolName={poolName} design={design} league={league} {...landing} /> : null}
      </View>
    </View>
  );
}

/** The top of the pool as members see it, small. */
function PoolPagePreview({
  poolName,
  design,
  accent,
  league,
}: {
  poolName: string;
  design: CardDesign | null;
  accent: string | null;
  league: number | null;
}) {
  const theme = useTheme();
  const tab = design ? selectedTabColours(design.color, accent) : null;
  const head = (
    <View style={{ padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {design ? <BrandMark design={design} size={30} pad={3} fallback={poolName} league={league} /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          {design ? <BannerName design={design} /> : null}
          <Text variant="cardTitle" numberOfLines={1} style={{ color: design ? design.look.text : theme.colors.ink }}>
            {poolName}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {['Banter', 'Leaderboard', 'Predictions'].map((t) => {
          const on = t === 'Leaderboard';
          // A light design's idle tabs: no fill, its dark words (as the real header; light designs, step 5).
          const idleBg = design?.look.light ? 'rgba(255,255,255,0)' : 'rgba(255,255,255,0.10)';
          const bg = design ? (on ? tab!.fill : idleBg) : on ? withOpacity(theme.colors.primary, tints.soft) : theme.colors.mist;
          const ink = design ? (on ? tab!.ink : designText(design.look, 0.7)) : on ? theme.colors.primaryText : theme.colors.slate;
          return (
            <View key={t} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: theme.radii.pill, backgroundColor: bg }}>
              <Text variant="detail" style={{ color: ink, fontWeight: '700' }}>
                {t}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
  return (
    <View style={{ borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: theme.colors.mist }}>
      {design ? (
        <LinearGradient
          // The header's stops: today's on a design with white words, a light one's own deep end.
          colors={design.look.headerStops}
          locations={[0, 0.6, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          {head}
        </LinearGradient>
      ) : (
        <View style={{ backgroundColor: theme.colors.surface }}>{head}</View>
      )}
      <View style={{ height: 64, backgroundColor: theme.colors.snow, paddingHorizontal: 14, paddingVertical: 10, gap: 8 }}>
        <View style={{ height: 10, width: '70%', borderRadius: 999, backgroundColor: theme.colors.mist }} />
        <View style={{ height: 10, width: '45%', borderRadius: 999, backgroundColor: theme.colors.mist }} />
      </View>
    </View>
  );
}

/** The landing page's top, small: the address, the hero in the design, and the prizes. */
function LandingPreview({
  poolName,
  design,
  league,
  memberCount,
  description,
  slug,
  prizes,
}: {
  poolName: string;
  design: CardDesign | null;
  league: number | null;
  memberCount: number;
  description: string | null;
  slug: string | null;
  prizes: (string | null)[];
}) {
  const main = design?.color ?? '#1B2340';
  const accent = design?.accent ?? '#FFFFFF';
  const set = prizes.map((p, i) => ({ p, label: ['1ST', '2ND', '3RD'][i] })).filter((x) => x.p);
  // A light design draws as its landing page does (light designs, step 5): dark words, its own deep
  // end, its button in the second colour where it shows. Every other keeps this preview's own sweep.
  const look = design?.look ?? null;
  const light = look?.light ?? false;
  const button = light ? selectedTabColours(main, accent) : { fill: accent, ink: wordsOnAccent(accent, design?.color ?? null) };
  const words = light && look ? look.text : '#FFFFFF';
  return (
    <View style={{ borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: '#2E3448', backgroundColor: '#F7F8FC' }}>
      <View style={{ backgroundColor: '#1C2030', paddingHorizontal: 12, paddingVertical: 8 }}>
        <Text variant="detail" numberOfLines={1} style={{ color: '#8B97B8' }}>
          sportpool.io/play/{slug ?? 'your-address'}
        </Text>
      </View>
      <LinearGradient
        colors={light && look ? [main, main, look.cardStops[1]] : [main, designShade(main, 0.3), '#000008']}
        locations={light ? [0, 0.3, 1] : [0, 0.45, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ paddingHorizontal: 14, paddingVertical: 18, alignItems: 'center', gap: 8 }}
      >
        {design ? <BrandMark design={design} size={40} pad={3} fallback={poolName} league={league} /> : null}
        <Text variant="sectionHeader" align="center" style={{ color: words }}>
          {design?.name ?? poolName}
        </Text>
        {design ? (
          <Text variant="cardTitle" align="center" numberOfLines={1} style={{ color: light && look ? look.mark : accent }}>
            {poolName}
          </Text>
        ) : null}
        {description ? (
          <Text variant="detail" align="center" numberOfLines={2} style={{ color: light && look ? designText(look, 0.8) : 'rgba(255,255,255,0.80)' }}>
            {description}
          </Text>
        ) : null}
        <View style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, backgroundColor: button.fill }}>
          <Text variant="detail" style={{ color: button.ink, fontWeight: '800' }}>
            Join the pool
          </Text>
        </View>
        <Text variant="detail" style={{ color: light && look ? designText(look, 0.6) : 'rgba(255,255,255,0.60)' }}>
          {memberCount} {memberCount === 1 ? 'player' : 'players'}
        </Text>
      </LinearGradient>
      {set.length ? (
        <View style={{ flexDirection: 'row', gap: 6, padding: 10 }}>
          {set.map(({ p, label }) => (
            <View
              key={label}
              style={{ flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: '#EEF1F8', backgroundColor: '#FFFFFF' }}
            >
              <Text variant="detail" style={{ color: '#5F6B8A', fontWeight: '800' }}>
                {label}
              </Text>
              <Text variant="detail" numberOfLines={1} style={{ color: '#1B2340', fontWeight: '800' }}>
                {p}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
