import * as React from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import type { LevelAdvisoryWarning } from '@codecrush/shared';
import { Badge, Button, Dialog, Label, Textarea } from '@codecrush/ui';

interface PublishConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  levelNumber: number;
  levelTitle: string;
  slotCount: number;
  warnings: LevelAdvisoryWarning[];
  isPublishing: boolean;
  onConfirmPublish: (changeNote: string | null) => Promise<void>;
}

export function PublishConfirmationDialog({
  open,
  onOpenChange,
  levelNumber,
  levelTitle,
  slotCount,
  warnings,
  isPublishing,
  onConfirmPublish,
}: PublishConfirmationDialogProps) {
  const [changeNote, setChangeNote] = React.useState('');

  React.useEffect(() => {
    if (open) setChangeNote('');
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Publish Level ${levelNumber}: ${levelTitle}`}
      description="Publishing replaces the live level revision shown to players on /map while preserving all historical UserLevelProgress and UserProblemCompletion rows."
      headerBadge={
        <Badge variant="success" className="mb-1">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Six-Problem Publish Check</span>
        </Badge>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text-primary)]">
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-[var(--status-success)]"
            aria-hidden="true"
          />
          <span>{slotCount}/6 distinct active problems verified in draft.</span>
        </div>

        {warnings.length > 0 ? (
          <div className="space-y-2 rounded-[var(--radius-lg)] border border-amber-500/40 bg-[var(--status-warning-bg)] p-3.5">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--status-warning)]">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              <span>Advisory Curation Warnings ({warnings.length})</span>
            </div>
            <ul className="space-y-1.5 text-xs text-[var(--text-primary)]">
              {warnings.map((warning, idx) => (
                <li key={`${warning.code}-${idx}`}>{warning.message}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="publish-change-note">Revision Change Note (Optional)</Label>
          <Textarea
            id="publish-change-note"
            rows={2}
            value={changeNote}
            onChange={(e) => setChangeNote(e.target.value)}
            placeholder="Describe what changed in this revision (e.g. Updated Slot 3 to binary search challenge)"
          />
        </div>

        <div className="flex justify-end gap-2.5 border-t border-[var(--border-subtle)] pt-4">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            isLoading={isPublishing}
            onClick={() => void onConfirmPublish(changeNote.trim() || null)}
          >
            Confirm & Publish Level
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
