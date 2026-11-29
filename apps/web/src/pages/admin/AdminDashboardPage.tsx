import { Link } from 'react-router';
import { CheckCircle2, Database, FileUp, Layers, ShieldAlert, Tag } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ProgressBar,
  Skeleton,
} from '@codecrush/ui';
import { AdminLayout } from '@/features/admin/components/AdminLayout';
import { AdminStatsCard } from '@/features/admin/components/AdminStatsCard';
import { useAdminDashboardQuery } from '@/features/admin/hooks/useAdminQueries';

export function AdminDashboardPage() {
  const { data, isLoading, isError } = useAdminDashboardQuery();

  return (
    <AdminLayout
      title="Platform Curation Overview"
      description="Monitor imported LeetCode and Codeforces problems, level publishing readiness across all 100 stages, and recent administrative activity."
      actions={
        <>
          <Link to="/admin/problems/import">
            <Button variant="secondary" size="sm">
              <FileUp className="h-4 w-4" aria-hidden="true" />
              <span>Import Problems</span>
            </Button>
          </Link>
          <Link to="/admin/levels">
            <Button variant="primary" size="sm">
              <Layers className="h-4 w-4" aria-hidden="true" />
              <span>Configure Levels</span>
            </Button>
          </Link>
        </>
      }
    >
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-32 w-full rounded-[var(--radius-xl)]" />
          <Skeleton className="h-32 w-full rounded-[var(--radius-xl)]" />
          <Skeleton className="h-32 w-full rounded-[var(--radius-xl)]" />
          <Skeleton className="h-32 w-full rounded-[var(--radius-xl)]" />
        </div>
      ) : isError || !data ? (
        <Card className="p-6">
          <div className="flex items-center gap-3 text-sm font-semibold text-[var(--action-destructive)]">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            <span>Unable to load admin dashboard metrics. Confirm database connectivity.</span>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <AdminStatsCard
              label="Active Catalog Problems"
              value={data.activeProblems}
              hint={`${data.archivedProblems} archived | ${data.totalProblems} total`}
              icon={Database}
              tone="primary"
            />
            <AdminStatsCard
              label="Published Levels"
              value={`${data.publishedLevels} / ${data.totalLevels}`}
              hint={`${data.incompleteLevels} awaiting 6-problem publish`}
              icon={CheckCircle2}
              tone="info"
            />
            <AdminStatsCard
              label="Pending Draft Edits"
              value={data.draftLevelsWithChanges}
              hint="Levels with unpublished draft revisions"
              icon={Layers}
              tone="warning"
            />
            <AdminStatsCard
              label="Normalized Topics"
              value={data.totalTopics}
              hint={`${data.leetcodeProblems} LeetCode | ${data.codeforcesProblems} Codeforces`}
              icon={Tag}
              tone="accent"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-1">
              <CardHeader>
                <CardTitle>Catalog Coverage</CardTitle>
                <CardDescription>
                  Each published level requires 6 unique active problems.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ProgressBar
                  value={data.publishedLevels}
                  max={Math.max(1, data.totalLevels)}
                  label="Published World Levels"
                  showValueLabel
                  tone="primary"
                />
                <div className="space-y-2 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 text-xs text-[var(--text-secondary)]">
                  <div className="flex justify-between font-semibold">
                    <span>LeetCode Active</span>
                    <span className="tabular-nums text-[var(--text-primary)]">
                      {data.leetcodeProblems}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>Codeforces Active</span>
                    <span className="tabular-nums text-[var(--text-primary)]">
                      {data.codeforcesProblems}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>Archived Entries</span>
                    <span className="tabular-nums text-[var(--text-primary)]">
                      {data.archivedProblems}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle>Recent Admin Activity</CardTitle>
                    <CardDescription>
                      Audited problem imports, edits, and level revision publications.
                    </CardDescription>
                  </div>
                  <Link to="/admin/audit-logs">
                    <Button variant="ghost" size="sm">
                      View All
                    </Button>
                  </Link>
                </div>
              </CardHeader>
              <CardContent>
                {data.recentAuditLogs.length === 0 ? (
                  <p className="text-sm text-[var(--text-secondary)]">
                    No administrative actions recorded yet.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {data.recentAuditLogs.map((log) => (
                      <li
                        key={log.id}
                        className="flex flex-col justify-between gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-3.5 py-2.5 sm:flex-row sm:items-center"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="neutral">{log.action}</Badge>
                            <span className="text-xs font-bold text-[var(--text-primary)]">
                              {log.summary}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">
                            By {log.actorUsername ?? 'System'}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs text-[var(--text-muted)]">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
