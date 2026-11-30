import * as React from 'react';
import { Link } from 'react-router';
import {
  ArrowDownUp,
  Download,
  Edit3,
  KeyRound,
  LogOut,
  Mail,
  Moon,
  Puzzle,
  RotateCcw,
  Shield,
  Sliders,
  Sun,
  Target,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import {
  COMMON_TIMEZONES,
  DEFAULT_TIMEZONE,
  DeleteAccountSchema,
  Platform,
  ProfileVisibility,
  SocialActivityType,
} from '@codecrush/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  Input,
  Label,
  SegmentedControl,
  SelectMenu,
  Skeleton,
  Switch,
} from '@codecrush/ui';
import { PasswordField } from '@/features/auth/components/PasswordField';
import {
  useActiveSessionsQuery,
  useDeleteAccountMutation,
  useExportMyDataMutation,
  useLogoutMutation,
  useRequestEmailChangeMutation,
  useResendVerificationMutation,
  useRevokeOtherSessionsMutation,
  useRevokeSessionMutation,
  useUpdateProfileMutation,
} from '@/features/auth/hooks/useAuth';
import { useAuthStore } from '@/features/auth/store/authStore';
import { useDemoGameStore } from '@/features/demo/store/demoGameStore';
import { ExtensionPairingCard } from '@/features/extensions/components/ExtensionPairingCard';
import {
  useDailyGoalQuery,
  useUpdateDailyGoalMutation,
  useUpdateTimezoneMutation,
} from '@/features/gamification/hooks/useGamification';
import { CodeforcesConnectionCard } from '@/features/platforms/components/CodeforcesConnectionCard';
import { LeetCodeConnectionCard } from '@/features/platforms/components/LeetCodeConnectionCard';
import {
  useConnectCodeforcesMutation,
  useConnectLeetCodeMutation,
  useDisconnectPlatformMutation,
  usePlatformAccountsQuery,
  useSyncCodeforcesMutation,
} from '@/features/platforms/hooks/usePlatformAccounts';
import { useSettingsStore } from '@/features/settings/store/settingsStore';

export function SettingsPage() {
  const authUser = useAuthStore((state) => state.user);
  const logoutMutation = useLogoutMutation();
  const themeMode = useSettingsStore((state) => state.themeMode);
  const setThemeMode = useSettingsStore((state) => state.setThemeMode);
  const soundEnabled = useSettingsStore((state) => state.soundEnabled);
  const setSoundEnabled = useSettingsStore((state) => state.setSoundEnabled);
  const reducedMotion = useSettingsStore((state) => state.reducedMotion);
  const setReducedMotion = useSettingsStore((state) => state.setReducedMotion);
  const mapDirection = useSettingsStore((state) => state.mapDirection);
  const setMapDirection = useSettingsStore((state) => state.setMapDirection);
  const showLockedHints = useSettingsStore((state) => state.showLockedHints);
  const setShowLockedHints = useSettingsStore((state) => state.setShowLockedHints);

  const resetDemoProgression = useDemoGameStore((state) => state.resetDemoProgression);
  const [confirmResetOpen, setConfirmResetOpen] = React.useState(false);
  const [resetMessage, setResetMessage] = React.useState<string | null>(null);

  const platformAccountsQuery = usePlatformAccountsQuery(Boolean(authUser));
  const connectLeetCode = useConnectLeetCodeMutation();
  const connectCodeforces = useConnectCodeforcesMutation();
  const syncCodeforces = useSyncCodeforcesMutation();
  const disconnectPlatform = useDisconnectPlatformMutation();

  const dailyGoalQuery = useDailyGoalQuery(Boolean(authUser));
  const updateDailyGoalMutation = useUpdateDailyGoalMutation();
  const updateTimezoneMutation = useUpdateTimezoneMutation();
  const [goalFeedback, setGoalFeedback] = React.useState<string | null>(null);
  const [privacyFeedback, setPrivacyFeedback] = React.useState<string | null>(null);
  const [securityFeedback, setSecurityFeedback] = React.useState<string | null>(null);
  const [securityError, setSecurityError] = React.useState<string | null>(null);
  const [newEmailInput, setNewEmailInput] = React.useState('');
  const [emailChangePassword, setEmailChangePassword] = React.useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [deletePassword, setDeletePassword] = React.useState('');
  const [deleteConfirmText, setDeleteConfirmText] = React.useState('');
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const updateProfileMutation = useUpdateProfileMutation();
  const activeSessionsQuery = useActiveSessionsQuery(Boolean(authUser));
  const revokeSessionMutation = useRevokeSessionMutation();
  const revokeOtherSessionsMutation = useRevokeOtherSessionsMutation();
  const resendVerificationMutation = useResendVerificationMutation();
  const requestEmailChangeMutation = useRequestEmailChangeMutation();
  const exportDataMutation = useExportMyDataMutation();
  const deleteAccountMutation = useDeleteAccountMutation();

  const activeDailyGoalTarget = dailyGoalQuery.data?.target ?? authUser?.dailyGoalTarget ?? 1;
  const activeTimezone = dailyGoalQuery.data?.timezone ?? authUser?.timezone ?? DEFAULT_TIMEZONE;
  const timezoneOptions = React.useMemo(() => {
    const zones = new Set<string>(COMMON_TIMEZONES);
    if (activeTimezone) zones.add(activeTimezone);
    return [...zones].map((tz) => ({ value: tz, label: tz }));
  }, [activeTimezone]);

  const handleConfirmReset = () => {
    resetDemoProgression();
    setConfirmResetOpen(false);
    setResetMessage('Demo progression restored to Levels 1-5 completed and Level 6 current.');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)]">
          Game Settings
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Customize visual theme, accessibility motion preferences, map scroll layout, and Phase 1
          demo state.
        </p>
      </div>

      {resetMessage ? (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-3 text-sm font-semibold text-[var(--text-primary)]"
        >
          {resetMessage}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserIcon className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
            <span>Account &amp; Session</span>
          </CardTitle>
          <CardDescription>
            Manage your authenticated CodeCrush account and active refresh session.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[var(--text-primary)]">
              {authUser?.displayName ?? authUser?.username} (@{authUser?.username})
            </p>
            <p className="text-xs text-[var(--text-secondary)]">{authUser?.email}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/profile/edit">
              <Button variant="outline" size="sm">
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                <span>Edit Profile</span>
              </Button>
            </Link>
            <Button
              variant="destructive"
              size="sm"
              isLoading={logoutMutation.isPending}
              onClick={() => logoutMutation.mutate()}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sliders className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
            <span>Visual &amp; Map Preferences</span>
          </CardTitle>
          <CardDescription>
            Applied immediately across all pages and persisted locally.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">Color Theme</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Switch between bright daylight porcelain and dark obsidian night mode.
              </p>
            </div>
            <SegmentedControl
              ariaLabel="Color theme"
              value={themeMode}
              onChange={setThemeMode}
              options={[
                {
                  value: 'light',
                  label: 'Light',
                  icon: <Sun className="h-4 w-4" aria-hidden="true" />,
                },
                {
                  value: 'dark',
                  label: 'Dark',
                  icon: <Moon className="h-4 w-4" aria-hidden="true" />,
                },
              ]}
            />
          </div>

          <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">Saga Map Direction</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Choose whether Level 1 starts at the top or ascends from bottom to summit.
              </p>
            </div>
            <SegmentedControl
              ariaLabel="Saga map direction"
              value={mapDirection}
              onChange={setMapDirection}
              options={[
                {
                  value: 'top-to-bottom',
                  label: '1 to 100',
                  icon: <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />,
                },
                {
                  value: 'bottom-to-top',
                  label: 'Summit Ascent',
                  icon: <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />,
                },
              ]}
            />
          </div>

          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
            <Switch
              checked={reducedMotion}
              onCheckedChange={setReducedMotion}
              label="Reduce Map Animations"
              description="Disables floating current-node bounce and hover scale transitions."
            />
            <Switch
              checked={showLockedHints}
              onCheckedChange={setShowLockedHints}
              label="Locked Level Tooltips"
              description="Show prerequisite tooltips when hovering or focusing locked levels."
            />
            <Switch
              checked={soundEnabled}
              onCheckedChange={setSoundEnabled}
              label="Tactile Feedback Cues"
              description="Prepare subtle audio feedback hooks for future phases."
            />
          </div>
        </CardContent>
      </Card>

      {authUser ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="h-5 w-5 text-emerald-500" aria-hidden="true" />
              <span>Daily Coding Goal &amp; Streak Timezone</span>
            </CardTitle>
            <CardDescription>
              Daily coding goals and consecutive calendar-day streaks reset at midnight in your
              configured IANA timezone.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {goalFeedback ? (
              <div
                role="status"
                className="rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
              >
                {goalFeedback}
              </div>
            ) : null}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Daily Problem Goal
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Choose how many solved problems complete your daily goal.
                </p>
              </div>
              <SegmentedControl
                ariaLabel="Daily coding goal"
                value={String(activeDailyGoalTarget)}
                onChange={(val) => {
                  const target = Number(val);
                  setGoalFeedback(null);
                  updateDailyGoalMutation.mutate(target, {
                    onSuccess: () =>
                      setGoalFeedback(`Updated daily coding goal to ${target} problem(s).`),
                  });
                }}
                options={[
                  { value: '1', label: '1 / day' },
                  { value: '2', label: '2 / day' },
                  { value: '3', label: '3 / day' },
                  { value: '5', label: '5 / day' },
                ]}
              />
            </div>

            <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Streak Calendar Timezone
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Current active zone: {activeTimezone}
                </p>
              </div>
              <div className="w-full sm:w-64">
                <SelectMenu
                  ariaLabel="Streak timezone"
                  value={activeTimezone}
                  onChange={(tz) => {
                    setGoalFeedback(null);
                    updateTimezoneMutation.mutate(tz, {
                      onSuccess: () => setGoalFeedback(`Updated streak timezone to ${tz}.`),
                    });
                  }}
                  options={timezoneOptions}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {authUser ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
              <span>Social Privacy &amp; Leaderboard Visibility</span>
            </CardTitle>
            <CardDescription>
              Control who can inspect your coding profile, leaderboard rankings, and friend activity
              events.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {privacyFeedback ? (
              <div
                role="status"
                className="rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
              >
                {privacyFeedback}
              </div>
            ) : null}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Profile Visibility
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Private profiles cannot be opened even by accepted friends.
                </p>
              </div>
              <SegmentedControl
                ariaLabel="Profile visibility"
                value={authUser.profileVisibility ?? ProfileVisibility.PUBLIC}
                onChange={(val) => {
                  const vis = val as ProfileVisibility;
                  setPrivacyFeedback(null);
                  updateProfileMutation.mutate(
                    { profileVisibility: vis },
                    {
                      onSuccess: () => setPrivacyFeedback(`Profile visibility updated to ${vis}.`),
                    },
                  );
                }}
                options={[
                  { value: ProfileVisibility.PUBLIC, label: 'Public' },
                  { value: ProfileVisibility.FRIENDS_ONLY, label: 'Friends Only' },
                  { value: ProfileVisibility.PRIVATE, label: 'Private' },
                ]}
              />
            </div>

            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <Switch
                checked={authUser.showOnLeaderboard ?? true}
                onCheckedChange={(checked) => {
                  setPrivacyFeedback(null);
                  updateProfileMutation.mutate(
                    { showOnLeaderboard: checked },
                    {
                      onSuccess: () =>
                        setPrivacyFeedback(
                          checked
                            ? 'Public leaderboard ranking enabled.'
                            : 'Opted out of public leaderboards.',
                        ),
                    },
                  );
                }}
                label="Participate in Public Leaderboards"
                description="Opt out to hide your profile from global, weekly, and friends leaderboards."
              />

              <Switch
                checked={authUser.shareActivityFeed ?? true}
                onCheckedChange={(checked) => {
                  setPrivacyFeedback(null);
                  updateProfileMutation.mutate(
                    { shareActivityFeed: checked },
                    {
                      onSuccess: () =>
                        setPrivacyFeedback(
                          checked
                            ? 'Friend activity sharing enabled.'
                            : 'Friend activity sharing disabled.',
                        ),
                    },
                  );
                }}
                label="Share Progress on Friends Activity Feed"
                description="Controls whether level clears and achievements appear in friends' feeds."
              />

              <Switch
                checked={
                  !(authUser.hiddenActivityTypes ?? []).includes(
                    SocialActivityType.ACHIEVEMENT_UNLOCKED,
                  )
                }
                onCheckedChange={(showAch) => {
                  const current = new Set(authUser.hiddenActivityTypes ?? []);
                  if (showAch) current.delete(SocialActivityType.ACHIEVEMENT_UNLOCKED);
                  else current.add(SocialActivityType.ACHIEVEMENT_UNLOCKED);
                  updateProfileMutation.mutate(
                    { hiddenActivityTypes: [...current] },
                    {
                      onSuccess: () =>
                        setPrivacyFeedback('Updated activity feed category filter preferences.'),
                    },
                  );
                }}
                label="Share Unlocked Achievement Events"
                description="Toggle individual sharing of achievement unlock milestones."
              />
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Puzzle className="h-5 w-5 text-[var(--status-info)]" aria-hidden="true" />
            <span>Platform Connections</span>
          </CardTitle>
          <CardDescription>
            Link your LeetCode username and Codeforces handle for automatic submission tracking
            without installing any extension (Chrome extension pairing is optional).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {platformAccountsQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-32 w-full rounded-[var(--radius-lg)]" />
              <Skeleton className="h-32 w-full rounded-[var(--radius-lg)]" />
            </div>
          ) : platformAccountsQuery.data ? (
            <>
              <LeetCodeConnectionCard
                account={platformAccountsQuery.data.leetcode}
                isConnecting={connectLeetCode.isPending}
                isDisconnecting={disconnectPlatform.isPending}
                onConnect={(username) => connectLeetCode.mutateAsync(username)}
                onDisconnect={() => disconnectPlatform.mutateAsync(Platform.LEETCODE)}
              />
              <CodeforcesConnectionCard
                account={platformAccountsQuery.data.codeforces}
                isConnecting={connectCodeforces.isPending}
                isSyncing={syncCodeforces.isPending}
                isDisconnecting={disconnectPlatform.isPending}
                onConnect={(handle) => connectCodeforces.mutateAsync(handle)}
                onSync={() => syncCodeforces.mutateAsync()}
                onDisconnect={() => disconnectPlatform.mutateAsync(Platform.CODEFORCES)}
              />
            </>
          ) : (
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 text-sm text-[var(--text-secondary)]">
              Unable to load platform connections right now.
            </div>
          )}

          <ExtensionPairingCard enabled={Boolean(authUser)} />
        </CardContent>
      </Card>

      {authUser ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
              <span>Security, Verification &amp; Data Privacy</span>
            </CardTitle>
            <CardDescription>
              Manage email verification, active refresh sessions, data export archives, or permanent
              account deletion.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {securityFeedback ? (
              <div
                role="status"
                className="rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)]"
              >
                {securityFeedback}
              </div>
            ) : null}
            {securityError ? (
              <div
                role="alert"
                className="rounded-[var(--radius-md)] border border-red-500/40 bg-[var(--action-destructive-tint)] px-4 py-2.5 text-xs font-semibold text-[var(--action-destructive)]"
              >
                {securityError}
              </div>
            ) : null}

            <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[var(--text-primary)]">Email Status</span>
                  <Badge variant={authUser.emailVerified ? 'success' : 'warning'}>
                    {authUser.emailVerified ? 'Verified' : 'Unverified'}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Primary email: {authUser.email}
                  {authUser.pendingEmail ? ` (pending change to ${authUser.pendingEmail})` : ''}
                </p>
              </div>
              {!authUser.emailVerified ? (
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={resendVerificationMutation.isPending}
                  onClick={() => {
                    setSecurityError(null);
                    setSecurityFeedback(null);
                    resendVerificationMutation.mutate(undefined, {
                      onSuccess: (res) => setSecurityFeedback(res.message),
                      onError: (err) =>
                        setSecurityError(
                          err instanceof Error
                            ? err.message
                            : 'Unable to trigger email verification.',
                        ),
                    });
                  }}
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <span>Resend Verification</span>
                </Button>
              ) : null}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSecurityError(null);
                setSecurityFeedback(null);
                requestEmailChangeMutation.mutate(
                  { newEmail: newEmailInput, currentPassword: emailChangePassword },
                  {
                    onSuccess: (res) => {
                      setSecurityFeedback(res.message);
                      setNewEmailInput('');
                      setEmailChangePassword('');
                    },
                    onError: (err) =>
                      setSecurityError(
                        err instanceof Error ? err.message : 'Unable to request email change.',
                      ),
                  },
                );
              }}
              className="grid grid-cols-1 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-4 sm:grid-cols-3 sm:items-end"
            >
              <div className="space-y-1.5">
                <Label htmlFor="change-email-input">New Email Address</Label>
                <Input
                  id="change-email-input"
                  type="email"
                  value={newEmailInput}
                  onChange={(e) => setNewEmailInput(e.target.value)}
                  placeholder="new-email@example.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="change-email-password">Current Password</Label>
                <PasswordField
                  id="change-email-password"
                  value={emailChangePassword}
                  onChange={(e) => setEmailChangePassword(e.target.value)}
                  placeholder="Confirm current password"
                />
              </div>
              <Button
                type="submit"
                variant="secondary"
                isLoading={requestEmailChangeMutation.isPending}
              >
                Request Email Change
              </Button>
            </form>

            <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    Active Refresh Sessions
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Revoke individual browser sessions or sign out everywhere else.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={revokeOtherSessionsMutation.isPending}
                  onClick={() => {
                    revokeOtherSessionsMutation.mutate(undefined, {
                      onSuccess: (res) =>
                        setSecurityFeedback(`Revoked ${res.revokedCount} other session(s).`),
                    });
                  }}
                >
                  Revoke Other Sessions
                </Button>
              </div>
              {activeSessionsQuery.isLoading ? (
                <Skeleton className="h-14 w-full rounded-[var(--radius-md)]" />
              ) : activeSessionsQuery.data && activeSessionsQuery.data.length > 0 ? (
                <ul className="space-y-2">
                  {activeSessionsQuery.data.map((sess) => (
                    <li
                      key={sess.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-semibold text-[var(--text-primary)]">
                          {sess.userAgent ? sess.userAgent.slice(0, 64) : 'Web Browser Session'}{' '}
                          {sess.isCurrent ? '(Current)' : ''}
                        </p>
                        <p className="text-[var(--text-muted)]">
                          Network: {sess.ipPrefix ?? 'Unknown'} | Last active:{' '}
                          {new Date(sess.lastUsedAt).toLocaleString()}
                        </p>
                      </div>
                      {!sess.isCurrent ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => revokeSessionMutation.mutate(sess.id)}
                        >
                          Revoke
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  No additional active refresh sessions listed.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Account Data Controls
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Download a JSON archive of your profile and completions, or permanently delete
                  your account.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={exportDataMutation.isPending}
                  onClick={() => {
                    setSecurityError(null);
                    exportDataMutation.mutate(undefined, {
                      onSuccess: (bundle) => {
                        const blob = new Blob([JSON.stringify(bundle, null, 2)], {
                          type: 'application/json',
                        });
                        const url = URL.createObjectURL(blob);
                        const anchor = document.createElement('a');
                        anchor.href = url;
                        anchor.download = `codecrush-export-${authUser.username}.json`;
                        anchor.click();
                        URL.revokeObjectURL(url);
                        setSecurityFeedback('Downloaded your CodeCrush data export archive.');
                      },
                      onError: (err) =>
                        setSecurityError(
                          err instanceof Error ? err.message : 'Unable to export account data.',
                        ),
                    });
                  }}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download My Data</span>
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    setDeleteError(null);
                    setDeleteDialogOpen(true);
                  }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Delete Account</span>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Demo Progression Storage</CardTitle>
          <CardDescription>
            Reset your local browser simulation back to Levels 1-5 completed and Level 6 current.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" onClick={() => setConfirmResetOpen(true)}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Reset Demo Progression</span>
          </Button>
        </CardContent>
      </Card>

      <Dialog
        open={confirmResetOpen}
        onOpenChange={setConfirmResetOpen}
        title="Reset Demo Progression?"
        description="This clears local simulated progress and restores the default demo state (Levels 1-5 completed, Level 6 unlocked and current)."
      >
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="outline" onClick={() => setConfirmResetOpen(false)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleConfirmReset}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Reset Demo Progression</span>
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Permanently Delete CodeCrush Account?"
        description="This revokes all sessions and browser extensions, disconnects platforms, deletes your avatar and social links, and anonymizes your account per our retention policy. This action cannot be undone."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setDeleteError(null);
            const parsed = DeleteAccountSchema.safeParse({
              currentPassword: deletePassword,
              confirmationText: deleteConfirmText,
            });
            if (!parsed.success) {
              setDeleteError(parsed.error.issues[0]?.message ?? 'Invalid deletion confirmation.');
              return;
            }
            deleteAccountMutation.mutate(parsed.data, {
              onError: (err) =>
                setDeleteError(err instanceof Error ? err.message : 'Unable to delete account.'),
            });
          }}
          className="space-y-4 pt-2"
        >
          {deleteError ? (
            <div
              role="alert"
              className="rounded-[var(--radius-md)] border border-red-500/40 bg-[var(--action-destructive-tint)] px-3 py-2 text-xs font-semibold text-[var(--action-destructive)]"
            >
              {deleteError}
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="delete-account-password" requiredMark>
              Current Password
            </Label>
            <PasswordField
              id="delete-account-password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="delete-account-confirm" requiredMark>
              Type DELETE MY ACCOUNT to confirm
            </Label>
            <Input
              id="delete-account-confirm"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE MY ACCOUNT"
            />
          </div>
          <div className="flex justify-end gap-3 pt-1">
            <Button type="button" variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" isLoading={deleteAccountMutation.isPending}>
              Confirm Permanent Deletion
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
