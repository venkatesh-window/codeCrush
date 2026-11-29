import * as React from 'react';
import { Link, useParams } from 'react-router';
import { ArrowRight, Crown, Plus, Send, Trophy } from 'lucide-react';
import { CompetitionVerificationPolicy, CompetitionVisibility, Platform } from '@codecrush/shared';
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
import {
  useAdminTournamentDetailQuery,
  useAdminTournamentsQuery,
  useAdvanceAdminTournamentMutation,
  useCreateAdminTournamentMutation,
  useFinalizeAdminTournamentMutation,
  usePublishAdminTournamentMutation,
} from '@/features/social/hooks/useSocial';

export function AdminTournamentsPage() {
  const { id } = useParams();
  const listQuery = useAdminTournamentsQuery();
  const detailQuery = useAdminTournamentDetailQuery(id ?? '');

  const createMut = useCreateAdminTournamentMutation();
  const publishMut = usePublishAdminTournamentMutation();
  const advanceMut = useAdvanceAdminTournamentMutation();
  const finalizeMut = useFinalizeAdminTournamentMutation();

  const [title, setTitle] = React.useState('CodeCrush Monthly Championship');
  const [description, setDescription] = React.useState(
    'Multi-round elimination championship with Qualification, Semi-Final, and Final rounds.',
  );
  const [platform, setPlatform] = React.useState<Platform>(Platform.CODEFORCES);
  const [fromRoundId, setFromRoundId] = React.useState('');
  const [toRoundId, setToRoundId] = React.useState('');
  const [topN, setTopN] = React.useState('10');
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  return (
    <AdminLayout
      title="Tournament Director"
      description="Create multi-round tournaments, publish linked competition stages, advance qualified players, and crown verified champions."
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

      {!id ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" aria-hidden="true" />
              <span>Create Multi-Round Tournament</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setErrorMsg(null);
                try {
                  const created = await createMut.mutateAsync({
                    title: title.trim(),
                    description: description.trim(),
                    visibility: CompetitionVisibility.PUBLIC,
                    platform,
                    verificationPolicy:
                      platform === Platform.CODEFORCES
                        ? CompetitionVerificationPolicy.CODEFORCES_VERIFIED
                        : CompetitionVerificationPolicy.LEETCODE_HONOR_SYSTEM,
                  });
                  setFeedback(
                    `Created tournament "${created.title}". Attach rounds under Competitions.`,
                  );
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Unable to create tournament.');
                }
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Tournament title"
                required
              />
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description"
                required
              />
              <SelectMenu
                ariaLabel="Tournament platform"
                value={platform}
                onChange={(v) => setPlatform(v as Platform)}
                options={[
                  { value: Platform.CODEFORCES, label: 'Codeforces Verified' },
                  { value: Platform.LEETCODE, label: 'LeetCode Honor System' },
                ]}
              />
              <Button type="submit" variant="primary" isLoading={createMut.isPending}>
                Create Tournament
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {id && detailQuery.data ? (
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Badge variant="accent">{detailQuery.data.status}</Badge>
                <CardTitle className="mt-1 font-display text-xl">
                  {detailQuery.data.title}
                </CardTitle>
                <CardDescription>{detailQuery.data.description}</CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                {detailQuery.data.status === 'DRAFT' ? (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={async () => {
                      await publishMut.mutateAsync(detailQuery.data!.id);
                      setFeedback('Published tournament and scheduled rounds.');
                    }}
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Publish Tournament</span>
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="accent"
                  onClick={async () => {
                    const res = await finalizeMut.mutateAsync({ id: detailQuery.data!.id });
                    setFeedback(
                      `Tournament finalized (Champion: ${res.championUsername ?? 'TBD'}).`,
                    );
                  }}
                >
                  <Crown className="h-4 w-4" aria-hidden="true" />
                  <span>Finalize Champion</span>
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Linked Rounds ({detailQuery.data.rounds.length})
              </p>
              {detailQuery.data.rounds.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-bold">
                      Round {r.roundNumber}: {r.roundName}
                    </span>{' '}
                    ({r.status})
                  </div>
                  <Link to={`/admin/competitions/${r.id}`}>
                    <Button size="sm" variant="outline">
                      Inspect Round
                    </Button>
                  </Link>
                </div>
              ))}
            </div>

            {detailQuery.data.rounds.length >= 2 ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await advanceMut.mutateAsync({
                    id: detailQuery.data!.id,
                    input: {
                      fromRoundCompetitionId: fromRoundId,
                      toRoundCompetitionId: toRoundId,
                      topN: Number(topN),
                    },
                  });
                  setFeedback(`Promoted ${res.promotedUserIds.length} qualified player(s).`);
                }}
                className="grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-4"
              >
                <SelectMenu
                  ariaLabel="Source round"
                  value={fromRoundId}
                  onChange={setFromRoundId}
                  options={[
                    { value: '', label: 'From Round...' },
                    ...detailQuery.data.rounds.map((r) => ({
                      value: r.id,
                      label: `R${r.roundNumber}: ${r.roundName}`,
                    })),
                  ]}
                />
                <SelectMenu
                  ariaLabel="Destination round"
                  value={toRoundId}
                  onChange={setToRoundId}
                  options={[
                    { value: '', label: 'To Round...' },
                    ...detailQuery.data.rounds.map((r) => ({
                      value: r.id,
                      label: `R${r.roundNumber}: ${r.roundName}`,
                    })),
                  ]}
                />
                <Input
                  type="number"
                  min={1}
                  value={topN}
                  onChange={(e) => setTopN(e.target.value)}
                  placeholder="Top N advance"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={!fromRoundId || !toRoundId}
                >
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  <span>Advance Qualified</span>
                </Button>
              </form>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500" aria-hidden="true" />
            <span>Tournaments</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {listQuery.isLoading ? (
            <Skeleton className="h-36 w-full rounded-[var(--radius-lg)]" />
          ) : (
            (listQuery.data ?? []).map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">{t.title}</span>
                    <Badge variant="info">{t.status}</Badge>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">{t.roundsCount} rounds</p>
                </div>
                <Link to={`/admin/tournaments/${t.id}`}>
                  <Button size="sm" variant="outline">
                    Open Director
                  </Button>
                </Link>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
