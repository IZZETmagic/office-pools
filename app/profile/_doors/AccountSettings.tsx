'use client'

// Profile → Account (the hub's settings door): profile details, security, blocked members,
// appearance and deleting the account. Moved as it was from the old Account tab
// (app/profile/ProfilePage.tsx, retired 2026-12-19) — less the email switches, which are their own
// door now, Profile → Notifications, as in the app.

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Card } from '@/components/ui/Card'
import { Icon } from '@/components/ui/Icon'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { FormField } from '@/components/ui/FormField'
import { Alert } from '@/components/ui/Alert'
import { useToast } from '@/components/ui/Toast'
import { useTheme } from '@/components/ThemeProvider'

export type AccountProfile = {
  user_id: string
  username: string
  full_name: string | null
  email: string
}
type Profile = AccountProfile

/** A thrown value's message. Supabase throws its own error objects as well as Errors. */
function errorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') return err.message
  return ''
}

export function AccountSettings({ profile }: { profile: AccountProfile }) {
  const supabase = createClient()
  const router = useRouter()
  return <AccountSettingsTab profile={profile} supabase={supabase} router={router} />
}

/**
 * "Hide my name on public pages" (Customize Design, 218): initials instead of your name on pool
 * landing pages and TV boards. The app's Profile → Account → Privacy has the same switch. Hidden
 * until the setting is read, so it never flips from a guess.
 */
function PublicNameCard() {
  const { showToast } = useToast()
  const [hide, setHide] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    let live = true
    fetch('/api/me/public-name', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { hide?: boolean } | null) => live && setHide(typeof j?.hide === 'boolean' ? j.hide : null))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  if (hide === null) return null
  const toggle = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/me/public-name', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hide: !hide }),
      })
      const j = (await res.json().catch(() => ({}))) as { hide?: boolean; error?: string }
      if (!res.ok || typeof j.hide !== 'boolean') throw new Error(j.error ?? 'Could not save. Try again.')
      setHide(j.hide)
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not save. Try again.', 'error')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Card>
      <div className="flex items-center gap-3 mb-4">
        <div className="w-8 h-8 rounded-control bg-primary-50 flex items-center justify-center">
          <Icon name="eye.slash" size={16} weight="semibold" className="text-primary-text" />
        </div>
        <h4 className="text-base font-semibold text-ink">Public pages</h4>
      </div>
      <div className="flex items-center justify-between gap-3 bg-snow rounded-control p-4">
        <div>
          <p className="text-sm font-medium text-ink">Hide my name on public pages</p>
          <p className="text-xs text-muted mt-0.5">Shows your initials instead</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={hide}
          aria-label="Hide my name on public pages"
          disabled={saving}
          onClick={toggle}
          className={`relative h-[30px] w-[52px] shrink-0 rounded-pill transition-colors disabled:opacity-60 ${hide ? 'bg-success-fill' : 'bg-silver'}`}
        >
          <span className={`absolute top-[3px] h-6 w-6 rounded-pill bg-white shadow transition-[left] ${hide ? 'left-[25px]' : 'left-[3px]'}`} />
        </button>
      </div>
    </Card>
  )
}

/**
 * Blocked members (158) — where a block is undone. Blocking happens from a message's menu in
 * Banter. RLS returns only the viewer's own rows; the people listed are never told.
 */
function BlockedMembersCard({ supabase }: { supabase: ReturnType<typeof createClient> }) {
  const { showToast } = useToast()
  const [rows, setRows] = useState<{ userId: string; name: string; username: string | null }[] | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    supabase
      .from('user_blocks')
      .select('blocked_id, created_at, users!user_blocks_blocked_id_fkey(full_name, username)')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return
        if (error) { console.error('Failed to load blocked members:', error); setRows([]); return }
        type Row = { blocked_id: string; users: { full_name: string | null; username: string | null } | null }
        setRows(((data ?? []) as unknown as Row[]).map(r => ({
          userId: r.blocked_id,
          name: r.users?.full_name || r.users?.username || 'Member',
          username: r.users?.username ?? null,
        })))
      })
    return () => { active = false }
  }, [supabase])

  async function unblock(userId: string) {
    setBusyId(userId)
    const { error } = await supabase.from('user_blocks').delete().eq('blocked_id', userId)
    setBusyId(null)
    if (error) { showToast('Could not unblock. Try again.', 'error'); return }
    setRows(prev => (prev ?? []).filter(r => r.userId !== userId))
  }

  return (
    <Card>
      <div className="flex items-center gap-3 mb-2">
        <div className="w-8 h-8 rounded-control bg-primary-50 flex items-center justify-center">
          <Icon name="person.crop.circle.badge.xmark" size={16} weight="semibold" className="text-primary-text" />
        </div>
        <h4 className="text-base font-semibold text-ink">Blocked members</h4>
      </div>
      <p className="text-xs text-muted mb-4">
        You don’t see messages or get notifications from people you’ve blocked, in any pool. They aren’t told,
        and they aren’t told if you unblock them.
      </p>
      {rows === null ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <div className="bg-snow rounded-control p-4 text-sm text-muted">You haven’t blocked anyone.</div>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map(r => (
            <div key={r.userId} className="flex items-center justify-between bg-snow rounded-control p-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink truncate">{r.name}</p>
                {r.username && <p className="text-xs text-muted mt-0.5">@{r.username}</p>}
              </div>
              <Button variant="outline" size="sm" onClick={() => void unblock(r.userId)} loading={busyId === r.userId} loadingText="Unblocking...">
                Unblock
              </Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

function AccountSettingsTab({
  profile,
  supabase,
  router,
}: {
  profile: Profile
  supabase: ReturnType<typeof createClient>
  router: ReturnType<typeof useRouter>
}) {
  const { colorMode, setColorMode } = useTheme()
  const { showToast } = useToast()

  // Profile editing state
  const [profileEditing, setProfileEditing] = useState(false)
  const [username, setUsername] = useState(profile.username)
  const [fullName, setFullName] = useState(profile.full_name ?? '')
  const [email, setEmail] = useState(profile.email)
  /** Asked for, not yet confirmed. The profile keeps the old one until the link is opened. */
  const [emailToConfirm, setEmailToConfirm] = useState<string | null>(null)
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle')

  const usernameChanged = username !== profile.username
  const emailChanged = email !== profile.email
  const hasProfileChanges =
    usernameChanged ||
    emailChanged ||
    fullName !== (profile.full_name ?? '')

  async function checkUsername(value: string) {
    if (value === profile.username) {
      setUsernameStatus('idle')
      return
    }
    if (value.length < 3) {
      setUsernameStatus('idle')
      return
    }
    setUsernameStatus('checking')
    const { data } = await supabase
      .from('users')
      .select('user_id')
      .eq('username', value)
      .single()
    setUsernameStatus(data ? 'taken' : 'available')
  }

  async function handleProfileSave(): Promise<boolean> {
    setProfileError(null)

    if (!username || username.length < 3 || username.length > 20) {
      setProfileError('Username must be 3-20 characters.')
      return false
    }
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
      setProfileError('Username can only contain letters, numbers, and underscores.')
      return false
    }
    if (usernameStatus === 'taken') {
      setProfileError('That username is already taken.')
      return false
    }

    if (emailChanged && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setProfileError('Please enter a valid email address.')
      return false
    }

    setProfileSaving(true)

    try {
      const { error: profileErr } = await supabase
        .from('users')
        .update({
          username,
          full_name: fullName || null,
          // ⚠⚠ `avatar_colour` IS DELIBERATELY NOT WRITTEN HERE ANY MORE. The swatch row that
          // used to sit in this form is gone — the avatar builder's seventh step owns that
          // column now — and leaving the write behind would have been worse than dead code: it
          // sent state initialised at MOUNT, so a member who changed their colour in the builder
          // and then saved their username from an older copy of this page would have silently
          // reverted it. One writer, and it is the one with the UI.
        })
        .eq('user_id', profile.user_id)

      if (profileErr) throw profileErr

      if (emailChanged) {
        const { error: emailError } = await supabase.auth.updateUser({
          email,
        })
        if (emailError) throw emailError
        setEmailToConfirm(email)
        showToast(`Check ${email} to confirm.`, 'success')
      } else {
        showToast('Profile updated successfully!', 'success')
      }

      router.refresh()
      return true
    } catch (err: unknown) {
      setProfileError(errorMessage(err) || 'Failed to update profile.')
      return false
    } finally {
      setProfileSaving(false)
    }
  }

  // Password state
  const [showPasswordModal, setShowPasswordModal] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordLoading, setPasswordLoading] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)

  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleteConfirmation, setDeleteConfirmation] = useState('')
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  async function handlePasswordChange() {
    setPasswordError(null)

    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.')
      return
    }

    setPasswordLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      })
      if (error) throw error

      showToast('Password updated successfully!', 'success')
      setNewPassword('')
      setConfirmPassword('')
      setTimeout(() => setShowPasswordModal(false), 1500)
    } catch (err: unknown) {
      setPasswordError(errorMessage(err) || 'Failed to update password.')
    } finally {
      setPasswordLoading(false)
    }
  }

  async function handleDeleteAccount() {
    setDeleteError(null)
    setDeleteLoading(true)

    try {
      const response = await fetch('/api/account/delete', {
        method: 'DELETE',
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to delete account')
      }

      router.push('/account-deleted')
    } catch (err: unknown) {
      setDeleteError(errorMessage(err) || 'Failed to delete account.')
      setDeleteLoading(false)
    }
  }

  return (
    <div className="space-y-6" style={{ animation: 'fadeUp 0.3s ease both' }}>
      {/* Profile section */}
      <Card>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-control bg-primary-50 flex items-center justify-center">
            <Icon name="pencil.line" size={16} weight="semibold" className="text-primary-text" />
          </div>
          <h4 className="text-base font-semibold text-ink">Profile</h4>
        </div>

        {profileError && <Alert variant="error">{profileError}</Alert>}

        <div className="space-y-4">
          <FormField label="Username *" helperText={profileEditing ? "Letters, numbers, and underscores only (3-20 characters)" : undefined}>
            <div className="relative">
              <Input
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value)
                  setUsernameStatus('idle')
                }}
                onBlur={() => checkUsername(username)}
                maxLength={20}
                disabled={!profileEditing}
              />
              {profileEditing && usernameStatus === 'checking' && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">Checking...</span>
              )}
              {profileEditing && usernameStatus === 'available' && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-green-text font-medium">Available</span>
              )}
              {profileEditing && usernameStatus === 'taken' && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-red-text font-medium">Taken</span>
              )}
            </div>
          </FormField>

          <FormField label="Full Name">
            <Input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              maxLength={100}
              placeholder="Your full name"
              disabled={!profileEditing}
            />
          </FormField>

          <FormField label="Email" helperText={profileEditing && emailChanged ? "We'll send a link to confirm it" : undefined}>
            <Input
              type="email"
              value={profileEditing ? email : profile.email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="your@email.com"
              disabled={!profileEditing}
            />
            {!profileEditing && emailToConfirm && emailToConfirm !== profile.email && (
              <p className="text-xs text-amber-text mt-1 [overflow-wrap:anywhere]">Check {emailToConfirm} to confirm.</p>
            )}
          </FormField>

          {profileEditing ? (
            <div className="flex gap-3 pt-1 justify-end">
              <Button
                variant="gray"
                onClick={() => {
                  setUsername(profile.username)
                  setFullName(profile.full_name ?? '')
                  setEmail(profile.email)
                  setProfileError(null)
                  setUsernameStatus('idle')
                  setProfileEditing(false)
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  const success = await handleProfileSave()
                  if (success) setProfileEditing(false)
                }}
                disabled={profileSaving || !hasProfileChanges || usernameStatus === 'taken'}
                loading={profileSaving}
                loadingText="Saving..."
              >
                Save Changes
              </Button>
            </div>
          ) : (
            <div className="flex justify-end pt-1">
              <Button variant="outline" size="sm" onClick={() => {
                // The profile may have caught up with a confirmed change since this page opened
                setEmail(profile.email)
                setProfileEditing(true)
              }}>
                Edit Profile
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* Security section */}
      <Card>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-control bg-primary-50 flex items-center justify-center">
            <Icon name="lock.fill" size={16} weight="semibold" className="text-primary-text" />
          </div>
          <h4 className="text-base font-semibold text-ink">Security</h4>
        </div>
        <div className="flex items-center justify-between bg-snow rounded-control p-4">
          <div>
            <p className="text-sm font-medium text-ink">Password</p>
            <p className="text-xs text-muted mt-0.5">Change your account password</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setShowPasswordModal(true)}>
            Change Password
          </Button>
        </div>
      </Card>

      <PublicNameCard />

      <BlockedMembersCard supabase={supabase} />

      {/* ⭐ Appearance — DECISION 24 (2026-12-14): the ONLY place on the website
          to choose, and the same three choices, names and order as the app's
          Profile → Account → Appearance (mobile/lib/appearance.ts). The header
          buttons that used to cycle through these are gone. "Automatic" is
          stored as 'system', the value browsers already hold, so nobody's
          earlier choice is lost. */}
      <Card>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-control bg-accent-50 flex items-center justify-center">
            <Icon name="moon" size={16} weight="semibold" className="text-gold-text" />
          </div>
          <h4 className="text-base font-semibold text-ink">Appearance</h4>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 bg-snow rounded-control p-4">
          <div>
            <p className="text-sm font-medium text-ink">Light or dark</p>
            <p className="text-xs text-muted mt-0.5">
              {colorMode === 'system' ? 'Follows this device' :
               colorMode === 'dark' ? 'Always dark' : 'Always light'}
            </p>
          </div>
          <div className="flex gap-1" role="radiogroup" aria-label="Appearance">
            {([
              { mode: 'system', label: 'Automatic' },
              { mode: 'light', label: 'Light' },
              { mode: 'dark', label: 'Dark' },
            ] as const).map(({ mode, label }) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={colorMode === mode}
                onClick={() => setColorMode(mode)}
                className={`px-3 py-1.5 text-xs rounded-control font-medium transition-colors ${
                  colorMode === mode
                    ? 'bg-primary-fill text-on-primary'
                    : 'bg-silver text-ink hover:bg-muted/40'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Delete account */}
      <div className="flex justify-end">
        <Button
          variant="gray"
          onClick={() => setShowDeleteModal(true)}
          className="!bg-danger-fill !text-on-danger hover:!bg-danger-fill-pressed"
        >
          Delete My Account
        </Button>
      </div>

      {/* Password change modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
          <div className="bg-surface rounded-t-2xl sm:rounded-card shadow-xl dark:shadow-none dark:border dark:border-border-default sm:max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-border-subtle">
              <h3 className="text-lg font-bold text-ink">Change Password</h3>
              <button aria-label="Close"
                onClick={() => {
                  setShowPasswordModal(false)
                  setNewPassword('')
                  setConfirmPassword('')
                  setPasswordError(null)
                              }}
                className="text-muted hover:text-muted hover:bg-mist rounded-control p-1.5 transition-colors"
              >
                <Icon name="xmark" size={18} weight="semibold" />
              </button>
            </div>
            <div className="p-4 sm:p-6">
              {passwordError && <Alert variant="error">{passwordError}</Alert>}

              <div className="space-y-4">
                <FormField label="New Password *" helperText="Must be at least 8 characters">
                  <Input
                    autoComplete="new-password"
                    type="password"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                  />
                </FormField>
                <FormField label="Confirm New Password *">
                  <Input
                    autoComplete="new-password"
                    type="password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                  />
                </FormField>
              </div>

              <div className="flex gap-3 mt-6">
                <Button
                  variant="gray"
                  onClick={() => {
                    setShowPasswordModal(false)
                    setNewPassword('')
                    setConfirmPassword('')
                    setPasswordError(null)
                                  }}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handlePasswordChange}
                  disabled={passwordLoading || !newPassword || !confirmPassword}
                  loading={passwordLoading}
                  loadingText="Updating..."
                >
                  Update Password
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete account modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
          <div className="bg-surface rounded-t-2xl sm:rounded-card shadow-xl dark:shadow-none dark:border dark:border-border-default sm:max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-border-subtle">
              <h3 className="text-lg font-bold text-red-text">Delete Account</h3>
              <button aria-label="Close"
                onClick={() => {
                  setShowDeleteModal(false)
                  setDeleteConfirmation('')
                  setDeleteError(null)
                }}
                className="text-muted hover:text-muted hover:bg-mist rounded-control p-1.5 transition-colors"
              >
                <Icon name="xmark" size={18} weight="semibold" />
              </button>
            </div>
            <div className="p-4 sm:p-6">
              <div className="bg-danger-50 border border-danger-200 rounded-control p-4 mb-4">
                <p className="text-sm font-medium text-danger-800 mb-2">This action is permanent and will:</p>
                <ul className="text-sm text-danger-700 space-y-1">
                  <li className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 bg-danger-400 rounded-pill shrink-0" />
                    Delete all your predictions and scores
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 bg-danger-400 rounded-pill shrink-0" />
                    Remove you from all pools
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 bg-danger-400 rounded-pill shrink-0" />
                    Permanently delete your account and login
                  </li>
                </ul>
              </div>

              {deleteError && <Alert variant="error">{deleteError}</Alert>}

              <FormField
                label={`Type your username to confirm`}
                helperText={`Must type: ${profile.username}`}
              >
                <Input
                  type="text"
                  value={deleteConfirmation}
                  onChange={e => setDeleteConfirmation(e.target.value)}
                  placeholder={profile.username}
                />
              </FormField>

              <div className="flex gap-3 mt-6">
                <Button
                  variant="gray"
                  onClick={() => {
                    setShowDeleteModal(false)
                    setDeleteConfirmation('')
                    setDeleteError(null)
                  }}
                >
                  Cancel
                </Button>
                <Button
                  variant="gray"
                  onClick={handleDeleteAccount}
                  disabled={deleteLoading || deleteConfirmation !== profile.username}
                  loading={deleteLoading}
                  loadingText="Deleting..."
                  className="!bg-danger-fill !text-on-danger hover:!bg-danger-fill-pressed disabled:!bg-danger-300"
                >
                  I Understand, Delete My Account
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
