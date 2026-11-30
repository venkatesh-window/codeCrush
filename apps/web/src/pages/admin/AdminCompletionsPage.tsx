import * as React from 'react';
import { CheckCircle2, Search, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import {
  CompletionVerificationStatus,
  Platform,
  VerificationMethod,
  type AdminCompletionAuditEntry,
} from '@codecrush/shared';
import { Badge, Button, Card, CardContent, Dialog, SelectMenu, Skeleton } from '@codecrush/ui';
import { AdminLayout } from '@/features/admin/components/AdminLayout';
import {
  useAdminCompletionsQuery,
  useRejectAdminCompletionMutation,
} from '@/features/admin/hooks/useAdminQueries';

function verificationStatusBadge(status: CompletionVerificationStatus) {
  if (status === CompletionVerificationStatus.PLATFORM_VERIFIED) {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        <span>Platform Verified</span>
      </Badge>
    );
  }
  if (status === CompletionVerificationStatus.USER_CONFIRMED) {
    return (
      <Badge variant="info">
        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
        <span>User Confirmed</span>
      </Badge>
    );
  }
  return (
    <Badge variant="destructive">
      <XCircle className="h-3 w-3" aria-hidden="true" />
      <span>Rejected</span>
    </Badge>
  );
}

export function AdminCompletionsPage() {
  const [platform, setPlatform] = React.useState('');
  const [verificationStatus, setVerificationStatus] = React.useState('');
  const [verificationMethod, setVerificationMethod] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);

  const [rejectTarget, setRejectTarget] = React.useState<AdminCompletionAuditEntry | null>(null);
  const [rejectReason, setRejectReason] = React.useState('');
  const [actionError, setActionError] = React.useState<string | null>(null);

  const completionsQuery = useAdminCompletionsQuery({
    page,
    pageSize: 20,
    platform: platform || undefined,
    verificationStatus: verificationStatus || undefined,
    verificationMethod: verificationMethod || undefined,
    search: search.trim() || undefined,
  });

  const rejectMutation = useRejectAdminCompletionMutation();

  async function handleConfirmReject(event: React.FormEvent) {
    event.preventDefault();
    if (!rejectTarget) return;

    const trimmed = rejectReason.trim();
    if (trimmed.length < 3) {
      setActionError('Enter a clear moderation reason (at least 3 characters).');
      return;
    }

    setActionError(null);
    try {
      await rejectMutation.mutateAsync({
        completionId: rejectTarget.id,
        reason: trimmed,
      });
      setRejectTarget(null);
      setRejectReason('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to reject completion.');
    }
  }

  return (
    <AdminLayout
      title="Submission & Completion Audit"
      description="Inspect automatic Codeforces API verifications and user-confirmed Chrome extension completions, and reject invalid records with full audit trails."
    >
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block space-y-1">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Search
            </span>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Username, key, submission ID"
                className="h-10 w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--focus-ring)] focus:outline-none"
              />
            </div>
          </label>

          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Platform
            </span>
            <SelectMenu
              ariaLabel="Filter completions by platform"
              value={platform}
              onChange={(val) => {
                setPlatform(val);
                setPage(1);
              }}
              options={[
                { value: '', label: 'All Platforms' },
                { value: Platform.CODEFORCES, label: 'Codeforces' },
                { value: Platform.LEETCODE, label: 'LeetCode' },
              ]}
            />
          </div>

          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Status
            </span>
            <SelectMenu
              ariaLabel="Filter completions by verification status"
              value={verificationStatus}
              onChange={(val) => {
                setVerificationStatus(val);
                setPage(1);
              }}
              options={[
                { value: '', label: 'All Statuses' },
                {
                  value: CompletionVerificationStatus.PLATFORM_VERIFIED,
                  label: 'Platform Verified',
                },
                { value: CompletionVerificationStatus.USER_CONFIRMED, label: 'User Confirmed' },
                { value: CompletionVerificationStatus.REJECTED, label: 'Rejected' },
              ]}
            />
          </div>

          <div className="space-y-1">
            <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Method
            </span>
            <SelectMenu
              ariaLabel="Filter completions by verification method"
              value={verificationMethod}
              onChange={(val) => {
                setVerificationMethod(val);
                setPage(1);
              }}
              options={[
                { value: '', label: 'All Methods' },
                { value: VerificationMethod.CODEFORCES_API, label: 'Codeforces API' },
                { value: VerificationMethod.LEETCODE_API, label: 'LeetCode Public API' },
                {
                  value: VerificationMethod.LEETCODE_USER_CONFIRMATION,
                  label: 'LeetCode Honor System / Extension',
                },
              ]}
            />
          </div>
        </CardContent>
      </Card>

      {completionsQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full rounded-[var(--radius-lg)]" />
          <Skeleton className="h-20 w-full rounded-[var(--radius-lg)]" />
        </div>
      ) : (completionsQuery.data?.items.length ?? 0) === 0 ? (
        <Card className="p-8 text-center">
          <p className="font-display text-base font-bold text-[var(--text-primary)]">
            No completion records match these filters.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {completionsQuery.data?.items.map((item) => {
            const isRejected = item.verificationStatus === CompletionVerificationStatus.REJECTED;
            const rejectionReason =
              item.metadata && typeof item.metadata.rejectionReason === 'string'
                ? item.metadata.rejectionReason
                : null;

            return (
              <Card key={item.id}>
                <CardContent className="flex flex-col justify-between gap-4 p-4 lg:flex-row lg:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {verificationStatusBadge(item.verificationStatus)}
                      <Badge variant={item.platform === Platform.LEETCODE ? 'accent' : 'info'}>
                        {item.platform ?? 'LEGACY'}
                      </Badge>
                      {item.verificationMethod ? (
                        <Badge variant="neutral">{item.verificationMethod}</Badge>
                      ) : null}
                      {item.levelNumber ? (
                        <Badge variant="neutral">Level {item.levelNumber}</Badge>
                      ) : null}
                    </div>

                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      @{item.username} | {item.problemTitle} ({item.externalProblemKey})
                    </p>

                    <p className="text-xs text-[var(--text-secondary)]">
                      {item.platformSubmissionId
                        ? `External Submission ID: ${item.platformSubmissionId}`
                        : item.metadata?.source === 'web_honor_system'
                          ? 'User confirmed in web app (Honor System)'
                          : 'User self-reported via Chrome extension'}
                      {item.launchedAt
                        ? ` | Launched: ${new Date(item.launchedAt).toLocaleString()}`
                        : ''}
                      {item.verifiedAt
                        ? ` | Verified: ${new Date(item.verifiedAt).toLocaleString()}`
                        : ` | Recorded: ${new Date(item.solvedAt).toLocaleString()}`}
                    </p>

                    {isRejected && rejectionReason ? (
                      <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--action-destructive)]">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Rejection reason: {rejectionReason}</span>
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {!isRejected ? (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          setRejectTarget(item);
                          setRejectReason('');
                          setActionError(null);
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {completionsQuery.data && completionsQuery.data.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-3 text-sm">
              <span className="text-[var(--text-secondary)]">
                Page {completionsQuery.data.page} of {completionsQuery.data.totalPages}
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
                  disabled={page >= completionsQuery.data.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(completionsQuery.data?.totalPages ?? p, p + 1))
                  }
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRejectTarget(null);
            setRejectReason('');
            setActionError(null);
          }
        }}
        title="Reject Problem Completion"
        description={
          rejectTarget
            ? `Reject completion for @${rejectTarget.username} on ${rejectTarget.problemTitle} (${rejectTarget.externalProblemKey}). Rejected completions no longer count toward solved problem progress.`
            : undefined
        }
      >
        <form onSubmit={(e) => void handleConfirmReject(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="reject-reason-input"
              className="block text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]"
            >
              Moderation Reason
            </label>
            <textarea
              id="reject-reason-input"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain why this completion record is being rejected..."
              className="w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--focus-ring)] focus:outline-none"
            />
          </div>

          {actionError ? (
            <p role="alert" className="text-xs font-semibold text-[var(--action-destructive)]">
              {actionError}
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRejectTarget(null);
                setRejectReason('');
                setActionError(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={rejectMutation.isPending}>
              {rejectMutation.isPending ? 'Rejecting...' : 'Confirm Rejection'}
            </Button>
          </div>
        </form>
      </Dialog>
    </AdminLayout>
  );
}
