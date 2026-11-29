import * as React from 'react';
import { useLocation } from 'react-router';
import { Award, CheckCircle2, RefreshCw, ShieldAlert, Sliders, Wrench } from 'lucide-react';
import {
  DEFAULT_GAMIFICATION_CONFIG,
  type AchievementItem,
  type GamificationConfigSummary,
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
  SegmentedControl,
  Skeleton,
  Switch,
} from '@codecrush/ui';
import { AdminLayout } from '@/features/admin/components/AdminLayout';
import {
  useAdjustAdminUserXPMutation,
  useAdminAchievementsQuery,
  useAdminDiscrepanciesQuery,
  useAdminGamificationConfigQuery,
  useAdminUserReconciliationQuery,
  useReconcileAdminUserMutation,
  useResolveAdminDiscrepancyMutation,
  useUpdateAdminAchievementMutation,
  useUpdateAdminGamificationConfigMutation,
} from '@/features/gamification/hooks/useGamification';

type AdminGamificationTab = 'config' | 'achievements' | 'reconciliation';

export function AdminGamificationPage() {
  const location = useLocation();
  const initialTab: AdminGamificationTab = location.pathname.endsWith('/achievements')
    ? 'achievements'
    : location.pathname.endsWith('/reconciliation')
      ? 'reconciliation'
      : 'config';

  const [activeTab, setActiveTab] = React.useState<AdminGamificationTab>(initialTab);
  const configQuery = useAdminGamificationConfigQuery();
  const updateConfigMutation = useUpdateAdminGamificationConfigMutation();
  const achievementsQuery = useAdminAchievementsQuery();
  const updateAchievementMutation = useUpdateAdminAchievementMutation();
  const discrepanciesQuery = useAdminDiscrepanciesQuery();
  const resolveDiscrepancyMutation = useResolveAdminDiscrepancyMutation();
  const adjustXPMutation = useAdjustAdminUserXPMutation();
  const reconcileMutation = useReconcileAdminUserMutation();

  const [draftConfig, setDraftConfig] = React.useState<GamificationConfigSummary>(
    DEFAULT_GAMIFICATION_CONFIG,
  );
  const [configMessage, setConfigMessage] = React.useState<string | null>(null);
  const [configError, setConfigError] = React.useState<string | null>(null);

  const [editingAchievement, setEditingAchievement] = React.useState<AchievementItem | null>(null);
  const [editAchName, setEditAchName] = React.useState('');
  const [editAchDesc, setEditAchDesc] = React.useState('');
  const [editAchRewardXP, setEditAchRewardXP] = React.useState('0');
  const [editAchTarget, setEditAchTarget] = React.useState('1');

  const [lookupUserId, setLookupUserId] = React.useState('');
  const [selectedUserId, setSelectedUserId] = React.useState('');
  const reconciliationQuery = useAdminUserReconciliationQuery(selectedUserId);

  const [adjustUserId, setAdjustUserId] = React.useState('');
  const [adjustAmount, setAdjustAmount] = React.useState('25');
  const [adjustReason, setAdjustReason] = React.useState('');
  const [reconcileNotice, setReconcileNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (configQuery.data) {
      setDraftConfig(configQuery.data);
    }
  }, [configQuery.data]);

  async function handleSaveConfig(event: React.FormEvent) {
    event.preventDefault();
    setConfigError(null);
    setConfigMessage(null);

    try {
      await updateConfigMutation.mutateAsync({
        easyProblemXP: Number(draftConfig.easyProblemXP),
        mediumProblemXP: Number(draftConfig.mediumProblemXP),
        hardProblemXP: Number(draftConfig.hardProblemXP),
        levelCompletionBonusXP: Number(draftConfig.levelCompletionBonusXP),
        dailyFirstCompletionXP: Number(draftConfig.dailyFirstCompletionXP),
        dailyGoalBonusXP: Number(draftConfig.dailyGoalBonusXP),
        dailyGoalOptions: draftConfig.dailyGoalOptions,
        streakMilestones: draftConfig.streakMilestones,
        xpTiers: draftConfig.xpTiers,
        starThresholds: draftConfig.starThresholds,
      });
      setConfigMessage('Gamification reward rules updated and logged to Admin Audit Logs.');
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Unable to save configuration.');
    }
  }

  async function handleSaveAchievementEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!editingAchievement) return;
    await updateAchievementMutation.mutateAsync({
      id: editingAchievement.id,
      input: {
        name: editAchName.trim(),
        description: editAchDesc.trim(),
        rewardXP: Number(editAchRewardXP),
        targetValue: Number(editAchTarget),
      },
    });
    setEditingAchievement(null);
  }

  async function handleAdjustXP(event: React.FormEvent) {
    event.preventDefault();
    setReconcileNotice(null);
    await adjustXPMutation.mutateAsync({
      userId: adjustUserId.trim(),
      amount: Number(adjustAmount),
      reason: adjustReason.trim(),
    });
    setAdjustReason('');
    setReconcileNotice('Applied audited XP adjustment.');
  }

  return (
    <AdminLayout
      title="Gamification Rules & Reconciliation"
      description="Configure future XP rewards, experience tiers, streak milestones, achievement definitions, and review completion discrepancies."
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          ariaLabel="Admin gamification sections"
          value={activeTab}
          onChange={(val) => setActiveTab(val as AdminGamificationTab)}
          options={[
            { value: 'config', label: 'Rewards & Tiers' },
            { value: 'achievements', label: 'Achievements' },
            { value: 'reconciliation', label: 'Discrepancies & Audit' },
          ]}
        />
      </div>

      {activeTab === 'config' ? (
        configQuery.isLoading ? (
          <Skeleton className="h-64 w-full rounded-[var(--radius-xl)]" />
        ) : (
          <form onSubmit={(e) => void handleSaveConfig(e)} className="space-y-6">
            {configMessage ? (
              <div
                role="status"
                className="flex items-center gap-2 rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-3 text-xs font-semibold text-[var(--text-primary)]"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                <span>{configMessage}</span>
              </div>
            ) : null}

            {configError ? (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-[var(--radius-md)] border border-rose-500/40 bg-[var(--status-error-bg)] px-4 py-3 text-xs font-semibold text-[var(--status-error)]"
              >
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                <span>{configError}</span>
              </div>
            ) : null}

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sliders className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
                  <span>XP &amp; Bonus Configuration</span>
                </CardTitle>
                <CardDescription>
                  Changes apply to future reward events without altering historical XP ledger
                  entries.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(
                  [
                    ['easyProblemXP', 'Easy Problem XP'],
                    ['mediumProblemXP', 'Medium Problem XP'],
                    ['hardProblemXP', 'Hard Problem XP'],
                    ['levelCompletionBonusXP', 'Level Completion Bonus'],
                    ['dailyFirstCompletionXP', 'Daily First Completion Bonus'],
                    ['dailyGoalBonusXP', 'Daily Goal Bonus XP'],
                  ] as const
                ).map(([field, label]) => (
                  <label key={field} className="block space-y-1">
                    <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      {label}
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={draftConfig[field]}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          [field]: Number(e.target.value),
                        }))
                      }
                      className="h-10 w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-sm font-semibold text-[var(--text-primary)]"
                    />
                  </label>
                ))}
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Experience Tiers</CardTitle>
                  <CardDescription>Cumulative XP thresholds starting at 0 XP.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {draftConfig.xpTiers.map((tier, idx) => (
                    <div key={`${tier.name}-${idx}`} className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        aria-label={`Tier ${idx + 1} name`}
                        value={tier.name}
                        onChange={(e) =>
                          setDraftConfig((prev) => {
                            const next = [...prev.xpTiers];
                            next[idx] = { ...tier, name: e.target.value };
                            return { ...prev, xpTiers: next };
                          })
                        }
                        className="h-9 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text-primary)]"
                      />
                      <input
                        type="number"
                        min={0}
                        aria-label={`Tier ${idx + 1} min XP`}
                        value={tier.minXP}
                        onChange={(e) =>
                          setDraftConfig((prev) => {
                            const next = [...prev.xpTiers];
                            next[idx] = { ...tier, minXP: Number(e.target.value) };
                            return { ...prev, xpTiers: next };
                          })
                        }
                        className="h-9 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text-primary)]"
                      />
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Streak Milestones</CardTitle>
                  <CardDescription>Single-award milestone XP by consecutive days.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {draftConfig.streakMilestones.map((m, idx) => (
                    <div key={`${m.achievementCode}-${idx}`} className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min={1}
                        aria-label={`Milestone ${idx + 1} days`}
                        value={m.days}
                        onChange={(e) =>
                          setDraftConfig((prev) => {
                            const next = [...prev.streakMilestones];
                            next[idx] = { ...m, days: Number(e.target.value) };
                            return { ...prev, streakMilestones: next };
                          })
                        }
                        className="h-9 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text-primary)]"
                      />
                      <input
                        type="number"
                        min={0}
                        aria-label={`Milestone ${idx + 1} bonus XP`}
                        value={m.bonusXP}
                        onChange={(e) =>
                          setDraftConfig((prev) => {
                            const next = [...prev.streakMilestones];
                            next[idx] = { ...m, bonusXP: Number(e.target.value) };
                            return { ...prev, streakMilestones: next };
                          })
                        }
                        className="h-9 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text-primary)]"
                      />
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="primary" isLoading={updateConfigMutation.isPending}>
                Save Gamification Settings
              </Button>
            </div>
          </form>
        )
      ) : null}

      {activeTab === 'achievements' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-500" aria-hidden="true" />
              <span>Achievement Definitions</span>
            </CardTitle>
            <CardDescription>Activate or edit milestone criteria and XP rewards.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {achievementsQuery.isLoading ? (
              <Skeleton className="h-40 w-full rounded-[var(--radius-lg)]" />
            ) : (
              (achievementsQuery.data ?? []).map((ach) => (
                <div
                  key={ach.id}
                  className="flex flex-col justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-code text-xs font-bold text-[var(--text-muted)]">
                        {ach.code}
                      </span>
                      <span className="font-bold text-sm text-[var(--text-primary)]">
                        {ach.name}
                      </span>
                      <Badge variant="info">Target: {ach.targetValue}</Badge>
                      <Badge variant="success">+{ach.rewardXP} XP</Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{ach.description}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Switch
                      checked={ach.isActive}
                      onCheckedChange={(checked) =>
                        updateAchievementMutation.mutate({
                          id: ach.id,
                          input: { isActive: checked },
                        })
                      }
                      label={ach.isActive ? 'Active' : 'Disabled'}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingAchievement(ach);
                        setEditAchName(ach.name);
                        setEditAchDesc(ach.description);
                        setEditAchRewardXP(String(ach.rewardXP));
                        setEditAchTarget(String(ach.targetValue));
                      }}
                    >
                      Edit
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'reconciliation' ? (
        <div className="space-y-6">
          {reconcileNotice ? (
            <div
              role="status"
              className="rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-3 text-xs font-semibold text-[var(--text-primary)]"
            >
              {reconcileNotice}
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wrench className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
                <span>Player Ledger Audit &amp; Reconcile</span>
              </CardTitle>
              <CardDescription>
                Inspect XP balance consistency and trigger server-side progression reconciliation.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={lookupUserId}
                  onChange={(e) => setLookupUserId(e.target.value)}
                  placeholder="Enter player User ID (cuid)"
                  className="h-10 flex-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-sm text-[var(--text-primary)]"
                />
                <Button variant="outline" onClick={() => setSelectedUserId(lookupUserId.trim())}>
                  Inspect User
                </Button>
                <Button
                  variant="primary"
                  disabled={!selectedUserId || reconcileMutation.isPending}
                  onClick={() => selectedUserId && reconcileMutation.mutate(selectedUserId)}
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>Reconcile User</span>
                </Button>
              </div>

              {reconciliationQuery.data ? (
                <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 text-xs sm:grid-cols-4">
                  <div>
                    <p className="text-[var(--text-muted)]">User</p>
                    <p className="font-bold text-[var(--text-primary)]">
                      @{reconciliationQuery.data.username}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--text-muted)]">Persisted / Ledger XP</p>
                    <p className="font-bold text-[var(--text-primary)]">
                      {reconciliationQuery.data.persistedTotalXP} /{' '}
                      {reconciliationQuery.data.ledgerSumXP}
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--text-muted)]">Levels / Solves</p>
                    <p className="font-bold text-[var(--text-primary)]">
                      {reconciliationQuery.data.completedLevelsCount} lv |{' '}
                      {reconciliationQuery.data.completedProblemsCount} solves
                    </p>
                  </div>
                  <div>
                    <p className="text-[var(--text-muted)]">Streak</p>
                    <p className="font-bold text-[var(--text-primary)]">
                      {reconciliationQuery.data.currentStreak}d (max{' '}
                      {reconciliationQuery.data.longestStreak}d)
                    </p>
                  </div>
                </div>
              ) : null}

              <form
                onSubmit={(e) => void handleAdjustXP(e)}
                className="grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-4"
              >
                <input
                  type="text"
                  required
                  value={adjustUserId}
                  onChange={(e) => setAdjustUserId(e.target.value)}
                  placeholder="User ID"
                  className="h-9 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-sm"
                />
                <input
                  type="number"
                  required
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  placeholder="XP (+/-)"
                  className="h-9 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-sm"
                />
                <input
                  type="text"
                  required
                  minLength={3}
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Audit reason"
                  className="h-9 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-sm"
                />
                <Button type="submit" size="sm" isLoading={adjustXPMutation.isPending}>
                  Apply XP Adjustment
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Open Progression Discrepancies</CardTitle>
              <CardDescription>
                Recorded when completion rejections affect previously completed/unlocked levels.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {(discrepanciesQuery.data?.length ?? 0) === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  No open progression discrepancies require review.
                </p>
              ) : (
                discrepanciesQuery.data?.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-col justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1 text-xs">
                      <p className="font-bold text-[var(--text-primary)]">
                        @{d.username ?? d.userId} | Level {d.levelNumber ?? d.levelId}
                      </p>
                      <p className="text-[var(--text-secondary)]">{d.reason}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        resolveDiscrepancyMutation.mutate({
                          id: d.id,
                          resolutionNote: 'Reviewed by administrator',
                        })
                      }
                    >
                      Mark Resolved
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Dialog
        open={Boolean(editingAchievement)}
        onOpenChange={(open) => {
          if (!open) setEditingAchievement(null);
        }}
        title={`Edit Achievement: ${editingAchievement?.code ?? ''}`}
      >
        <form onSubmit={(e) => void handleSaveAchievementEdit(e)} className="space-y-3">
          <label className="block space-y-1 text-xs font-bold">
            <span>Name</span>
            <input
              type="text"
              value={editAchName}
              onChange={(e) => setEditAchName(e.target.value)}
              className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-sm"
            />
          </label>
          <label className="block space-y-1 text-xs font-bold">
            <span>Description</span>
            <input
              type="text"
              value={editAchDesc}
              onChange={(e) => setEditAchDesc(e.target.value)}
              className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-sm"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs font-bold">
              <span>Target Value</span>
              <input
                type="number"
                min={1}
                value={editAchTarget}
                onChange={(e) => setEditAchTarget(e.target.value)}
                className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs font-bold">
              <span>Reward XP</span>
              <input
                type="number"
                min={0}
                value={editAchRewardXP}
                onChange={(e) => setEditAchRewardXP(e.target.value)}
                className="h-9 w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 text-sm"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditingAchievement(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={updateAchievementMutation.isPending}>
              Save Changes
            </Button>
          </div>
        </form>
      </Dialog>
    </AdminLayout>
  );
}
