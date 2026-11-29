import * as React from 'react';
import { Link, useParams } from 'react-router';
import { CheckCircle2, Crown, Lock, Trophy } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from '@codecrush/ui';
import {
  useTournamentDetailQuery,
  useTournamentRoundStandingsQuery,
} from '@/features/social/hooks/useSocial';

export function TournamentDetailPage() {
  const { slug = '', roundId: routeRoundId } = useParams();
  const detailQuery = useTournamentDetailQuery(slug, true);
  const tournament = detailQuery.data;

  const [selectedRoundId, setSelectedRoundId] = React.useState<string | undefined>(routeRoundId);

  React.useEffect(() => {
    if (routeRoundId) {
      setSelectedRoundId(routeRoundId);
    } else if (tournament?.rounds.length && !selectedRoundId) {
      setSelectedRoundId(tournament.rounds[0]?.id);
    }
  }, [routeRoundId, tournament, selectedRoundId]);

  const standingsQuery = useTournamentRoundStandingsQuery(
    tournament?.id ?? '',
    selectedRoundId,
    Boolean(tournament && selectedRoundId),
  );

  if (detailQuery.isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <Skeleton className="h-48 w-full rounded-[var(--radius-xl)]" />
        <Skeleton className="h-64 w-full rounded-[var(--radius-xl)]" />
      </div>
    );
  }

  if (detailQuery.isError || !tournament) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <Card className="p-8 text-center">
          <p className="font-display text-lg font-bold">Tournament not found</p>
          <Link to="/tournaments" className="mt-4 inline-block">
            <Button variant="outline" size="sm">
              Back to Tournaments
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="accent">
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tournament.status}</span>
                </Badge>
                <Badge variant="neutral">{tournament.platform}</Badge>
              </div>
              <CardTitle className="mt-2 font-display text-2xl sm:text-3xl">
                {tournament.title}
              </CardTitle>
              <CardDescription>{tournament.description}</CardDescription>
            </div>
            {tournament.championUsername ? (
              <div className="rounded-[var(--radius-lg)] border border-amber-500/45 bg-[var(--status-warning-bg)] px-4 py-3 text-right">
                <p className="flex items-center justify-end gap-1.5 text-xs font-bold uppercase text-[var(--text-muted)]">
                  <Crown className="h-4 w-4 text-amber-500" aria-hidden="true" />
                  <span>Tournament Champion</span>
                </p>
                <Link
                  to={`/players/${encodeURIComponent(tournament.championUsername)}`}
                  className="font-display text-xl font-extrabold text-[var(--text-primary)] hover:underline"
                >
                  @{tournament.championUsername}
                </Link>
              </div>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="grid grid-cols-1 gap-4 border-t border-[var(--border-subtle)] pt-5 md:grid-cols-3">
          {tournament.rounds.map((round) => (
            <div
              key={round.id}
              className="flex flex-col justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Badge variant="info">Round {round.roundNumber}</Badge>
                  <Badge variant="neutral">{round.status}</Badge>
                </div>
                <p className="font-display text-base font-bold text-[var(--text-primary)]">
                  {round.roundName}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {round.participantCount} participants
                  {round.advanceCount ? ` | Top ${round.advanceCount} advance` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {round.isQualifiedForUser ? (
                  <Badge variant="success">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Qualified</span>
                  </Badge>
                ) : round.roundNumber > 1 ? (
                  <Badge variant="neutral">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    <span>Advancement Required</span>
                  </Badge>
                ) : (
                  <span className="text-xs text-[var(--text-muted)]">Open Qualifier</span>
                )}
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant={selectedRoundId === round.id ? 'primary' : 'outline'}
                    onClick={() => setSelectedRoundId(round.id)}
                  >
                    Standings
                  </Button>
                  <Link to={`/competitions/${encodeURIComponent(round.slug)}`}>
                    <Button size="sm" variant="ghost">
                      Open
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Selected Round Standings</CardTitle>
          <CardDescription>
            Server-verified rankings determining tournament advancement.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {standingsQuery.isLoading ? (
            <Skeleton className="h-44 w-full rounded-[var(--radius-lg)]" />
          ) : (standingsQuery.data?.entries.length ?? 0) === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No standings recorded for this round.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-xs font-bold uppercase text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Rank</th>
                    <th className="py-2 pr-3">Player</th>
                    <th className="py-2 pr-3">Solved</th>
                    <th className="py-2 pr-3">Points</th>
                    <th className="py-2">Penalty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {standingsQuery.data?.entries.map((row) => (
                    <tr key={row.userId}>
                      <td className="py-2 pr-3 font-bold tabular-nums">#{row.rank}</td>
                      <td className="py-2 pr-3 font-semibold">@{row.username}</td>
                      <td className="py-2 pr-3 tabular-nums">{row.solvedCount}</td>
                      <td className="py-2 pr-3 font-bold tabular-nums">{row.totalPoints}</td>
                      <td className="py-2 tabular-nums">{row.totalPenalty}m</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
