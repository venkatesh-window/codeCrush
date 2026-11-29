import * as React from 'react';
import { Link } from 'react-router';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Flag,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import {
  CompetitionStatus,
  CompetitionVerificationPolicy,
  Platform,
  type CompetitionSummary,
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
} from '@codecrush/ui';
import { useCompetitionsQuery } from '@/features/social/hooks/useSocial';

function verificationBadge(policy: CompetitionVerificationPolicy) {
  if (policy === CompetitionVerificationPolicy.CODEFORCES_VERIFIED) {
    return (
      <Badge variant="success">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Codeforces Verified</span>
      </Badge>
    );
  }
  if (policy === CompetitionVerificationPolicy.LEETCODE_HONOR_SYSTEM) {
    return (
      <Badge variant="warning">
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Honor System (Self-Reported)</span>
      </Badge>
    );
  }
  return <Badge variant="neutral">Unranked Practice</Badge>;
}

function formatServerCountdown(targetIso: string, serverNowIso: string): string {
  const diffMs = Math.max(0, Date.parse(targetIso) - Date.parse(serverNowIso));
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function CompetitionsPage() {
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | CompetitionStatus>('ALL');
  const query = useCompetitionsQuery(true);

  const items = React.useMemo(() => {
    const raw = query.data ?? [];
    if (statusFilter === 'ALL') return raw;
    return raw.filter((c) => c.status === statusFilter);
  }, [query.data, statusFilter]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Badge variant="accent">
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Scheduled Contests</span>
              </Badge>
              <CardTitle className="mt-2 font-display text-2xl sm:text-3xl">
                Weekly Coding Competitions
              </CardTitle>
              <CardDescription>
                Compete in CodeCrush Weekly Sprints and themed challenges synced on server UTC time.
              </CardDescription>
            </div>
            <Link to="/tournaments">
              <Button variant="secondary" size="sm">
                <Trophy className="h-4 w-4" aria-hidden="true" />
                <span>View Tournaments</span>
              </Button>
            </Link>
          </div>
        </CardHeader>

        <CardContent className="border-t border-[var(--border-subtle)] pt-4">
          <SegmentedControl
            ariaLabel="Filter competitions by lifecycle status"
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as 'ALL' | CompetitionStatus)}
            options={[
              { value: 'ALL', label: 'All Events' },
              { value: CompetitionStatus.LIVE, label: 'Live' },
              { value: CompetitionStatus.REGISTRATION_OPEN, label: 'Open Registration' },
              { value: CompetitionStatus.SCHEDULED, label: 'Upcoming' },
              { value: CompetitionStatus.COMPLETED, label: 'Completed' },
            ]}
          />
        </CardContent>
      </Card>

      {query.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="Loading competitions">
          <Skeleton className="h-52 rounded-[var(--radius-xl)]" />
          <Skeleton className="h-52 rounded-[var(--radius-xl)]" />
        </div>
      ) : items.length === 0 ? (
        <Card className="p-10 text-center">
          <Calendar className="mx-auto h-10 w-10 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="mt-2 font-display text-base font-bold">No competitions match this filter</p>
          <p className="text-sm text-[var(--text-secondary)]">
            Check upcoming schedules or switch tabs to view completed contests.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((comp) => (
            <CompetitionCard key={comp.id} comp={comp} />
          ))}
        </div>
      )}
    </div>
  );
}

function CompetitionCard({ comp }: { comp: CompetitionSummary }) {
  const isLive = comp.status === CompetitionStatus.LIVE;
  const countdownTarget = isLive ? comp.endAt : comp.startAt;

  return (
    <Card className={isLive ? 'border-emerald-500/50' : undefined}>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variant={
                isLive
                  ? 'success'
                  : comp.status === CompetitionStatus.CANCELLED
                    ? 'warning'
                    : 'info'
              }
            >
              {isLive ? 'LIVE NOW' : comp.status.replace('_', ' ')}
            </Badge>
            <Badge variant="neutral">
              {comp.platform === Platform.CODEFORCES ? 'Codeforces' : 'LeetCode'}
            </Badge>
            {verificationBadge(comp.verificationPolicy)}
          </div>
          {comp.isRegistered ? (
            <Badge variant="success">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Registered</span>
            </Badge>
          ) : null}
        </div>
        <CardTitle className="font-display text-xl">{comp.title}</CardTitle>
        <CardDescription className="line-clamp-2">{comp.description}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-xs">
          <div>
            <p className="text-[var(--text-muted)]">Start (UTC)</p>
            <p className="font-semibold text-[var(--text-primary)]">
              {new Date(comp.startAt).toUTCString().replace(' GMT', ' UTC')}
            </p>
          </div>
          <div>
            <p className="text-[var(--text-muted)]">Duration &amp; Problems</p>
            <p className="font-semibold text-[var(--text-primary)]">
              {comp.durationMinutes} min | {comp.problemCount} problems
            </p>
          </div>
          <div className="flex items-center gap-1 text-[var(--text-secondary)]">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {comp.participantCount}
              {comp.maxParticipants ? ` / ${comp.maxParticipants}` : ''} registered
            </span>
          </div>
          {comp.status !== CompetitionStatus.COMPLETED &&
          comp.status !== CompetitionStatus.CANCELLED ? (
            <div className="flex items-center gap-1 font-bold text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isLive ? 'Ends in' : 'Starts in'}{' '}
                {formatServerCountdown(countdownTarget, comp.serverNow)}
              </span>
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to={`/competitions/${encodeURIComponent(comp.slug)}`}>
            <Button variant="primary" size="sm">
              {isLive ? 'Open Live Contest' : 'View Competition'}
            </Button>
          </Link>
          <div className="flex items-center gap-2">
            <Link to={`/competitions/${encodeURIComponent(comp.slug)}/leaderboard`}>
              <Button variant="outline" size="sm">
                Standings
              </Button>
            </Link>
            {comp.status === CompetitionStatus.COMPLETED ? (
              <Link to={`/competitions/${encodeURIComponent(comp.slug)}/results`}>
                <Button variant="ghost" size="sm">
                  Results
                </Button>
              </Link>
            ) : null}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
