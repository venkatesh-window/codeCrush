import * as React from 'react';
import { Link, useLocation, useParams } from 'react-router';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import {
  CompetitionAttemptStatus,
  CompetitionStatus,
  CompetitionVerificationPolicy,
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
  SegmentedControl,
  Skeleton,
  cn,
} from '@codecrush/ui';
import {
  useCompetitionDetailQuery,
  useCompetitionResultsQuery,
  useCompetitionStandingsQuery,
  useConfirmCompetitionLeetCodeMutation,
  useJoinCompetitionMutation,
  useRegisterCompetitionMutation,
  useSyncCompetitionCodeforcesMutation,
  useWithdrawCompetitionMutation,
} from '@/features/social/hooks/useSocial';

type CompetitionTab = 'challenges' | 'leaderboard' | 'results';

function useServerCountdown(
  targetIso: string | undefined,
  serverNowIso: string | undefined,
  active: boolean,
): string {
  const serverOffsetMs = React.useMemo(() => {
    if (!serverNowIso) return 0;
    return Date.parse(serverNowIso) - Date.now();
  }, [serverNowIso]);

  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    if (!active || !targetIso) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [active, targetIso]);

  void tick;
  if (!targetIso) return '00:00:00';

  const currentServerMs = Date.now() + serverOffsetMs;
  const remainingSec = Math.max(0, Math.floor((Date.parse(targetIso) - currentServerMs) / 1000));
  const hrs = Math.floor(remainingSec / 3600);
  const mins = Math.floor((remainingSec % 3600) / 60);
  const secs = remainingSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function CompetitionDetailPage() {
  const { slug = '' } = useParams();
  const location = useLocation();

  const [activeTab, setActiveTab] = React.useState<CompetitionTab>(() =>
    location.pathname.endsWith('/leaderboard')
      ? 'leaderboard'
      : location.pathname.endsWith('/results')
        ? 'results'
        : 'challenges',
  );
  const [standingsPage, setStandingsPage] = React.useState(1);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (location.pathname.endsWith('/leaderboard')) setActiveTab('leaderboard');
    else if (location.pathname.endsWith('/results')) setActiveTab('results');
    else setActiveTab('challenges');
  }, [location.pathname]);

  const detailQuery = useCompetitionDetailQuery(slug, true, false);
  const comp = detailQuery.data;
  const isLive = comp?.status === CompetitionStatus.LIVE;
  const isCompleted = comp?.status === CompetitionStatus.COMPLETED;

  const standingsQuery = useCompetitionStandingsQuery(
    comp?.id ?? '',
    standingsPage,
    Boolean(comp) && activeTab === 'leaderboard',
    Boolean(isLive),
  );
  const resultsQuery = useCompetitionResultsQuery(
    comp?.id ?? '',
    Boolean(comp) && (activeTab === 'results' || isCompleted),
  );

  const registerMut = useRegisterCompetitionMutation(slug);
  const withdrawMut = useWithdrawCompetitionMutation(slug);
  const joinMut = useJoinCompetitionMutation(slug);
  const syncCfMut = useSyncCompetitionCodeforcesMutation(slug);
  const confirmLcMut = useConfirmCompetitionLeetCodeMutation(slug);

  const countdown = useServerCountdown(
    isLive ? comp?.endAt : comp?.startAt,
    comp?.serverNow,
    Boolean(comp && !isCompleted && comp.status !== CompetitionStatus.CANCELLED),
  );

  async function runAction(fn: () => Promise<unknown>, okText: string) {
    setErrorMsg(null);
    setNotice(null);
    try {
      await fn();
      setNotice(okText);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Operation failed.');
    }
  }

  if (detailQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <Skeleton className="h-52 w-full rounded-[var(--radius-xl)]" />
        <Skeleton className="h-72 w-full rounded-[var(--radius-xl)]" />
      </div>
    );
  }

  if (detailQuery.isError || !comp) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <Card className="p-8 text-center">
          <p className="font-display text-lg font-bold">Competition unavailable</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            This contest may be private, friends-only, or removed.
          </p>
          <Link to="/competitions" className="mt-4 inline-block">
            <Button variant="outline" size="sm">
              Back to Competitions
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  const isHonorSystem =
    comp.verificationPolicy === CompetitionVerificationPolicy.LEETCODE_HONOR_SYSTEM;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={isLive ? 'success' : 'info'}>
                  {isLive ? 'LIVE CONTEST' : comp.status.replace('_', ' ')}
                </Badge>
                <Badge variant="neutral">{comp.platform}</Badge>
                <Badge
                  variant={
                    comp.verificationPolicy === CompetitionVerificationPolicy.CODEFORCES_VERIFIED
                      ? 'success'
                      : 'warning'
                  }
                >
                  {comp.verificationPolicy === CompetitionVerificationPolicy.CODEFORCES_VERIFIED
                    ? 'Codeforces Verified API'
                    : isHonorSystem
                      ? 'HONOR SYSTEM (Self-Reported)'
                      : 'Unranked Practice'}
                </Badge>
              </div>
              <CardTitle className="font-display text-2xl sm:text-3xl">{comp.title}</CardTitle>
              <CardDescription>{comp.description}</CardDescription>
            </div>

            <div className="flex flex-col items-start gap-3 lg:items-end">
              {!isCompleted && comp.status !== CompetitionStatus.CANCELLED ? (
                <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-2.5 text-left lg:text-right">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isLive ? 'Server Time Remaining' : 'Server Countdown to Start'}</span>
                  </p>
                  <p className="font-mono-code text-2xl font-extrabold tabular-nums text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]">
                    {countdown}
                  </p>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                {comp.status === CompetitionStatus.REGISTRATION_OPEN && !comp.isRegistered ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      void runAction(
                        () => registerMut.mutateAsync(comp.id),
                        'Registration confirmed.',
                      )
                    }
                  >
                    Register Now
                  </Button>
                ) : null}

                {comp.isRegistered &&
                !isCompleted &&
                comp.status !== CompetitionStatus.CANCELLED ? (
                  <>
                    {isLive && comp.myParticipantStatus !== 'JOINED' ? (
                      <Button
                        variant="accent"
                        size="sm"
                        onClick={() =>
                          void runAction(
                            () => joinMut.mutateAsync(comp.id),
                            'Joined live competition session.',
                          )
                        }
                      >
                        Join Live Session
                      </Button>
                    ) : null}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        void runAction(
                          () => withdrawMut.mutateAsync(comp.id),
                          'Withdrew from competition registration.',
                        )
                      }
                    >
                      Withdraw
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        </CardHeader>

        {isHonorSystem ? (
          <CardContent className="border-t border-[var(--border-subtle)] bg-[var(--status-warning-bg)]/50 py-3">
            <div className="flex items-start gap-2.5 text-xs font-semibold text-[var(--text-primary)]">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <span>
                HONOR SYSTEM: LeetCode contest completions rely on explicit user confirmation rather
                than official platform verification and are clearly marked as self-reported.
              </span>
            </div>
          </CardContent>
        ) : null}

        <CardContent className="border-t border-[var(--border-subtle)] pt-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SegmentedControl
              ariaLabel="Competition workspace tabs"
              value={activeTab}
              onChange={(v) => setActiveTab(v as CompetitionTab)}
              options={[
                { value: 'challenges', label: `Problems (${comp.problemCount})` },
                { value: 'leaderboard', label: 'Live Standings' },
                { value: 'results', label: 'Final Results' },
              ]}
            />

            {comp.myStanding ? (
              <div className="flex items-center gap-2 text-xs font-bold">
                <Badge variant="success">Rank #{comp.myStanding.rank}</Badge>
                <span>
                  {comp.myStanding.totalPoints} pts | {comp.myStanding.solvedCount} solved |{' '}
                  {comp.myStanding.totalPenalty}m penalty
                </span>
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {notice ? (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-3 text-xs font-semibold text-[var(--text-primary)]"
        >
          {notice}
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

      {activeTab === 'challenges' ? (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Competition Challenges</CardTitle>
                <CardDescription>
                  Contest problems are isolated from your campaign map progression.
                </CardDescription>
              </div>
              {comp.platform === Platform.CODEFORCES && comp.isRegistered && isLive ? (
                <Button
                  size="sm"
                  variant="primary"
                  isLoading={syncCfMut.isPending}
                  onClick={() =>
                    void runAction(
                      () => syncCfMut.mutateAsync(comp.id),
                      'Synchronized Codeforces contest submissions.',
                    )
                  }
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span>Sync Codeforces Contest Submissions</span>
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {comp.problems.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                Problem statements unlock once the competition begins (
                {new Date(comp.startAt).toUTCString()}).
              </p>
            ) : (
              comp.problems.map((prob) => (
                <div
                  key={prob.id}
                  className="flex flex-col justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="neutral">#{prob.position}</Badge>
                      <span className="font-bold text-[var(--text-primary)]">{prob.title}</span>
                      <Badge variant="info">{prob.points} pts</Badge>
                      <Badge variant="neutral">{prob.difficulty}</Badge>
                      {prob.myStatus === CompetitionAttemptStatus.ACCEPTED ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Accepted</span>
                        </Badge>
                      ) : prob.myStatus === CompetitionAttemptStatus.WRONG_ANSWER ? (
                        <Badge variant="warning">Attempted</Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      Key: {prob.externalProblemKey} | Wrong submission penalty: +
                      {prob.penaltyMinutes}m
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <a href={prob.problemUrl} target="_blank" rel="noreferrer">
                      <Button variant="outline" size="sm">
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Open Problem</span>
                      </Button>
                    </a>
                    {comp.platform === Platform.LEETCODE &&
                    comp.isRegistered &&
                    isLive &&
                    prob.myStatus !== CompetitionAttemptStatus.ACCEPTED ? (
                      <Button
                        variant="accent"
                        size="sm"
                        isLoading={confirmLcMut.isPending}
                        onClick={() =>
                          void runAction(
                            () =>
                              confirmLcMut.mutateAsync({
                                id: comp.id,
                                input: { competitionProblemId: prob.id },
                              }),
                            `Self-reported completion recorded for #${prob.position}.`,
                          )
                        }
                      >
                        Confirm Honor-System Solve
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'leaderboard' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-500" aria-hidden="true" />
              <span>Competition Standings</span>
            </CardTitle>
            <CardDescription>
              Ranked by higher points, solved count, lower penalty minutes, and earlier acceptance.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {standingsQuery.isLoading ? (
              <Skeleton className="h-48 w-full rounded-[var(--radius-lg)]" />
            ) : (standingsQuery.data?.entries.length ?? 0) === 0 &&
              (standingsQuery.data?.unrankedEntries.length ?? 0) === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No standings recorded yet. Register and submit to appear here.
              </p>
            ) : (
              <>
                {(standingsQuery.data?.entries.length ?? 0) > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] text-xs font-bold uppercase text-[var(--text-muted)]">
                          <th className="py-2 pr-3">Rank</th>
                          <th className="py-2 pr-3">Player</th>
                          <th className="py-2 pr-3">Solved</th>
                          <th className="py-2 pr-3">Points</th>
                          <th className="py-2 pr-3">Penalty</th>
                          <th className="py-2">Verification</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {standingsQuery.data?.entries.map((row) => (
                          <tr
                            key={row.userId}
                            className={cn(
                              row.isCurrentUser && 'bg-[var(--action-primary-tint)]/45',
                            )}
                          >
                            <td className="py-2.5 pr-3 font-display font-bold tabular-nums">
                              #{row.rank}
                            </td>
                            <td className="py-2.5 pr-3 font-semibold">@{row.username}</td>
                            <td className="py-2.5 pr-3 tabular-nums">{row.solvedCount}</td>
                            <td className="py-2.5 pr-3 font-bold tabular-nums">
                              {row.totalPoints}
                            </td>
                            <td className="py-2.5 pr-3 tabular-nums">{row.totalPenalty}m</td>
                            <td className="py-2.5">
                              <Badge
                                variant={
                                  row.verificationLabel.includes('Official') ? 'success' : 'warning'
                                }
                              >
                                {row.verificationLabel}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                {(standingsQuery.data?.unrankedEntries.length ?? 0) > 0 ? (
                  <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      Self-Reported / Unranked Participants
                    </p>
                    {standingsQuery.data?.unrankedEntries.map((row) => (
                      <div
                        key={row.userId}
                        className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
                      >
                        <span className="font-bold">@{row.username}</span>
                        <span>
                          {row.solvedCount} solved | {row.totalPoints} pts ({row.verificationLabel})
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            )}

            {standingsQuery.data && standingsQuery.data.totalPages > 1 ? (
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={standingsPage <= 1}
                  onClick={() => setStandingsPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={standingsPage >= standingsQuery.data.totalPages}
                  onClick={() => setStandingsPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'results' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-amber-500" aria-hidden="true" />
              <span>Competition Result History</span>
            </CardTitle>
            <CardDescription>
              Final rankings, verified submission totals, and ledger rewards distributed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {resultsQuery.isLoading ? (
              <Skeleton className="h-44 w-full rounded-[var(--radius-lg)]" />
            ) : resultsQuery.data ? (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-xs">
                    <p className="text-[var(--text-muted)]">Participants</p>
                    <p className="mt-1 font-display text-xl font-bold">
                      {resultsQuery.data.totalParticipants}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-xs">
                    <p className="text-[var(--text-muted)]">API Verified Solves</p>
                    <p className="mt-1 font-display text-xl font-bold">
                      {resultsQuery.data.verifiedSubmissionsCount}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-xs">
                    <p className="text-[var(--text-muted)]">Honor-System Solves</p>
                    <p className="mt-1 font-display text-xl font-bold">
                      {resultsQuery.data.selfReportedSubmissionsCount}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-xs">
                    <p className="text-[var(--text-muted)]">XP Ledger Rewards</p>
                    <p className="mt-1 font-display text-xl font-bold">
                      {resultsQuery.data.rewardsAwardedCount}
                    </p>
                  </div>
                </div>

                {resultsQuery.data.podium.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      Top Finishers
                    </p>
                    {resultsQuery.data.podium.map((winner) => (
                      <div
                        key={winner.userId}
                        className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-2.5 text-sm"
                      >
                        <div className="flex items-center gap-2 font-bold">
                          <Award className="h-4 w-4 text-amber-500" aria-hidden="true" />
                          <span>
                            #{winner.rank} @{winner.username}
                          </span>
                        </div>
                        <span className="font-semibold tabular-nums">
                          {winner.totalPoints} pts ({winner.solvedCount} solved)
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
