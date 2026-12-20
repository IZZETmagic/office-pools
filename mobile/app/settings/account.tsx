// Account Information. Read-only for now — the web profile
// (app/profile/ProfilePage.tsx → AccountSettingsTab) can edit username, full
// name and email; mobile deliberately still can't. Change Password moved here
// from the profile tab's old Security section.
//
// Sign Out and Delete Account moved here from the old Settings screen when the
// Profile tab became a hub (the settings rows now sit on the tab itself). One
// level down is deliberate: the two irreversible-ish actions are the ones that
// should take a tap to reach.

import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  Text as RNText,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Divider as SettingsDivider,
  NotificationRow,
  SectionWrapper,
  SettingsCard,
  SettingsHeader,
  SettingsRow,
} from '@/components/settings';
import { Icon, Pressable } from '@/components/ui';
import { APPEARANCE_CHOICES } from '@/lib/appearance';
import { setAppearanceChoice, useAppearanceChoice } from '@/lib/appearanceStore';
import { deleteAccount, fetchPublicName, savePublicName } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useHomeData } from '@/lib/HomeDataProvider';
import { validateNewPassword } from '@/lib/passwordReset';
import { supabase } from '@/lib/supabase';
import { fontFamilies, useTheme, withOpacity } from '@/theme';

export default function AccountSettingsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { data } = useHomeData();
  const { signOut } = useAuth();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const appearance = useAppearanceChoice();

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.snow }}>
      <SettingsHeader title="Account Information" />
      <ScrollView
        contentContainerStyle={{
          paddingTop: theme.spacing.md,
          paddingBottom: theme.spacing.xxl + insets.bottom,
          gap: theme.spacing.xl,
        }}
      >
        <SectionWrapper title="Profile">
          <SettingsCard>
            <AccountRow label="Username" value={data?.username ?? ''} />
            <Divider />
            <AccountRow label="Full Name" value={data?.fullName ?? ''} />
            <Divider />
            <AccountRow label="Email" value={data?.email ?? ''} />
          </SettingsCard>
          <RNText
            style={{
              marginTop: theme.spacing.sm,
              fontFamily: fontFamilies.medium,
              fontSize: 11,
              color: theme.colors.slate,
            }}
          >
            To change these, sign in on the web at sportpool.io.
          </RNText>
        </SectionWrapper>

        {/* ⭐ DECISION 24: Automatic / Light / Dark, the same three as the
            website's Profile → Account → Appearance, in the same order.
            Remembered on this phone only; signing out keeps it. */}
        <SectionWrapper title="Appearance">
          <SettingsCard>
            {APPEARANCE_CHOICES.map((c, i) => (
              <View key={c.value}>
                {i > 0 ? <SettingsDivider /> : null}
                <SettingsRow
                  icon={c.icon}
                  title={c.label}
                  subtitle={c.description}
                  accessory="check"
                  selected={appearance === c.value}
                  onPress={() => setAppearanceChoice(c.value)}
                />
              </View>
            ))}
          </SettingsCard>
        </SectionWrapper>

        <SectionWrapper title="Security">
          <SettingsCard>
            <SettingsRow
              icon="lock.fill"
              title="Change Password"
              subtitle="Update your account password"
              onPress={() => setPasswordOpen(true)}
            />
          </SettingsCard>
        </SectionWrapper>

        <SectionWrapper title="Privacy">
          <SettingsCard>
            <PublicNameRow />
            <SettingsRow
              icon="person.crop.circle.badge.xmark"
              title="Blocked Members"
              subtitle="People whose messages you've hidden"
              onPress={() => router.push('/settings/blocked-members')}
            />
          </SettingsCard>
        </SectionWrapper>

        <SectionWrapper title="Account Actions">
          <SettingsCard>
            <SettingsRow
              icon="rectangle.portrait.and.arrow.right"
              title="Sign Out"
              subtitle="You can sign back in any time"
              tone="danger"
              accessory="none"
              onPress={() => confirmSignOut(signOut)}
            />
            <SettingsDivider />
            <SettingsRow
              icon="trash.fill"
              title="Delete Account"
              subtitle="Permanently remove all data"
              tone="danger"
              accessory="none"
              onPress={confirmDeleteAccount}
            />
          </SettingsCard>
        </SectionWrapper>
      </ScrollView>

      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </View>
  );
}

function confirmSignOut(signOut: () => void | Promise<void>) {
  Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign Out', style: 'destructive', onPress: () => void signOut() },
  ]);
}

function confirmDeleteAccount() {
  Alert.alert(
    'Delete Account',
    'This is permanent. All your predictions, scores, and pool memberships will be permanently deleted.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAccount();
            await supabase.auth.signOut();
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to delete account';
            Alert.alert('Delete failed', msg);
          }
        },
      },
    ],
  );
}

function AccountRow({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.md,
        paddingVertical: 11,
      }}
    >
      <RNText
        style={{
          width: 76,
          fontFamily: fontFamilies.medium,
          fontSize: 12,
          color: theme.colors.slate,
        }}
      >
        {label}
      </RNText>
      <RNText
        numberOfLines={1}
        style={{ flex: 1, fontFamily: fontFamilies.medium, fontSize: 14, color: theme.colors.ink }}
      >
        {value}
      </RNText>
    </View>
  );
}

function Divider() {
  const theme = useTheme();
  return (
    <View
      style={{
        height: 0.5,
        marginHorizontal: theme.spacing.md - 2,
        backgroundColor: withOpacity(theme.colors.mist, 0.5),
      }}
    />
  );
}

function ChangePasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const theme = useTheme();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (!open) {
      setNewPassword('');
      setConfirmPassword('');
      setError(null);
      setSuccess(false);
      setLoading(false);
    }
  }, [open]);

  async function handleSubmit() {
    // The same rule the reset flow's new-password screen applies.
    const invalid = validateNewPassword(newPassword, confirmPassword);
    setError(invalid);
    if (invalid) return;
    setLoading(true);
    const { error: updErr } = await supabase.auth.updateUser({ password: newPassword });
    setLoading(false);
    if (updErr) {
      setError(updErr.message);
      return;
    }
    setSuccess(true);
    setTimeout(onClose, 1200);
  }

  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.snow }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: theme.spacing.xl,
            paddingVertical: theme.spacing.md,
          }}
        >
          <RNText style={{ fontFamily: fontFamilies.bold, fontSize: 17, color: theme.colors.ink }}>
            Change Password
          </RNText>
          <Pressable onPress={onClose} hitSlop={12}>
            <RNText
              style={{ fontFamily: fontFamilies.semibold, fontSize: 15, color: theme.colors.primaryText }}
            >
              Done
            </RNText>
          </Pressable>
        </View>

        {success ? (
          <View
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.spacing.md }}
          >
            <Icon name="checkmark.circle.fill" tint={theme.colors.green} size={48} weight="regular" />
            <RNText style={{ fontFamily: fontFamilies.bold, fontSize: 18, color: theme.colors.ink }}>
              Password Updated
            </RNText>
          </View>
        ) : (
          <View style={{ padding: theme.spacing.xl, gap: theme.spacing.md }}>
            {error ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  padding: 10,
                  backgroundColor: theme.colors.redLight,
                  borderRadius: theme.radii.sm,
                }}
              >
                <Icon
                  name="exclamationmark.circle.fill"
                  tint={theme.colors.red}
                  size={12}
                  weight="regular"
                />
                <RNText
                  style={{
                    flex: 1,
                    fontFamily: fontFamilies.medium,
                    fontSize: 12,
                    color: theme.colors.redText,
                  }}
                >
                  {error}
                </RNText>
              </View>
            ) : null}

            <LabeledInput
              label="NEW PASSWORD"
              placeholder="At least 8 characters"
              value={newPassword}
              onChangeText={setNewPassword}
              secure
            />
            <LabeledInput
              label="CONFIRM PASSWORD"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secure
            />

            <Pressable
              onPress={handleSubmit}
              disabled={loading || !newPassword || !confirmPassword}
              style={({ pressed }) => ({
                marginTop: theme.spacing.sm,
                paddingVertical: theme.spacing.md + 2,
                alignItems: 'center',
                borderRadius: theme.radii.md,
                backgroundColor:
                  !newPassword || !confirmPassword
                    ? withOpacity(theme.colors.primary, 0.4)
                    : theme.colors.primary,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <RNText style={{ fontFamily: fontFamilies.bold, fontSize: 15, color: '#FFFFFF' }}>
                  Update Password
                </RNText>
              )}
            </Pressable>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

function LabeledInput({
  label,
  placeholder,
  value,
  onChangeText,
  secure,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (s: string) => void;
  secure?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <RNText
        style={{
          fontFamily: fontFamilies.bold,
          fontSize: 10,
          letterSpacing: 0.5,
          color: theme.colors.slate,
        }}
      >
        {label}
      </RNText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secure}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.slate}
        autoCapitalize="none"
        autoCorrect={false}
        style={{
          fontFamily: fontFamilies.medium,
          fontSize: 14,
          color: theme.colors.ink,
          padding: 12,
          backgroundColor: withOpacity(theme.colors.mist, 0.5),
          borderRadius: theme.radii.md,
        }}
      />
    </View>
  );
}

/**
 * "Hide my name on public pages" (Customize Design, 218): initials instead of your name on pool
 * landing pages and TV boards. The website's Profile → Account has the same switch. Not shown until
 * the setting is read, so it never flips from a guess.
 */
function PublicNameRow() {
  const [hide, setHide] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    fetchPublicName()
      .then((r) => live && setHide(r.hide))
      .catch(() => live && setHide(null));
    return () => {
      live = false;
    };
  }, []);
  if (hide === null) return null;
  const toggle = async () => {
    const next = !hide;
    setSaving(true);
    try {
      setHide((await savePublicName(next)).hide);
    } catch (e) {
      Alert.alert('That didn’t work', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <NotificationRow
        option={{ key: 'hide_name', label: 'Hide my name on public pages', desc: 'Shows your initials instead', icon: 'eye.slash' }}
        enabled={hide}
        updating={saving}
        onToggle={toggle}
      />
      <SettingsDivider />
    </>
  );
}
