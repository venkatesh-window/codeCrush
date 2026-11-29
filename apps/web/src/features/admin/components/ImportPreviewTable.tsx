import { AlertTriangle, CheckCircle2, Copy, XCircle } from 'lucide-react';
import { ImportRowStatus, type ImportRowPreview } from '@codecrush/shared';
import { Badge } from '@codecrush/ui';
import { DifficultyBadge } from '@/components/problems/DifficultyBadge';
import { PlatformBadge } from '@/components/problems/PlatformBadge';

function statusBadge(status: ImportRowStatus) {
  if (status === ImportRowStatus.VALID) {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        <span>Valid</span>
      </Badge>
    );
  }
  if (
    status === ImportRowStatus.DUPLICATE_EXISTING ||
    status === ImportRowStatus.DUPLICATE_IN_FILE
  ) {
    return (
      <Badge variant="warning">
        <Copy className="h-3 w-3" aria-hidden="true" />
        <span>{status === ImportRowStatus.DUPLICATE_IN_FILE ? 'File Dup' : 'Existing'}</span>
      </Badge>
    );
  }
  return (
    <Badge variant="destructive">
      <XCircle className="h-3 w-3" aria-hidden="true" />
      <span>Invalid</span>
    </Badge>
  );
}

export function ImportPreviewTable({ rows }: { rows: ImportRowPreview[] }) {
  return (
    <div className="overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-card)]">
      <div className="max-h-96 overflow-auto">
        <table className="w-full border-collapse text-left text-xs sm:text-sm">
          <thead className="sticky top-0 z-10 bg-[var(--surface-elevated)] text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            <tr className="border-b border-[var(--border-subtle)]">
              <th className="px-3.5 py-2.5">Row</th>
              <th className="px-3.5 py-2.5">Status</th>
              <th className="px-3.5 py-2.5">Platform & Key</th>
              <th className="px-3.5 py-2.5">Title & Difficulty</th>
              <th className="px-3.5 py-2.5">Diagnostics</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {rows.map((row) => {
              const title = row.normalized?.title ?? String(row.raw['title'] ?? 'Untitled');
              const key =
                row.normalized?.externalProblemKey ??
                String(
                  row.raw['externalProblemKey'] ??
                    row.raw['external_problem_key'] ??
                    row.raw['externalProblemId'] ??
                    '-',
                );

              return (
                <tr key={row.rowNumber} className="align-top">
                  <td className="px-3.5 py-3 font-mono-code font-bold text-[var(--text-muted)]">
                    #{row.rowNumber}
                  </td>
                  <td className="px-3.5 py-3">{statusBadge(row.status)}</td>
                  <td className="px-3.5 py-3">
                    {row.normalized ? (
                      <div className="flex flex-col items-start gap-1">
                        <PlatformBadge platform={row.normalized.platform} />
                        <span className="font-mono-code text-xs text-[var(--text-secondary)]">
                          {key}
                        </span>
                      </div>
                    ) : (
                      <span className="font-mono-code text-xs text-[var(--text-secondary)]">
                        {String(row.raw['platform'] ?? '-')} | {key}
                      </span>
                    )}
                  </td>
                  <td className="px-3.5 py-3">
                    <div className="font-semibold text-[var(--text-primary)]">{title}</div>
                    {row.normalized ? (
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <DifficultyBadge difficulty={row.normalized.difficulty} />
                        {row.normalized.topics.slice(0, 3).map((t) => (
                          <Badge key={t} variant="neutral">
                            {t}
                          </Badge>
                        ))}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3.5 py-3">
                    {row.errors.length > 0 ? (
                      <ul className="space-y-1 text-xs font-medium text-[var(--action-destructive)]">
                        {row.errors.map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                      </ul>
                    ) : row.warnings.length > 0 ? (
                      <div className="inline-flex items-start gap-1.5 text-xs text-[var(--status-warning)]">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{row.warnings.join(' ')}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-[var(--status-success)]">Ready to import</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
