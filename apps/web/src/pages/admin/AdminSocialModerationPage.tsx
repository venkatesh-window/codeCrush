import * as React from 'react';
import { RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ModerationReportStatus, ProfileVisibility } from '@codecrush/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Skeleton,
} from '@codecrush/ui';
import { AdminLayout } from '@/features/admin/components/AdminLayout';
import {
  useAdminSocialReportsQuery,
  useModerateAdminUserMutation,
  useRebuildLeaderboardsMutation,
  useResolveAdminReportMutation,
} from '@/features/social/hooks/useSocial';

export function AdminSocialModerationPage() {
  const reportsQuery = useAdminSocialReportsQuery();
  const resolveMut = useResolveAdminReportMutation();
  const moderateMut = useModerateAdminUserMutation();
  const rebuildMut = useRebuildLeaderboardsMutation();

  const [targetUserId, setTargetUserId] = React.useState('');
  const [moderateReason, setModerateReason] = React.useState('');
  const [notice, setNotice] = React.useState<string | null>(null);

  return (
    <AdminLayout
      title="Social Moderation & Leaderboards"
      description="Inspect safety reports, enforce public profile restrictions or competition suspensions, and refresh PostgreSQL leaderboard aggregates."
      actions={
        <Button
          size="sm"
          variant="secondary"
          isLoading={rebuildMut.isPending}
          onClick={async () => {
            const res = await rebuildMut.mutateAsync();
            setNotice(`Rebuilt ${res.rebuilt.length} leaderboard snapshots cleanly.`);
          }}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Rebuild Leaderboard Snapshots</span>
        </Button>
      }
    >
      {notice ? (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-3 text-xs font-semibold"
        >
          {notice}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-500" aria-hidden="true" />
            <span>Direct Account Moderation</span>
          </CardTitle>
          <CardDescription>
            Hide abusive public profiles or suspend suspicious accounts from competition play.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await moderateMut.mutateAsync({
                userId: targetUserId.trim(),
                input: {
                  profileVisibility: ProfileVisibility.PRIVATE,
                  showOnLeaderboard: false,
                  isCompetitionSuspended: true,
                  reason: moderateReason.trim(),
                },
              });
              setNotice(`Applied moderation sanctions to user ${targetUserId.trim()}.`);
              setTargetUserId('');
              setModerateReason('');
            }}
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            <Input
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              placeholder="Target User ID"
              required
            />
            <Input
              value={moderateReason}
              onChange={(e) => setModerateReason(e.target.value)}
              placeholder="Audit moderation reason"
              required
            />
            <Button type="submit" variant="destructive" isLoading={moderateMut.isPending}>
              Restrict Profile &amp; Suspend Contests
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
            <span>Moderation Reports</span>
          </CardTitle>
          <CardDescription>
            Open and reviewed player conduct / competition integrity reports.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {reportsQuery.isLoading ? (
            <Skeleton className="h-40 w-full rounded-[var(--radius-lg)]" />
          ) : (reportsQuery.data?.length ?? 0) === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">No moderation reports submitted.</p>
          ) : (
            reportsQuery.data?.map((rep) => (
              <div
                key={rep.id}
                className="flex flex-col justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm">@{rep.reportedUsername}</span>
                    <Badge
                      variant={rep.status === ModerationReportStatus.OPEN ? 'warning' : 'success'}
                    >
                      {rep.status}
                    </Badge>
                    <Badge variant="neutral">{rep.category}</Badge>
                  </div>
                  <p className="text-[var(--text-secondary)]">
                    Reported by @{rep.reporterUsername}: {rep.reason}
                  </p>
                </div>

                {rep.status === ModerationReportStatus.OPEN ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={async () => {
                        await resolveMut.mutateAsync({
                          id: rep.id,
                          input: {
                            status: ModerationReportStatus.RESOLVED,
                            resolutionNote: 'Public profile disabled following moderation review.',
                            disablePublicProfile: true,
                          },
                        });
                        setNotice(`Resolved report and restricted @${rep.reportedUsername}.`);
                      }}
                    >
                      Hide Public Profile &amp; Resolve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await resolveMut.mutateAsync({
                          id: rep.id,
                          input: {
                            status: ModerationReportStatus.DISMISSED,
                            resolutionNote: 'Reviewed with no action needed.',
                          },
                        });
                        setNotice(`Dismissed report for @${rep.reportedUsername}.`);
                      }}
                    >
                      Dismiss
                    </Button>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
