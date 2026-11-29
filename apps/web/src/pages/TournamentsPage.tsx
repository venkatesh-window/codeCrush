import { Link } from 'react-router';
import { Crown, ShieldCheck, Trophy } from 'lucide-react';
import { CompetitionVerificationPolicy } from '@codecrush/shared';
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
import { useTournamentsQuery } from '@/features/social/hooks/useSocial';

export function TournamentsPage() {
  const query = useTournamentsQuery(true);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <Card>
        <CardHeader>
          <Badge variant="accent">
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Multi-Round Championships</span>
          </Badge>
          <CardTitle className="mt-2 font-display text-2xl sm:text-3xl">
            CodeCrush Tournaments
          </CardTitle>
          <CardDescription>
            Qualification rounds, semi-finals, and finals with server-verified advancement rules.
          </CardDescription>
        </CardHeader>
      </Card>

      {query.isLoading ? (
        <Skeleton className="h-56 w-full rounded-[var(--radius-xl)]" />
      ) : (query.data?.length ?? 0) === 0 ? (
        <Card className="p-10 text-center">
          <Trophy className="mx-auto h-10 w-10 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="mt-2 font-display text-base font-bold">No published tournaments yet</p>
          <p className="text-sm text-[var(--text-secondary)]">
            Scheduled monthly championships will appear here once published.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {query.data?.map((t) => (
            <Card key={t.id}>
              <CardHeader className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info">{t.status}</Badge>
                  <Badge variant="neutral">{t.platform}</Badge>
                  <Badge
                    variant={
                      t.verificationPolicy === CompetitionVerificationPolicy.CODEFORCES_VERIFIED
                        ? 'success'
                        : 'warning'
                    }
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {t.verificationPolicy === CompetitionVerificationPolicy.CODEFORCES_VERIFIED
                        ? 'Codeforces Verified'
                        : 'Honor System'}
                    </span>
                  </Badge>
                </div>
                <CardTitle className="font-display text-xl">{t.title}</CardTitle>
                <CardDescription>{t.description}</CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between">
                <div className="space-y-0.5 text-xs text-[var(--text-secondary)]">
                  <p>{t.roundsCount} Scheduled Rounds</p>
                  {t.championUsername ? (
                    <p className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                      <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Champion: @{t.championUsername}</span>
                    </p>
                  ) : null}
                </div>
                <Link to={`/tournaments/${encodeURIComponent(t.slug)}`}>
                  <Button size="sm" variant="primary">
                    View Bracket &amp; Rounds
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
