import { History, RotateCcw } from 'lucide-react';
import { RevisionStatus, type LevelRevisionSummary } from '@codecrush/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@codecrush/ui';

interface LevelRevisionHistoryProps {
  revisions: LevelRevisionSummary[];
  onLoadIntoDraft: (revision: LevelRevisionSummary) => void;
}

function revisionBadgeVariant(status: RevisionStatus) {
  if (status === RevisionStatus.PUBLISHED) return 'success';
  if (status === RevisionStatus.DRAFT) return 'warning';
  return 'neutral';
}

export function LevelRevisionHistory({ revisions, onLoadIntoDraft }: LevelRevisionHistoryProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <CardTitle>Revision History</CardTitle>
        </div>
        <CardDescription>
          Published revisions preserve historical player progress and problem completion links.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {revisions.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            No revisions saved yet. Save a draft or assign 6 problems to create Revision v1.
          </p>
        ) : (
          <div className="space-y-3">
            {revisions.map((rev) => (
              <div
                key={rev.id}
                className="flex flex-col justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-extrabold text-[var(--text-primary)]">
                      v{rev.revisionNumber}: {rev.title}
                    </span>
                    <Badge variant={revisionBadgeVariant(rev.status)}>{rev.status}</Badge>
                    <Badge variant="neutral">{rev.slots.length}/6 slots</Badge>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {rev.changeNote || 'No revision note recorded.'} | Updated{' '}
                    {new Date(rev.updatedAt).toLocaleString()}
                    {rev.publishedByUsername ? ` | Published by ${rev.publishedByUsername}` : ''}
                  </p>
                </div>

                {rev.status !== RevisionStatus.DRAFT && rev.slots.length > 0 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onLoadIntoDraft(rev)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Load into Draft</span>
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
