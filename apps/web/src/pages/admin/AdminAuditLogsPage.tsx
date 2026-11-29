import * as React from 'react';
import { History } from 'lucide-react';
import { Badge, Button, Card, CardContent, SelectMenu, Skeleton } from '@codecrush/ui';
import { AdminLayout } from '@/features/admin/components/AdminLayout';
import { useAdminAuditLogsQuery } from '@/features/admin/hooks/useAdminQueries';

export function AdminAuditLogsPage() {
  const [entityType, setEntityType] = React.useState('');
  const [page, setPage] = React.useState(1);

  const logsQuery = useAdminAuditLogsQuery({
    page,
    pageSize: 20,
    entityType: entityType || undefined,
  });

  return (
    <AdminLayout
      title="Administrative Audit Logs"
      description="Inspect immutable audit trail records for problem creation, bulk imports, archive toggles, topics, and level publications."
    >
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)]">
            <History className="h-4 w-4" aria-hidden="true" />
            <span>Filter by Entity Type</span>
          </div>
          <div className="w-full sm:w-64">
            <SelectMenu
              ariaLabel="Filter audit logs by entity"
              value={entityType}
              onChange={(val) => {
                setEntityType(val);
                setPage(1);
              }}
              options={[
                { value: '', label: 'All Entities' },
                { value: 'PROBLEM', label: 'Problem Catalog' },
                { value: 'IMPORT_BATCH', label: 'Import Batches' },
                { value: 'LEVEL', label: 'Level Revisions' },
                { value: 'TOPIC', label: 'Topics' },
                { value: 'USER', label: 'Admin Bootstrap' },
              ]}
            />
          </div>
        </CardContent>
      </Card>

      {logsQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-16 w-full rounded-[var(--radius-lg)]" />
        </div>
      ) : (logsQuery.data?.items.length ?? 0) === 0 ? (
        <Card className="p-8 text-center">
          <p className="font-display text-base font-bold text-[var(--text-primary)]">
            No audit events recorded for this filter.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {logsQuery.data?.items.map((log) => (
            <Card key={log.id}>
              <CardContent className="flex flex-col justify-between gap-2 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="info">{log.entityType}</Badge>
                    <Badge variant="neutral">{log.action}</Badge>
                    <span className="font-semibold text-sm text-[var(--text-primary)]">
                      {log.summary}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    Actor: {log.actorUsername ?? 'System'} | Target ID: {log.entityId}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-medium text-[var(--text-muted)]">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </CardContent>
            </Card>
          ))}

          {logsQuery.data && logsQuery.data.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-3 text-sm">
              <span className="text-[var(--text-secondary)]">
                Page {logsQuery.data.page} of {logsQuery.data.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= logsQuery.data.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </AdminLayout>
  );
}
