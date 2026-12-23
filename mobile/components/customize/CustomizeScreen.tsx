// =============================================================
// Customize Design in the app (build plan step 5) — the website's pages, by OTA
// =============================================================
// Ryan, 2026-12-20: option B, "a short menu". /pool/[id]/customize is the menu — a preview, then Logo
// and name · Colours · Landing page, each showing what's set, and "Reset to SportPool look" apart.
// Each row opens its own screen with only its settings, its own preview and a Save bar. Minimal copy:
// labels and values; sentences only for an error or a confirm. The website's version is
// components/pools/customize/CustomizeDesign.tsx; the model they share is lib/customizeDesign.ts.
//
// Saves go through PATCH /api/pools/[id]/design (the website route), which checks everything again.
// Landing pages are closed to pool admins until build plan steps 7–9 — the route says so
// (`landingAllowed`) and this screen hides that part.
// =============================================================

import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/pools/FullColour';
import { Button, ConfirmDialog, Icon, Pressable, Text } from '@/components/ui';
import { apiRequest, uploadPoolLogo } from '@/lib/api';
import { hapticPress, hapticSelection } from '@/lib/haptics';
import {
  PART_TITLE,
  changes,
  draftFrom,
  listed,
  patchFor,
  resetText,
  savedFromRow,
  type CustomizePart,
  type Draft,
} from '@/lib/customizeDesign';
import { leagueColorFor } from '@/lib/design/competition';
import { useHomeData } from '@/lib/HomeDataProvider';
import { PHOTOS_AVAILABLE, pickPhoto, prepareLogo } from '@/lib/photos';
import {
  ACCENT_SWATCHES,
  LIGHT_DESIGNS_OPEN,
  MAIN_SWATCHES,
  MIN_TEXT_CONTRAST,
  NAME_MAX,
  PRIZE_MAX,
  SLUG_MAX,
  cardDesign,
  closestReadable,
  colourName,
  normalizeHex,
  whiteContrast,
  whiteIsReadableOn,
  designLook,
} from '@/lib/poolDesign';
import { usePoolDetail } from '@/lib/usePoolDetail';
import { useCustomizeDesign } from '@/lib/useCustomizeDesign';
import { useScreenStatusBar } from '@/lib/useScreenStatusBar';
import { tints, typography, useTheme, withOpacity } from '@/theme';

import { PreviewPanel, type PreviewTab } from './Previews';

const EMOJIS = ['⚽', '🏆', '🍺', '🌊', '🦁'] as const;
const MEDAL = ['#F5C518', '#AEB6CC', '#CD7F32'] as const;

export function CustomizeScreen({ part }: { part: CustomizePart | null }) {
  // ⚠ This screen's own status bar: the pool screen under it sets WHITE glyphs for a designed or
  // Showdown pool, and that leaks onto every light screen pushed on top (lib/useScreenStatusBar.ts).
  useScreenStatusBar('auto');
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const home = useHomeData();
  const { data: detail } = usePoolDetail(id);
  const { state, error, reload, setSaved } = useCustomizeDesign(id);

  const saved = state?.saved ?? null;
  const savedDraft = useMemo(() => (saved ? draftFrom(saved) : null), [saved]);
  const [draft, setDraft] = useState<Draft | null>(savedDraft);
  useEffect(() => {
    // The first load, and every save or reset, moves the screen to what's saved.
    if (savedDraft) setDraft(savedDraft);
  }, [savedDraft]);

  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [upload, setUpload] = useState<number | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [leaveAction, setLeaveAction] = useState<{ action: unknown } | null>(null);

  const changed = part && draft && savedDraft ? changes(part, draft, savedDraft) : [];
  const dirty = changed.length > 0;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  // Back with unsaved changes asks first — the back link, the swipe and Android's back button alike.
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (!dirtyRef.current) return;
        e.preventDefault();
        setLeaveAction({ action: e.data.action });
      }),
    [navigation],
  );

  const landingAllowed = state?.landingAllowed ?? false;
  useEffect(() => {
    if (part === 'landing' && state && !landingAllowed) router.replace(`/pool/${id}/customize`);
  }, [part, state, landingAllowed, id]);

  if (!state || !draft || !saved) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.snow, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.md, padding: theme.spacing.xl }}>
        {error ? (
          <>
            <Text color="slate" align="center">
              {error}
            </Text>
            <Button title="Try again" variant="secondary" onPress={() => void reload()} />
            <Button title="Back" variant="ghost" onPress={() => router.back()} />
          </>
        ) : (
          <ActivityIndicator color={theme.colors.slate} />
        )}
      </View>
    );
  }

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const poolName = detail?.pool.poolName ?? '';
  const memberCount = detail?.pool.memberCount ?? 0;
  const summary = home.data?.allPools.find((p) => p.poolId === id) ?? null;

  const color = normalizeHex(draft.colorText);
  const accent = normalizeHex(draft.accentText);
  const colourError =
    draft.colorText.trim() && !color
      ? 'A colour like #0F2A44.'
      : color && !LIGHT_DESIGNS_OPEN && !whiteIsReadableOn(color)
        ? `White writing is hard to read on this colour (${whiteContrast(color).toFixed(1)} : 1, it needs ${MIN_TEXT_CONTRAST}). Pick a darker one.`
        : null;
  const accentError = draft.accentText.trim() && !accent ? 'A colour like #E3A12B.' : null;
  const blocked = (part === 'colours' && (!!colourError || !!accentError)) || (part === 'look' && upload !== null);

  async function afterWrite(row: Record<string, unknown>) {
    setSaved(savedFromRow(row));
    // Everywhere the design shows: the pool screen and the cards.
    void queryClient.invalidateQueries({ queryKey: ['pool-detail', id] });
    void home.refresh();
  }

  async function save() {
    if (!part || !dirty || blocked || saving) return;
    setSaving(true);
    setErrors({});
    setSuggestions([]);
    try {
      const res = await apiRequest<{ design?: Record<string, unknown>; errors?: Record<string, string>; suggestions?: string[] }>(
        `/api/pools/${id}/design`,
        { method: 'PATCH', body: patchFor(part, draft!) },
      );
      if (!res.ok || !res.json.design) {
        setErrors(res.json.errors ?? { body: 'Could not save. Try again.' });
        setSuggestions(Array.isArray(res.json.suggestions) ? res.json.suggestions : []);
        return;
      }
      await afterWrite(res.json.design);
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 2600);
    } catch {
      setErrors({ body: 'Could not save. Try again.' });
    } finally {
      setSaving(false);
    }
  }

  async function reset() {
    setResetting(true);
    try {
      const res = await apiRequest<{ design?: Record<string, unknown>; errors?: Record<string, string> }>(
        `/api/pools/${id}/design`,
        { method: 'PATCH', body: { reset: true } },
      );
      if (res.ok && res.json.design) {
        await afterWrite(res.json.design);
        setResetOpen(false);
      } else {
        setErrors({ body: res.json.errors?.body ?? 'Could not reset. Try again.' });
        setResetOpen(false);
      }
    } finally {
      setResetting(false);
    }
  }

  async function changeLogo() {
    setErrors((e) => ({ ...e, logoUrl: undefined }));
    const picked = await pickPhoto('library');
    if (!picked || picked === 'denied') return;
    setUpload(0);
    try {
      const file = await prepareLogo(picked);
      const res = await uploadPoolLogo(id, file, (pct) => setUpload(pct));
      if ('url' in res) setDraft((d) => (d ? { ...d, logoUrl: res.url, emoji: null } : d));
      else setErrors((e) => ({ ...e, logoUrl: res.error }));
    } catch {
      setErrors((e) => ({ ...e, logoUrl: 'Could not use that picture. Try another.' }));
    } finally {
      setUpload(null);
    }
  }

  // ── pieces ──
  const savedDesign = cardDesign({
    brandName: saved.name,
    brandColor: saved.color,
    brandAccent: saved.accent,
    brandLogoUrl: saved.logoUrl,
    brandEmoji: saved.emoji,
  }, leagueColorFor(detail?.pool.externalLeagueId ?? summary?.externalLeagueId));
  const parts: CustomizePart[] = landingAllowed ? ['look', 'colours', 'landing'] : ['look', 'colours'];
  // A Showdown pool's own page keeps SportPool's look (Ryan, 2026-12-20), so it has no "Pool page" preview.
  const page: PreviewTab[] = detail?.pool.leagueMode === 'showdown' ? [] : ['Pool page'];
  const allTabs: PreviewTab[] = ['Pool card', 'Home card', ...page, ...(landingAllowed ? (['Landing page'] as PreviewTab[]) : [])];
  const tabsFor: PreviewTab[] =
    part === 'colours' ? ['Pool card', 'Home card', ...page] : part === 'landing' ? ['Landing page'] : allTabs;
  const rowValue: Record<CustomizePart, string> = {
    look: saved.name ?? (saved.logoUrl ? 'Logo' : saved.emoji ?? 'Not set'),
    colours: [colourName(saved.color), colourName(saved.accent)].filter(Boolean).join(' · ') || 'Not set',
    landing: saved.slug ? `${saved.landingOn ? 'On' : 'Off'} · ${saved.slug}` : 'Off',
  };
  const canReset = savedDesign !== null || (saved.landingOn && !!saved.slug);
  const card = {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    ...theme.shadows.card,
  } as const;

  const field = {
    ...typography.cardTitle,
    color: theme.colors.ink,
    backgroundColor: theme.colors.mist,
    borderRadius: theme.radii.md,
    paddingHorizontal: 14,
    height: 46,
  } as const;

  const rowIcon = (k: CustomizePart) => {
    if (k === 'look' && savedDesign && (saved.logoUrl || saved.emoji)) return <BrandMark design={savedDesign} size={26} pad={3} fallback={poolName} />;
    if (k === 'colours') {
      return (
        <View style={{ width: 32, height: 32, borderRadius: 9, overflow: 'hidden', flexDirection: 'row', borderWidth: 1, borderColor: theme.colors.mist }}>
          <View style={{ flex: 1, backgroundColor: saved.color ?? theme.colors.mist }} />
          <View style={{ flex: 1, backgroundColor: saved.accent ?? saved.color ?? theme.colors.mist }} />
        </View>
      );
    }
    return (
      <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: theme.colors.mist, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={k === 'look' ? 'photo.on.rectangle' : 'link'} size={16} tint={theme.colors.primary} weight="semibold" />
      </View>
    );
  };

  const preview = (
    <PreviewPanel
      tabs={tabsFor}
      summary={summary}
      league={detail?.pool.externalLeagueId ?? summary?.externalLeagueId ?? null}
      poolName={poolName}
      draft={{ name: draft.name.trim() || null, color, accent, logoUrl: draft.logoUrl, emoji: draft.emoji }}
      landing={{
        memberCount,
        description: draft.showDescription ? detail?.pool.description ?? null : null,
        slug: draft.slug.trim() || null,
        prizes: draft.prizes,
      }}
    />
  );

  const top = (
    <View style={{ gap: theme.spacing.xs }}>
      <Pressable onPress={() => router.back()} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' }}>
        <Icon name="chevron.left" size={14} color="primaryText" weight="semibold" />
        <Text color="primaryText" style={{ fontWeight: '700' }}>
          {part ? 'Customize Design' : 'Pool settings'}
        </Text>
      </Pressable>
      <Text variant="pageTitle">{part ? PART_TITLE[part] : 'Customize Design'}</Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.snow }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: part ? 120 + insets.bottom : theme.spacing.xxxl + insets.bottom,
          gap: 14,
        }}
      >
        {top}
        {preview}

        {part === null ? (
          <>
            <View style={{ ...card, overflow: 'hidden' }} accessibilityRole="menu">
              {parts.map((k, i) => (
                <Pressable
                  key={k}
                  onPress={() => router.push(`/pool/${id}/customize/${k}`)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 14,
                    paddingHorizontal: theme.spacing.lg,
                    paddingVertical: 14,
                    borderTopWidth: i ? 1 : 0,
                    borderTopColor: theme.colors.mist,
                  }}
                >
                  {rowIcon(k)}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text variant="cardTitle">{PART_TITLE[k]}</Text>
                    <Text color="slate" numberOfLines={1}>
                      {rowValue[k]}
                    </Text>
                  </View>
                  <Icon name="chevron.right" size={16} color="slate" weight="semibold" />
                </Pressable>
              ))}
            </View>
            {canReset ? (
              <Pressable
                onPress={() => setResetOpen(true)}
                style={{ ...card, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: theme.spacing.lg, paddingVertical: 14 }}
              >
                <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: withOpacity(theme.colors.red, tints.soft), alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="arrow.uturn.left" size={15} tint={theme.colors.redText} weight="semibold" />
                </View>
                <Text variant="cardTitle" style={{ color: theme.colors.redText }}>
                  Reset to SportPool look
                </Text>
              </Pressable>
            ) : null}
            <FieldError text={errors.body} />
          </>
        ) : (
          <View style={{ ...card, padding: 18, gap: theme.spacing.lg }}>
            {part === 'look' ? (
              <>
                <Section label="Logo">
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                    <View style={{ padding: 6, borderRadius: 14, backgroundColor: '#1B2340' }}>
                      <BrandMark
                        design={{
                          name: draft.name.trim() || poolName || 'P',
                          color: color ?? '#1B2340',
                          accent: accent ?? '#FFFFFF',
                          logoUrl: draft.logoUrl,
                          emoji: draft.emoji,
                          stops: [color ?? '#1B2340', color ?? '#1B2340'],
                          // Drawn on the fixed navy backdrop above, so always the white look.
                          look: designLook('#1B2340', null),
                        }}
                        size={52}
                        pad={4}
                        league={detail?.pool.externalLeagueId ?? null}
                      />
                    </View>
                    <View style={{ flex: 1, gap: 8 }}>
                      {upload !== null ? (
                        <View style={{ gap: 6 }}>
                          <View style={{ height: 8, borderRadius: 999, backgroundColor: theme.colors.mist, overflow: 'hidden' }}>
                            <View style={{ height: '100%', width: `${upload}%`, backgroundColor: theme.colors.primary }} />
                          </View>
                          <Text color="slate">Uploading… {upload}%</Text>
                        </View>
                      ) : PHOTOS_AVAILABLE ? (
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <Button title={draft.logoUrl ? 'Change' : 'Upload'} variant="secondary" size="sm" onPress={() => void changeLogo()} />
                          {draft.logoUrl ? <Button title="Remove" variant="ghost" size="sm" onPress={() => set('logoUrl', null)} /> : null}
                        </View>
                      ) : draft.logoUrl ? (
                        <Button title="Remove" variant="ghost" size="sm" onPress={() => set('logoUrl', null)} />
                      ) : null}
                      <Text color="slate">PNG, JPG, WebP · 2 MB</Text>
                    </View>
                  </View>
                  <FieldError text={errors.logoUrl} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <Text color="slate">Or an emoji</Text>
                    <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="radiogroup">
                      {EMOJIS.map((e) => {
                        const on = draft.emoji === e && !draft.logoUrl;
                        return (
                          <Pressable
                            key={e}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: on }}
                            onPress={() => setDraft((d) => (d ? { ...d, emoji: on ? null : e, logoUrl: null } : d))}
                            style={{
                              width: 36,
                              height: 36,
                              borderRadius: 10,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: theme.colors.mist,
                              borderWidth: 2,
                              borderColor: on ? theme.colors.primary : 'transparent',
                            }}
                          >
                            <Text variant="cardTitle">{e}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                  <FieldError text={errors.emoji} />
                </Section>
                <Rule />
                <Section label="Banner name">
                  <TextInput
                    value={draft.name}
                    onChangeText={(v) => set('name', v)}
                    maxLength={NAME_MAX}
                    accessibilityLabel="Banner name"
                    placeholderTextColor={theme.colors.slate}
                    style={field}
                  />
                  <FieldError text={errors.name} />
                </Section>
              </>
            ) : part === 'colours' ? (
              <ColourTabs
                main={{
                  value: color,
                  text: draft.colorText,
                  onText: (v) => set('colorText', v),
                  error: colourError ?? errors.color ?? null,
                  readable: !!color && !colourError,
                }}
                accent={{
                  value: accent,
                  text: draft.accentText,
                  onText: (v) => set('accentText', v),
                  error: accentError ?? errors.accent ?? null,
                }}
                closest={LIGHT_DESIGNS_OPEN ? null : closestReadable(color)}
                onClosest={(h) => set('colorText', h)}
                field={field}
              />
            ) : (
              <LandingFields
                poolId={id}
                draft={draft}
                set={set}
                savedSlug={saved.slug}
                savedOn={saved.landingOn}
                errors={errors}
                suggestions={suggestions}
                field={field}
              />
            )}
            <FieldError text={errors.body} />
          </View>
        )}
      </ScrollView>

      {part ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            paddingHorizontal: theme.spacing.lg,
            paddingTop: 12,
            paddingBottom: insets.bottom + 12,
            backgroundColor: theme.colors.surface,
            borderTopWidth: 1,
            borderTopColor: theme.colors.mist,
            gap: 8,
            ...theme.shadows.card,
          }}
        >
          {savedFlash ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="checkmark.circle.fill" size={16} color="green" />
              <Text style={{ fontWeight: '700' }}>
                {memberCount > 1 ? `Saved. Your ${memberCount} members see the new design now.` : 'Saved.'}
              </Text>
            </View>
          ) : null}
          <Button title="Save" fullWidth loading={saving} disabled={!dirty || blocked} onPress={() => void save()} />
        </View>
      ) : null}

      <ConfirmDialog
        visible={resetOpen}
        title="Go back to the SportPool look?"
        description={resetText(poolName, memberCount, saved)}
        cancelLabel="Cancel"
        confirmLabel="Go back to the SportPool look"
        destructive
        busy={resetting}
        onCancel={() => setResetOpen(false)}
        onConfirm={() => void reset()}
      />
      <ConfirmDialog
        visible={leaveAction !== null}
        title="Leave without saving?"
        description={`You changed ${listed(changed)}. Those changes will be lost.`}
        cancelLabel="Leave without saving"
        confirmLabel="Keep editing"
        onConfirm={() => setLeaveAction(null)}
        onCancel={() => {
          const pending = leaveAction?.action;
          dirtyRef.current = false;
          setLeaveAction(null);
          if (savedDraft) setDraft(savedDraft);
          if (pending) navigation.dispatch(pending as Parameters<typeof navigation.dispatch>[0]);
        }}
      />
    </View>
  );
}

// ── the Landing page screen ─────────────────────────────────────────────────────────────────────

function LandingFields({
  poolId,
  draft,
  set,
  savedSlug,
  savedOn,
  errors,
  suggestions,
  field,
}: {
  poolId: string;
  draft: Draft;
  set: <K extends keyof Draft>(k: K, v: Draft[K]) => void;
  savedSlug: string | null;
  savedOn: boolean;
  errors: Record<string, string | undefined>;
  suggestions: string[];
  field: object;
}) {
  const theme = useTheme();
  const slug = draft.slug.trim().toLowerCase();
  const [check, setCheck] = useState<{ slug: string; available: boolean; error?: string } | null>(null);

  // Is the address free? Asked a moment after typing stops; the saved one is the pool's own.
  useEffect(() => {
    if (!slug || slug === savedSlug) return;
    const t = setTimeout(async () => {
      try {
        const res = await apiRequest<{ available?: boolean; error?: string }>(`/api/pools/${poolId}/design?slug=${encodeURIComponent(slug)}`);
        setCheck({ slug, available: !!res.json.available, error: res.json.error });
      } catch {
        /* the save checks again */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [slug, savedSlug, poolId]);

  const current = check?.slug === slug ? check : null;
  const ok = !!slug && (slug === savedSlug || current?.available === true);
  const slugError = errors.slug ?? (current && !current.available ? current.error : undefined);
  const live = savedSlug && savedOn ? `https://sportpool.io/play/${savedSlug}` : null;

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View>
          <Text variant="cardTitle">{draft.landingOn ? 'On' : 'Off'}</Text>
          <Text color="slate">Public · anyone with the link</Text>
        </View>
        <Switch
          value={draft.landingOn}
          onValueChange={(v) => set('landingOn', v)}
          accessibilityLabel="Landing page"
          trackColor={{ true: theme.colors.green, false: theme.colors.silver }}
        />
      </View>
      <FieldError text={errors.landingOn} />
      <Rule />
      <Section label="Web address">
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            height: 46,
            borderRadius: theme.radii.md,
            backgroundColor: theme.colors.mist,
            borderWidth: slugError ? 1 : 0,
            borderColor: theme.colors.red,
            paddingLeft: 14,
          }}
        >
          <Text color="slate">sportpool.io/play/</Text>
          <TextInput
            value={draft.slug}
            onChangeText={(v) => set('slug', v.toLowerCase())}
            maxLength={SLUG_MAX}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Web address"
            style={{ ...field, flex: 1, height: 46, paddingHorizontal: 0, backgroundColor: 'transparent' }}
          />
          {ok && !slugError ? (
            <View style={{ paddingHorizontal: 12 }} accessibilityLabel="Available">
              <Icon name="checkmark.circle.fill" size={18} color="green" />
            </View>
          ) : null}
        </View>
        <FieldError text={slugError} />
        {suggestions.length ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Text color="slate">Free:</Text>
            {suggestions.map((s) => (
              <Pressable key={s} onPress={() => set('slug', s)} style={{ paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: theme.colors.mist }}>
                <Text style={{ fontWeight: '700' }}>{s}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {live ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Copy link" variant="secondary" size="sm" onPress={() => void Clipboard.setStringAsync(live)} />
            <Button title="Open" variant="secondary" size="sm" onPress={() => void Linking.openURL(live)} />
          </View>
        ) : null}
      </Section>
      <Rule />
      <Section label="Prizes">
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: MEDAL[i], alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="detail" style={{ color: '#121520', fontWeight: '900' }}>
                {i + 1}
              </Text>
            </View>
            <TextInput
              value={draft.prizes[i]}
              onChangeText={(v) => {
                const next = [...draft.prizes] as Draft['prizes'];
                next[i] = v;
                set('prizes', next);
              }}
              maxLength={PRIZE_MAX}
              accessibilityLabel={`${['1st', '2nd', '3rd'][i]} prize`}
              style={{ ...field, flex: 1, height: 42 }}
            />
          </View>
        ))}
        <FieldError text={errors.prizes} />
      </Section>
      <Rule />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: draft.showDescription }}
        onPress={() => set('showDescription', !draft.showDescription)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 6,
            borderWidth: 2,
            borderColor: draft.showDescription ? theme.colors.primaryFill : theme.colors.silver,
            backgroundColor: draft.showDescription ? theme.colors.primaryFill : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {draft.showDescription ? <Icon name="checkmark" size={13} tint="#FFFFFF" weight="bold" /> : null}
        </View>
        <Text style={{ fontWeight: '700' }}>Show pool description</Text>
      </Pressable>
    </>
  );
}

// ── small pieces ────────────────────────────────────────────────────────────────────────────────

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text variant="caption" color="slate">
        {label}
      </Text>
      {children}
    </View>
  );
}

function Rule() {
  const theme = useTheme();
  return <View style={{ height: 1, backgroundColor: theme.colors.mist }} />;
}

function FieldError({ text }: { text?: string | null }) {
  const theme = useTheme();
  if (!text) return null;
  return (
    <View
      accessibilityRole="alert"
      style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, backgroundColor: withOpacity(theme.colors.red, tints.faint) }}
    >
      <Text style={{ color: theme.colors.redText, fontWeight: '700' }}>!</Text>
      <Text style={{ flex: 1, color: theme.colors.redText, fontWeight: '600' }}>{text}</Text>
    </View>
  );
}

function Chip({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: withOpacity(theme.colors.green, tints.soft) }}>
      <Text variant="detail" style={{ color: theme.colors.greenText, fontWeight: '700' }}>
        {label}
      </Text>
    </View>
  );
}

type ColourField = { value: string | null; text: string; onText: (v: string) => void; error: string | null };

/**
 * The Colours card (Ryan, 2026-12-23): "just like on the avatar selector have two different tabs for
 * the main and accent colours and have them as swatches just like in the avatar customizer, but also
 * keep the custom hex entry for both." The avatar builder's underlined tab strip and its colour
 * tiles (app/profile/avatar.tsx), a tab per colour with the one chosen shown beside its name, and
 * the hex entry under the swatches. The website's Colours card is the same (CustomizeDesign.tsx).
 */
function ColourTabs({
  main,
  accent,
  closest,
  onClosest,
  field,
}: {
  main: ColourField & { readable: boolean };
  accent: ColourField;
  closest: string | null;
  onClosest: (hex: string) => void;
  field: object;
}) {
  const theme = useTheme();
  const [tab, setTab] = useState<'main' | 'accent'>('main');
  const f = tab === 'main' ? main : accent;
  const tabs = [
    { key: 'main', label: 'Main', value: main.value },
    { key: 'accent', label: 'Accent', value: accent.value },
  ] as const;
  return (
    <View style={{ gap: 16 }}>
      {/* The card's 18pt padding is pulled back so the strip's rule runs edge to edge, as on the
          avatar builder. */}
      <View
        accessibilityRole="tablist"
        style={{ flexDirection: 'row', marginHorizontal: -18, marginTop: -6, paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: theme.colors.silver }}
      >
        {tabs.map((t) => {
          const on = tab === t.key;
          return (
            <Pressable
              key={t.key}
              haptic={false}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t.label}
              onPress={() => {
                hapticPress();
                setTab(t.key);
              }}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                paddingVertical: 12,
                borderBottomWidth: 2,
                marginBottom: -1,
                borderBottomColor: on ? theme.colors.primary : 'transparent',
              }}
            >
              <View style={{ width: 14, height: 14, borderRadius: 4, borderWidth: 1, borderColor: theme.colors.silver, backgroundColor: t.value ?? 'transparent' }} />
              <Text variant="cardTitle" style={{ color: on ? theme.colors.primaryText : theme.colors.slate }}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Swatches
        options={tab === 'main' ? MAIN_SWATCHES : ACCENT_SWATCHES}
        value={f.value}
        label={tab === 'main' ? 'Main colour' : 'Accent colour'}
        onPick={f.onText}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 1, borderColor: theme.colors.mist, backgroundColor: f.value ?? 'transparent' }} />
        <TextInput
          value={f.text}
          onChangeText={f.onText}
          placeholder={tab === 'main' ? '#0F2A44' : '#E3A12B'}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel={tab === 'main' ? 'Main colour hex' : 'Accent hex'}
          placeholderTextColor={theme.colors.slate}
          style={{ ...field, width: 120, height: 40 }}
        />
        {tab === 'main' && main.readable ? <Chip label="✓ READABLE" /> : null}
      </View>
      <FieldError text={f.error} />
      {tab === 'main' && closest ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text color="slate">Closest that works:</Text>
          <Pressable
            accessibilityLabel={`Use ${closest}`}
            onPress={() => onClosest(closest)}
            style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: closest }}
          />
          <Text color="slate">{closest}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * The avatar builder's colour tiles (app/profile/avatar.tsx): a rounded square with the colour in a
 * chip, outlined and tinted blue when chosen. Five to a row, the tile sized from the card's width.
 */
function Swatches({
  options,
  value,
  label,
  onPick,
}: {
  options: readonly { hex: string; name: string }[];
  value: string | null;
  label: string;
  onPick: (hex: string) => void;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const GAP = 10;
  const tile = width > 0 ? Math.floor((width - GAP * 4) / 5) : 0;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}
    >
      {tile > 0
        ? options.map((o) => {
            const on = value === o.hex;
            return (
              <Pressable
                key={o.hex}
                haptic={false}
                accessibilityRole="radio"
                accessibilityLabel={o.name}
                accessibilityState={{ checked: on }}
                onPress={() => {
                  hapticSelection();
                  onPick(o.hex);
                }}
                style={{
                  width: tile,
                  height: tile,
                  borderRadius: 16,
                  borderWidth: 2,
                  borderColor: on ? theme.colors.primary : theme.colors.silver,
                  backgroundColor: on ? withOpacity(theme.colors.primary, 0.12) : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <View style={{ width: Math.round(tile * 0.6), height: Math.round(tile * 0.6), borderRadius: 10, backgroundColor: o.hex, borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)' }} />
              </Pressable>
            );
          })
        : null}
    </View>
  );
}
