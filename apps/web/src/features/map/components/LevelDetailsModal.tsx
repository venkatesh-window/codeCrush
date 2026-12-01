import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Clock,
  Crown,
  ExternalLink,
  Info,
  Layers,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  CompletionVerificationStatus,
  ConnectCodeforcesSchema,
  ConnectLeetCodeSchema,
  Difficulty,
  LevelStatus,
  Platform,
  ProblemChallengeState,
  ProblemSlotState,
  type ChallengeLaunchSummary,
  type CodeforcesSubmissionSyncResponse,
  type LeetCodeSubmissionSyncResponse,
  type Level,
  type Problem,
  type ProblemCompletionSummary,
  type World,
} from '@codecrush/shared';
import { Badge, Button, Dialog, Input, ProgressBar, StarRating, cn } from '@codecrush/ui';
import {
  confirmWebLeetCodeChallenge,
  createChallengeLaunch,
  syncCodeforcesSubmissions,
  syncLeetCodeSubmissions,
} from '@/lib/api';

interface LevelDetailsModalProps {
  level: Level | null;
  world: World | undefined;
  open: boolean;
  isDemoMode?: boolean;
  onOpenChange: (open: boolean) => void;
  onSimulateSolveProblem: (levelNumber: number, problemId: string) => void;
  onSimulateCompleteLevel: (levelNumber: number) => void;
  onOpenNextLevel: (nextLevelNumber: number) => void;
  onLaunchProblem?: (levelId: string, problemId: string) => Promise<ChallengeLaunchSummary>;
  onSyncCodeforces?: () => Promise<CodeforcesSubmissionSyncResponse>;
  isSyncingCodeforces?: boolean;
  hasLinkedCodeforces?: boolean;
  onSyncLeetCode?: () => Promise<LeetCodeSubmissionSyncResponse>;
  isSyncingLeetCode?: boolean;
  hasLinkedLeetCode?: boolean;
  onConfirmLeetCode?: (launchId: string) => Promise<ProblemCompletionSummary>;
  onQuickConnectLeetCode?: (username: string) => Promise<unknown>;
  onQuickConnectCodeforces?: (handle: string) => Promise<unknown>;
}

function difficultyBadgeVariant(difficulty: Difficulty): 'success' | 'warning' | 'destructive' {
  if (difficulty === Difficulty.EASY) return 'success';
  if (difficulty === Difficulty.MEDIUM) return 'warning';
  return 'destructive';
}

function resolveChallengeState(problem: Problem): ProblemChallengeState {
  if (
    problem.verificationStatus === CompletionVerificationStatus.PLATFORM_VERIFIED ||
    problem.challengeState === ProblemChallengeState.PLATFORM_VERIFIED
  ) {
    return ProblemChallengeState.PLATFORM_VERIFIED;
  }
  if (
    problem.verificationStatus === CompletionVerificationStatus.USER_CONFIRMED ||
    problem.challengeState === ProblemChallengeState.USER_CONFIRMED
  ) {
    return ProblemChallengeState.USER_CONFIRMED;
  }
  if (problem.challengeState === ProblemChallengeState.CHALLENGE_ACTIVE) {
    return ProblemChallengeState.CHALLENGE_ACTIVE;
  }
  if (problem.slotState === ProblemSlotState.COMPLETED || problem.isCompleted) {
    return ProblemChallengeState.PLATFORM_VERIFIED;
  }
  return ProblemChallengeState.NOT_STARTED;
}

export function LevelDetailsModal({
  level,
  world,
  open,
  isDemoMode = false,
  onOpenChange,
  onSimulateSolveProblem,
  onSimulateCompleteLevel,
  onOpenNextLevel,
  onLaunchProblem,
  onSyncCodeforces,
  isSyncingCodeforces = false,
  hasLinkedCodeforces = true,
  onSyncLeetCode,
  isSyncingLeetCode = false,
  hasLinkedLeetCode = true,
  onConfirmLeetCode,
  onQuickConnectLeetCode,
  onQuickConnectCodeforces,
}: LevelDetailsModalProps) {
  const [justCompletedLevel, setJustCompletedLevel] = React.useState<number | null>(null);
  const [sessionStarted, setSessionStarted] = React.useState(false);
  const [launchingProblemId, setLaunchingProblemId] = React.useState<string | null>(null);
  const [launchFeedback, setLaunchFeedback] = React.useState<{
    problemId: string;
    url: string;
    popupBlocked: boolean;
  } | null>(null);
  const [launchError, setLaunchError] = React.useState<string | null>(null);
  const [localSyncBusy, setLocalSyncBusy] = React.useState(false);
  const [localLcSyncBusy, setLocalLcSyncBusy] = React.useState(false);
  const [confirmingLaunchId, setConfirmingLaunchId] = React.useState<string | null>(null);
  const [quickLcInput, setQuickLcInput] = React.useState('');
  const [quickCfInput, setQuickCfInput] = React.useState('');
  const [quickConnectBusy, setQuickConnectBusy] = React.useState<Platform | null>(null);
  const [syncMessage, setSyncMessage] = React.useState<string | null>(null);
  const [syncError, setSyncError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setJustCompletedLevel(null);
    setSessionStarted(false);
    setLaunchingProblemId(null);
    setLaunchFeedback(null);
    setLaunchError(null);
    setConfirmingLaunchId(null);
    setSyncMessage(null);
    setSyncError(null);
  }, [level?.levelNumber, open]);

  if (!level) return null;

  const solvedCount =
    level.completedProblemCount ??
    level.problems.filter((p) => p.slotState === ProblemSlotState.COMPLETED || p.isCompleted)
      .length;
  const isCompleted = level.status === LevelStatus.COMPLETED;
  const hasCelebration = justCompletedLevel === level.levelNumber;
  const nextLevelNumber = Math.min(100, level.levelNumber + 1);
  const hasPublishedProblems = isDemoMode || (level.isPublished && level.problems.length > 0);
  const hasCodeforcesProblems = level.problems.some((p) => p.platform === Platform.CODEFORCES);
  const hasLeetCodeProblems = level.problems.some((p) => p.platform === Platform.LEETCODE);
  const syncBusy = isSyncingCodeforces || localSyncBusy;
  const lcSyncBusy = isSyncingLeetCode || localLcSyncBusy;

  const handleStartLevel = () => {
    setSessionStarted(true);
  };

  const handleCompleteLevel = () => {
    onSimulateCompleteLevel(level.levelNumber);
    setJustCompletedLevel(level.levelNumber);
  };

  async function handleOpenProblem(problem: Problem, fallbackUrl: string) {
    if (!level) return;
    setLaunchError(null);
    setLaunchingProblemId(problem.id);

    const alreadyActive = resolveChallengeState(problem) === ProblemChallengeState.CHALLENGE_ACTIVE;
    const preOpened = alreadyActive
      ? window.open(fallbackUrl, '_blank', 'noopener,noreferrer')
      : null;

    try {
      const launch = onLaunchProblem
        ? await onLaunchProblem(level.id, problem.id)
        : await createChallengeLaunch(level.id, problem.id);

      const urlToOpen = launch.externalUrl || fallbackUrl;
      const opened = preOpened ?? window.open(urlToOpen, '_blank', 'noopener,noreferrer');
      setLaunchFeedback({
        problemId: problem.id,
        url: urlToOpen,
        popupBlocked: !opened,
      });
    } catch (err) {
      setLaunchError(
        err instanceof Error
          ? err.message
          : 'Unable to create challenge launch before opening the problem.',
      );
    } finally {
      setLaunchingProblemId(null);
    }
  }

  async function handleCheckCodeforcesSubmission() {
    setSyncError(null);
    setSyncMessage(null);
    setLocalSyncBusy(true);
    try {
      const result = onSyncCodeforces
        ? await onSyncCodeforces()
        : await syncCodeforcesSubmissions();

      if (result.matchedCompletions > 0) {
        setSyncMessage(
          `Verified ${result.matchedCompletions} Codeforces submission${
            result.matchedCompletions === 1 ? '' : 's'
          } for @${result.handle}.${
            result.newlyVerifiedAccount ? ' Your Codeforces handle ownership is now verified!' : ''
          }`,
        );
      } else if (result.warnings.length > 0) {
        setSyncMessage(result.warnings.join(' '));
      } else {
        setSyncMessage(
          `Checked ${result.processedSubmissions} new Codeforces submission${
            result.processedSubmissions === 1 ? '' : 's'
          } for @${result.handle}. No new accepted match for active launches yet.`,
        );
      }
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to check Codeforces submissions right now.',
      );
    } finally {
      setLocalSyncBusy(false);
    }
  }

  async function handleCheckLeetCodeSubmission() {
    setSyncError(null);
    setSyncMessage(null);
    setLocalLcSyncBusy(true);
    try {
      const result = onSyncLeetCode ? await onSyncLeetCode() : await syncLeetCodeSubmissions();

      if (result.matchedCompletions > 0) {
        setSyncMessage(
          `Verified ${result.matchedCompletions} LeetCode submission${
            result.matchedCompletions === 1 ? '' : 's'
          } for @${result.handle}.${
            result.newlyVerifiedAccount ? ' Your LeetCode username is now verified!' : ''
          }`,
        );
      } else if (result.warnings.length > 0) {
        setSyncMessage(result.warnings.join(' '));
      } else {
        setSyncMessage(
          `Checked ${result.processedSubmissions} recent LeetCode Accepted submission${
            result.processedSubmissions === 1 ? '' : 's'
          } for @${result.handle}. No new post-launch match yet.`,
        );
      }
    } catch (err) {
      setSyncError(
        err instanceof Error
          ? err.message
          : 'Unable to check LeetCode submissions right now. You can use Confirm Solved below.',
      );
    } finally {
      setLocalLcSyncBusy(false);
    }
  }

  async function handleConfirmLeetCode(problem: Problem, launchId: string) {
    setSyncError(null);
    setSyncMessage(null);
    setConfirmingLaunchId(launchId);
    try {
      if (onConfirmLeetCode) {
        await onConfirmLeetCode(launchId);
      } else {
        await confirmWebLeetCodeChallenge(launchId);
      }
      setSyncMessage(`Recorded "${problem.title}" as User Confirmed (Honor System).`);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to record challenge completion right now.',
      );
    } finally {
      setConfirmingLaunchId(null);
    }
  }

  async function handleQuickConnect(platform: Platform, event: React.FormEvent) {
    event.preventDefault();
    setSyncError(null);
    setSyncMessage(null);

    if (platform === Platform.LEETCODE && onQuickConnectLeetCode) {
      const parsed = ConnectLeetCodeSchema.safeParse({ username: quickLcInput });
      if (!parsed.success) {
        setSyncError(parsed.error.issues[0]?.message ?? 'Invalid LeetCode username.');
        return;
      }
      setQuickConnectBusy(Platform.LEETCODE);
      try {
        await onQuickConnectLeetCode(parsed.data.username);
        setQuickLcInput('');
        setSyncMessage(
          `Linked LeetCode username @${parsed.data.username}. Click Verify LeetCode after solving to auto-verify!`,
        );
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Unable to link LeetCode username.');
      } finally {
        setQuickConnectBusy(null);
      }
    } else if (platform === Platform.CODEFORCES && onQuickConnectCodeforces) {
      const parsed = ConnectCodeforcesSchema.safeParse({ handle: quickCfInput });
      if (!parsed.success) {
        setSyncError(parsed.error.issues[0]?.message ?? 'Invalid Codeforces handle.');
        return;
      }
      setQuickConnectBusy(Platform.CODEFORCES);
      try {
        await onQuickConnectCodeforces(parsed.data.handle);
        setQuickCfInput('');
        setSyncMessage(
          `Linked Codeforces handle @${parsed.data.handle}. Click Check Submission after solving!`,
        );
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Unable to link Codeforces handle.');
      } finally {
        setQuickConnectBusy(null);
      }
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Level ${level.levelNumber}: ${level.title}`}
      description={
        world
          ? `${world.name} | ${level.focusTopic ?? world.subtitle ?? world.description}`
          : undefined
      }
      headerBadge={
        <div className="mb-1 flex flex-wrap items-center gap-2">
          {world ? <Badge variant="info">{world.name}</Badge> : null}
          <Badge variant={difficultyBadgeVariant(level.difficulty)}>{level.difficulty}</Badge>
          {level.isMilestone ? (
            <Badge variant="accent">
              <Crown className="h-3 w-3" aria-hidden="true" />
              <span>Milestone Gate</span>
            </Badge>
          ) : null}
          <Badge variant="neutral">+{level.xpReward ?? 200} XP</Badge>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1 space-y-2">
            <ProgressBar
              value={solvedCount}
              max={6}
              label={isDemoMode ? 'Level Quest Progress' : 'Problems Completed'}
              showValueLabel
              tone={isCompleted ? 'primary' : 'accent'}
              size="lg"
            />
            <p className="text-xs text-[var(--text-secondary)]">
              {isCompleted
                ? 'All 6 challenge slots cleared. You can inspect any problem below.'
                : hasPublishedProblems
                  ? isDemoMode
                    ? `Solve ${6 - solvedCount} more problem slot${6 - solvedCount === 1 ? '' : 's'} to unlock Level ${nextLevelNumber}.`
                    : `${solvedCount} / 6 Problems Completed in this level.`
                  : 'Curated coding problems for this level will appear as soon as an administrator publishes its 6-problem revision.'}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Level Rating
            </span>
            <StarRating stars={level.stars} size="lg" />
          </div>
        </div>

        {!isDemoMode && hasPublishedProblems ? (
          <div className="space-y-3">
            {hasCodeforcesProblems ? (
              <div className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-primary)]">
                      Codeforces Verification
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {hasLinkedCodeforces
                        ? 'Open a Codeforces problem first, solve it on Codeforces, then return here or click Check Submission.'
                        : 'Link your Codeforces handle below or in Settings so CodeCrush can verify submissions automatically.'}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={syncBusy}
                    onClick={() => void handleCheckCodeforcesSubmission()}
                  >
                    <RefreshCw
                      className={cn('h-3.5 w-3.5', syncBusy ? 'animate-spin' : '')}
                      aria-hidden="true"
                    />
                    <span>{syncBusy ? 'Checking...' : 'Check Submission'}</span>
                  </Button>
                </div>
                {!hasLinkedCodeforces && onQuickConnectCodeforces ? (
                  <form
                    onSubmit={(e) => void handleQuickConnect(Platform.CODEFORCES, e)}
                    className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-2.5 sm:flex-row sm:items-center"
                  >
                    <Input
                      aria-label="Quick link Codeforces handle"
                      placeholder="Enter Codeforces handle (e.g. tourist)"
                      value={quickCfInput}
                      onChange={(e) => setQuickCfInput(e.target.value)}
                      className="h-8 text-xs"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      variant="primary"
                      isLoading={quickConnectBusy === Platform.CODEFORCES}
                    >
                      Link Handle
                    </Button>
                  </form>
                ) : null}
              </div>
            ) : null}

            {hasLeetCodeProblems ? (
              <div className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-primary)]">
                      LeetCode Verification (No Extension Needed)
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {hasLinkedLeetCode
                        ? 'Open a problem first, get Accepted on LeetCode, then return here or click Verify LeetCode (or use Confirm Solved on an active slot).'
                        : 'Link your public LeetCode username for automatic verification, or click Confirm Solved on any launched problem below.'}
                    </p>
                  </div>
                  {hasLinkedLeetCode || onSyncLeetCode ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={lcSyncBusy}
                      onClick={() => void handleCheckLeetCodeSubmission()}
                    >
                      <RefreshCw
                        className={cn('h-3.5 w-3.5', lcSyncBusy ? 'animate-spin' : '')}
                        aria-hidden="true"
                      />
                      <span>{lcSyncBusy ? 'Verifying...' : 'Verify LeetCode'}</span>
                    </Button>
                  ) : null}
                </div>
                {!hasLinkedLeetCode && onQuickConnectLeetCode ? (
                  <form
                    onSubmit={(e) => void handleQuickConnect(Platform.LEETCODE, e)}
                    className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-2.5 sm:flex-row sm:items-center"
                  >
                    <Input
                      aria-label="Quick link LeetCode username"
                      placeholder="Enter LeetCode username (e.g. ada_codes)"
                      value={quickLcInput}
                      onChange={(e) => setQuickLcInput(e.target.value)}
                      className="h-8 text-xs"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      variant="primary"
                      isLoading={quickConnectBusy === Platform.LEETCODE}
                    >
                      Link Username
                    </Button>
                  </form>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {launchError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-md)] border border-rose-500/40 bg-[var(--status-error-bg)] p-3 text-xs text-[var(--status-error)]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{launchError}</span>
          </div>
        ) : null}

        {syncError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[var(--radius-md)] border border-rose-500/40 bg-[var(--status-error-bg)] p-3 text-xs text-[var(--status-error)]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{syncError}</span>
          </div>
        ) : null}

        {syncMessage ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] p-3 text-xs text-[var(--text-primary)]"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-success)]"
              aria-hidden="true"
            />
            <span>{syncMessage}</span>
          </div>
        ) : null}

        {launchFeedback?.popupBlocked ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-amber-500/40 bg-[var(--status-warning-bg)] p-3 text-xs text-[var(--text-primary)]"
          >
            <span>Challenge launch recorded! Pop-ups were blocked in your browser.</span>
            <a
              href={launchFeedback.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold underline"
            >
              <span>Open Problem Tab</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        ) : null}

        {hasCelebration ? (
          <div
            role="status"
            className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-emerald-500/40 bg-[var(--status-success-bg)] p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <Trophy
                className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-success)]"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Level {level.levelNumber} Completed in Demo Mode
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Local demo progression updated. Level {nextLevelNumber} is now unlocked on your
                  map.
                </p>
              </div>
            </div>
            {level.levelNumber < 100 ? (
              <Button size="sm" onClick={() => onOpenNextLevel(nextLevelNumber)}>
                <span>Open Level {nextLevelNumber}</span>
              </Button>
            ) : null}
          </div>
        ) : null}

        {!hasPublishedProblems ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-elevated)] p-8 text-center">
            <Layers className="h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Level Curation in Progress
            </h3>
            <p className="max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
              This stage is currently in draft mode while an administrator validates its 6 curated
              LeetCode and Codeforces problems. Drafts are never shown publicly before publish.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {level.problems.map((problem, index) => {
              const slotNumber = problem.order ?? index + 1;
              const slotCompleted = problem.slotState === ProblemSlotState.COMPLETED;
              const slotLocked = problem.slotState === ProblemSlotState.LOCKED;
              const isLeetCode = problem.platform === Platform.LEETCODE;
              const targetUrl = problem.problemUrl ?? problem.externalUrl;
              const problemKey = problem.externalProblemKey ?? problem.externalProblemId;
              const challengeState = resolveChallengeState(problem);
              const isLaunchingThis = launchingProblemId === problem.id;

              return (
                <article
                  key={problem.id}
                  className={cn(
                    'flex flex-col justify-between gap-3 rounded-[var(--radius-lg)] border p-4 transition-all',
                    slotCompleted
                      ? 'border-emerald-500/40 bg-[var(--status-success-bg)]/45'
                      : slotLocked
                        ? 'border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 opacity-80'
                        : 'border-[var(--border-strong)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]',
                  )}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[var(--text-muted)]">
                        <span>Slot {slotNumber}</span>
                        <span aria-hidden="true">|</span>
                        <span className="font-mono-code text-[var(--text-secondary)]">
                          {problemKey}
                        </span>
                      </span>

                      <Badge variant={isLeetCode ? 'accent' : 'info'}>
                        {isLeetCode ? 'LeetCode' : 'Codeforces'}
                      </Badge>
                    </div>

                    <h3 className="font-display text-base font-bold leading-snug text-[var(--text-primary)]">
                      {problem.title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={difficultyBadgeVariant(problem.difficulty)}>
                        {problem.difficulty}
                      </Badge>
                      {problem.platformRating ? (
                        <Badge variant="neutral">CF {problem.platformRating}</Badge>
                      ) : null}
                      {(problem.topicTags ?? []).slice(0, 2).map((tag) => (
                        <Badge key={tag} variant="neutral">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                    {isDemoMode ? (
                      slotCompleted ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--status-success)]">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Cleared (Demo)</span>
                        </span>
                      ) : slotLocked ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Locked</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--status-info)]">
                          <CircleDot className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Available</span>
                        </span>
                      )
                    ) : slotLocked ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Locked</span>
                      </span>
                    ) : challengeState === ProblemChallengeState.PLATFORM_VERIFIED ? (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>Platform Verified</span>
                      </Badge>
                    ) : challengeState === ProblemChallengeState.USER_CONFIRMED ? (
                      <Badge variant="info">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        <span>User Confirmed</span>
                      </Badge>
                    ) : challengeState === ProblemChallengeState.CHALLENGE_ACTIVE ? (
                      <Badge variant="warning">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>Challenge Active</span>
                      </Badge>
                    ) : (
                      <Badge variant="neutral">
                        <CircleDot className="h-3 w-3" aria-hidden="true" />
                        <span>Not Started</span>
                      </Badge>
                    )}

                    {isDemoMode ? (
                      !slotCompleted && !slotLocked ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => onSimulateSolveProblem(level.levelNumber, problem.id)}
                        >
                          <Zap className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                          <span>Simulate Solve</span>
                        </Button>
                      ) : null
                    ) : !slotLocked ? (
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {isLeetCode &&
                        !slotCompleted &&
                        challengeState === ProblemChallengeState.CHALLENGE_ACTIVE &&
                        problem.activeLaunchId ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={confirmingLaunchId === problem.activeLaunchId}
                            onClick={() =>
                              problem.activeLaunchId &&
                              void handleConfirmLeetCode(problem, problem.activeLaunchId)
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {confirmingLaunchId === problem.activeLaunchId
                                ? 'Saving...'
                                : 'Confirm Solved'}
                            </span>
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isLaunchingThis}
                          onClick={() => void handleOpenProblem(problem, targetUrl)}
                        >
                          <span>{isLaunchingThis ? 'Launching...' : 'Open Problem'}</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {sessionStarted && !isCompleted && !hasCelebration ? (
          <div
            role="status"
            className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-sky-500/40 bg-[var(--status-info-bg)] p-4"
          >
            <Play
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-info)]"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-bold text-[var(--text-primary)]">
                Level {level.levelNumber} Session Ready
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {isDemoMode
                  ? 'Use Simulate Solve on individual slots above to test partial completion, or click Complete Level (Demo) below to finish the stage.'
                  : 'Click Open Problem on any problem slot above to register a challenge launch and open the external problem page.'}
              </p>
            </div>
          </div>
        ) : null}

        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 text-xs text-[var(--text-secondary)]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-info)]" aria-hidden="true" />
          <p className="leading-relaxed">
            {isDemoMode
              ? 'Isolated Demo Sandbox: Simulating problem or level completion updates your local browser demo state only and never modifies real account progress.'
              : 'Automatic Submission Tracking: Codeforces and LeetCode submissions verify automatically from your public handles when you return from solving (no Chrome extension required), with direct Honor System Confirm Solved available on active LeetCode slots.'}
          </p>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-[var(--border-subtle)] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Back to Map
          </Button>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isCompleted ? (
              <>
                {isDemoMode ? (
                  <Button variant="secondary" size="md" onClick={handleCompleteLevel}>
                    <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
                    <span>Complete Level (Demo)</span>
                  </Button>
                ) : null}
                {hasPublishedProblems ? (
                  <Button variant="primary" size="lg" onClick={handleStartLevel}>
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    <span>Start Level</span>
                  </Button>
                ) : null}
              </>
            ) : (
              <Button variant="secondary" size="lg" onClick={() => onOpenChange(false)}>
                <Sparkles className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                <span>Level Completed</span>
              </Button>
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
