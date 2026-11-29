import * as React from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { Ban, CheckCircle2, Flag, Plus, Send, ShieldAlert, Trophy, Users } from 'lucide-react';
import {
  CompetitionStatus,
  CompetitionVerificationPolicy,
  CompetitionVisibility,
  Platform,
} from '@codecrush/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  SelectMenu,
  Skeleton,
} from '@codecrush/ui';
import { AdminLayout } from '@/features/admin/components/AdminLayout';
import { useAdminProblemsQuery } from '@/features/admin/hooks/useAdminQueries';
import {
  useAdjustAdminStandingMutation,
  useAdminCompetitionDetailQuery,
  useAdminCompetitionParticipantsQuery,
  useAdminCompetitionStandingsQuery,
  useAdminCompetitionsQuery,
  useAdminTournamentsQuery,
  useCancelAdminCompetitionMutation,
  useCreateAdminCompetitionMutation,
  useFinalizeAdminCompetitionMutation,
  usePublishAdminCompetitionMutation,
} from '@/features/social/hooks/useSocial';

export function AdminCompetitionsPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const isCreateMode = location.pathname.endsWith('/create');
  const compsQuery = useAdminCompetitionsQuery();
  const detailQuery = useAdminCompetitionDetailQuery(id && !isCreateMode ? id : '');
  const participantsQuery = useAdminCompetitionParticipantsQuery(id && !isCreateMode ? id : '');
  const standingsQuery = useAdminCompetitionStandingsQuery(id && !isCreateMode ? id : '');
  const tournamentsQuery = useAdminTournamentsQuery();
  const problemsQuery = useAdminProblemsQuery({ page: 1, pageSize: 60 });

  const createMut = useCreateAdminCompetitionMutation();
  const publishMut = usePublishAdminCompetitionMutation();
  const cancelMut = useCancelAdminCompetitionMutation();
  const finalizeMut = useFinalizeAdminCompetitionMutation();
  const adjustStandingMut = useAdjustAdminStandingMutation();

  const [title, setTitle] = React.useState('CodeCrush Weekly Sprint');
  const [description, setDescription] = React.useState(
    'Two-hour scheduled weekly competitive coding sprint.',
  );
  const [platform, setPlatform] = React.useState<Platform>(Platform.CODEFORCES);
  const [policy, setPolicy] = React.useState<CompetitionVerificationPolicy>(
    CompetitionVerificationPolicy.CODEFORCES_VERIFIED,
  );
  const [visibility, setVisibility] = React.useState<CompetitionVisibility>(
    CompetitionVisibility.PUBLIC,
  );
  const [selectedProblemIds, setSelectedProblemIds] = React.useState<string[]>([]);
  const [tournamentId, setTournamentId] = React.useState('');
  const [roundNumber, setRoundNumber] = React.useState('1');
  const [cancelReason, setCancelReason] = React.useState('');
  const [adjustUserId, setAdjustUserId] = React.useState('');
  const [adjustPoints, setAdjustPoints] = React.useState('100');
  const [adjustReason, setAdjustReason] = React.useState('');
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const availableProblems = React.useMemo(() => {
    const items = problemsQuery.data?.items ?? [];
    return items.filter((p) => p.platform === platform && p.isActive);
  }, [problemsQuery.data?.items, platform]);

  async function handleCreateSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    const now = Date.now();
    const startAt = new Date(now + 10 * 60_000).toISOString();
    const endAt = new Date(now + 130 * 60_000).toISOString();
    const regOpen = new Date(now - 60_000).toISOString();
    const regClose = new Date(now + 9 * 60_000).toISOString();

    try {
      const created = await createMut.mutateAsync({
        title: title.trim(),
        description: description.trim(),
        visibility,
        startAt,
        endAt,
        registrationOpensAt: regOpen,
        registrationClosesAt: regClose,
        durationMinutes: 120,
        platform,
        verificationPolicy: policy,
        scoringConfig: {
          wrongSubmissionPenaltyMinutes: 10,
          timePenaltyMode: 'ICPC',
        },
        rewardConfig: {
          participationXP: 25,
          top3BonusXP: [150, 100, 60],
          top10BonusXP: 30,
          requireOfficialVerificationForPrizes: true,
        },
        tournamentId: tournamentId || null,
        roundNumber: tournamentId ? Number(roundNumber) : null,
        problems: selectedProblemIds.map((problemId, idx) => ({
          problemId,
          points: (idx + 1) * 100,
          penaltyMinutes: 10,
        })),
      });
      setFeedback(`Created competition "${created.title}".`);
      navigate(`/admin/competitions/${created.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create competition.');
    }
  }

  return (
    <AdminLayout
      title="Competition Management"
      description="Create scheduled Weekly Sprints, assign platform problems, publish snapshots, monitor standings, and finalize verified rewards."
      actions={
        <Link to="/admin/competitions/create">
          <Button size="sm" variant="primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Competition</span>
          </Button>
        </Link>
      }
    >
      {feedback ? (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-3 text-xs font-semibold"
        >
          {feedback}
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-rose-500/40 bg-[var(--status-error-bg)] px-4 py-3 text-xs font-semibold text-[var(--status-error)]"
        >
          {errorMsg}
        </div>
      ) : null}

      {isCreateMode ? (
        <Card>
          <CardHeader>
            <CardTitle>Create Scheduled Competition</CardTitle>
            <CardDescription>
              Problem assignments lock automatically when the competition is published.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreateSubmit(e)} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="space-y-1 text-xs font-bold">
                  <span>Competition Title</span>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
                </label>
                <div className="space-y-1 text-xs font-bold">
                  <span>Visibility</span>
                  <SelectMenu
                    ariaLabel="Competition visibility"
                    value={visibility}
                    onChange={(v) => setVisibility(v as CompetitionVisibility)}
                    options={[
                      { value: CompetitionVisibility.PUBLIC, label: 'Public' },
                      { value: CompetitionVisibility.FRIENDS_ONLY, label: 'Friends Only' },
                      { value: CompetitionVisibility.PRIVATE, label: 'Private' },
                    ]}
                  />
                </div>
                <div className="space-y-1 text-xs font-bold">
                  <span>Platform</span>
                  <SelectMenu
                    ariaLabel="Competition platform"
                    value={platform}
                    onChange={(v) => {
                      const nextPlat = v as Platform;
                      setPlatform(nextPlat);
                      setSelectedProblemIds([]);
                      setPolicy(
                        nextPlat === Platform.CODEFORCES
                          ? CompetitionVerificationPolicy.CODEFORCES_VERIFIED
                          : CompetitionVerificationPolicy.LEETCODE_HONOR_SYSTEM,
                      );
                    }}
                    options={[
                      { value: Platform.CODEFORCES, label: 'Codeforces' },
                      { value: Platform.LEETCODE, label: 'LeetCode' },
                    ]}
                  />
                </div>
                <div className="space-y-1 text-xs font-bold">
                  <span>Verification Policy</span>
                  <SelectMenu
                    ariaLabel="Verification policy"
                    value={policy}
                    onChange={(v) => setPolicy(v as CompetitionVerificationPolicy)}
                    options={[
                      {
                        value: CompetitionVerificationPolicy.CODEFORCES_VERIFIED,
                        label: 'Codeforces Official API Verified',
                      },
                      {
                        value: CompetitionVerificationPolicy.LEETCODE_HONOR_SYSTEM,
                        label: 'LeetCode Honor System (Self-Reported)',
                      },
                      {
                        value: CompetitionVerificationPolicy.UNRANKED_PRACTICE,
                        label: 'Unranked Practice',
                      },
                    ]}
                  />
                </div>
              </div>

              <label className="block space-y-1 text-xs font-bold">
                <span>Description</span>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                  rows={2}
                  className="w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-sm"
                />
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1 text-xs font-bold">
                  <span>Optional Tournament Link</span>
                  <SelectMenu
                    ariaLabel="Attach to tournament"
                    value={tournamentId}
                    onChange={setTournamentId}
                    options={[
                      { value: '', label: 'Standalone Weekly / Special Competition' },
                      ...(tournamentsQuery.data ?? []).map((t) => ({
                        value: t.id,
                        label: t.title,
                      })),
                    ]}
                  />
                </div>
                {tournamentId ? (
                  <label className="space-y-1 text-xs font-bold">
                    <span>Tournament Round Number</span>
                    <Input
                      type="number"
                      min={1}
                      max={20}
                      value={roundNumber}
                      onChange={(e) => setRoundNumber(e.target.value)}
                    />
                  </label>
                ) : null}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Assign {platform} Problems ({selectedProblemIds.length} selected)
                </p>
                <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 sm:grid-cols-2">
                  {availableProblems.map((p) => {
                    const checked = selectedProblemIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs font-semibold"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedProblemIds((prev) =>
                              checked ? prev.filter((x) => x !== p.id) : [...prev, p.id],
                            )
                          }
                        />
                        <span className="truncate">{p.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Link to="/admin/competitions">
                  <Button type="button" variant="outline">
                    Cancel
                  </Button>
                </Link>
                <Button type="submit" variant="primary" isLoading={createMut.isPending}>
                  Create Competition Draft
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {id && !isCreateMode && detailQuery.data ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="info">{detailQuery.data.status}</Badge>
                    <Badge variant="neutral">{detailQuery.data.verificationPolicy}</Badge>
                  </div>
                  <CardTitle className="mt-1 font-display text-xl">
                    {detailQuery.data.title}
                  </CardTitle>
                </div>
                <div className="flex flex-wrap gap-2">
                  {detailQuery.data.status === CompetitionStatus.DRAFT ? (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={async () => {
                        await publishMut.mutateAsync(detailQuery.data!.id);
                        setFeedback('Competition published and problem snapshot locked.');
                      }}
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>Publish Competition</span>
                    </Button>
                  ) : null}
                  {detailQuery.data.status !== CompetitionStatus.COMPLETED &&
                  detailQuery.data.status !== CompetitionStatus.CANCELLED ? (
                    <Button
                      size="sm"
                      variant="accent"
                      onClick={async () => {
                        const res = await finalizeMut.mutateAsync(detailQuery.data!.id);
                        setFeedback(
                          `Finalized competition (${res.rewardsAwardedCount} rewards granted).`,
                        );
                      }}
                    >
                      <Trophy className="h-4 w-4" aria-hidden="true" />
                      <span>Finalize Results</span>
                    </Button>
                  ) : null}
                </div>
              </div>
            </CardHeader>

            {detailQuery.data.status !== CompetitionStatus.CANCELLED ? (
              <CardContent className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4 sm:flex-row">
                <Input
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Cancellation reason (no rewards granted)"
                />
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={cancelReason.trim().length < 3}
                  onClick={async () => {
                    await cancelMut.mutateAsync({
                      id: detailQuery.data!.id,
                      reason: cancelReason.trim(),
                    });
                    setCancelReason('');
                    setFeedback('Competition cancelled.');
                  }}
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                  <span>Cancel Event</span>
                </Button>
              </CardContent>
            ) : null}
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Users className="h-4 w-4" aria-hidden="true" />
                  <span>Participants ({participantsQuery.data?.length ?? 0})</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {(participantsQuery.data ?? []).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2"
                  >
                    <span className="font-bold">@{p.username}</span>
                    <Badge variant="neutral">{p.status}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  <span>Audited Result Adjustment</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await adjustStandingMut.mutateAsync({
                      id: detailQuery.data!.id,
                      input: {
                        userId: adjustUserId.trim(),
                        totalPoints: Number(adjustPoints),
                        reason: adjustReason.trim(),
                      },
                    });
                    setFeedback('Standings updated and recorded in Admin Audit Logs.');
                    setAdjustReason('');
                  }}
                  className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                >
                  <Input
                    value={adjustUserId}
                    onChange={(e) => setAdjustUserId(e.target.value)}
                    placeholder="User ID"
                    required
                  />
                  <Input
                    type="number"
                    value={adjustPoints}
                    onChange={(e) => setAdjustPoints(e.target.value)}
                    placeholder="Points"
                    required
                  />
                  <Input
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    placeholder="Audit reason"
                    required
                  />
                  <Button type="submit" size="sm" variant="outline" className="sm:col-span-3">
                    Apply Audited Standing Correction
                  </Button>
                </form>

                <div className="space-y-1.5 text-xs">
                  {(standingsQuery.data?.entries ?? []).slice(0, 8).map((row) => (
                    <div
                      key={row.userId}
                      className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-1.5"
                    >
                      <span>
                        #{row.rank} @{row.username}
                      </span>
                      <span className="font-bold">{row.totalPoints} pts</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {!isCreateMode ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Flag className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
              <span>All Competitions</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {compsQuery.isLoading ? (
              <Skeleton className="h-40 w-full rounded-[var(--radius-lg)]" />
            ) : (
              (compsQuery.data ?? []).map((c) => (
                <div
                  key={c.id}
                  className="flex flex-col justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[var(--text-primary)]">
                        {c.title}
                      </span>
                      <Badge variant="info">{c.status}</Badge>
                      <Badge variant="neutral">{c.platform}</Badge>
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      {c.problemCount} problems | {c.participantCount} participants
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link to={`/admin/competitions/${c.id}`}>
                      <Button size="sm" variant="outline">
                        Manage
                      </Button>
                    </Link>
                    {c.status === CompetitionStatus.DRAFT ? (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={async () => {
                          await publishMut.mutateAsync(c.id);
                          setFeedback(`Published "${c.title}".`);
                        }}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Publish</span>
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}
    </AdminLayout>
  );
}
