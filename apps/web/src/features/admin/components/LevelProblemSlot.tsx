import { ArrowDown, ArrowUp, GripVertical, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { CatalogProblem } from '@codecrush/shared';
import { Badge, Button, cn } from '@codecrush/ui';
import { DifficultyBadge } from '@/components/problems/DifficultyBadge';
import { PlatformBadge } from '@/components/problems/PlatformBadge';
import { TopicBadge } from '@/components/problems/TopicBadge';

interface LevelProblemSlotProps {
  slotOrder: number;
  problem: CatalogProblem | null;
  totalSlotsFilled: number;
  onAssign: (slotOrder: number) => void;
  onRemove: (slotOrder: number) => void;
  onMoveUp: (slotOrder: number) => void;
  onMoveDown: (slotOrder: number) => void;
  onDragStartSlot: (slotOrder: number) => void;
  onDropOnSlot: (targetSlotOrder: number) => void;
  isDragTarget?: boolean;
}

export function LevelProblemSlot({
  slotOrder,
  problem,
  totalSlotsFilled,
  onAssign,
  onRemove,
  onMoveUp,
  onMoveDown,
  onDragStartSlot,
  onDropOnSlot,
  isDragTarget = false,
}: LevelProblemSlotProps) {
  const canMoveUp = Boolean(problem) && slotOrder > 1;
  const canMoveDown = Boolean(problem) && slotOrder < totalSlotsFilled;

  return (
    <div
      draggable={Boolean(problem)}
      onDragStart={() => problem && onDragStartSlot(slotOrder)}
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        onDropOnSlot(slotOrder);
      }}
      className={cn(
        'flex flex-col gap-3 rounded-[var(--radius-lg)] border p-4 transition-all sm:flex-row sm:items-center sm:justify-between',
        problem
          ? 'border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]'
          : 'border-dashed border-[var(--border-strong)] bg-[var(--surface-elevated)]/60',
        isDragTarget && 'ring-2 ring-[var(--focus-ring)]',
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
          {problem ? (
            <GripVertical
              className="h-4 w-4 cursor-grab text-[var(--text-muted)]"
              aria-hidden="true"
            />
          ) : null}
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-elevated)] font-display text-xs font-extrabold text-[var(--text-primary)]">
            {slotOrder}
          </span>
        </div>

        {problem ? (
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <PlatformBadge platform={problem.platform} />
              <span className="font-mono-code text-xs font-bold text-[var(--text-secondary)]">
                {problem.externalProblemKey}
              </span>
              <DifficultyBadge difficulty={problem.difficulty} />
              {!problem.isActive ? <Badge variant="destructive">Archived</Badge> : null}
            </div>

            <div className="truncate font-display text-base font-bold text-[var(--text-primary)]">
              {problem.title}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {problem.topics.map((topic) => (
                <TopicBadge key={topic.id} name={topic.name} />
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <div className="font-display text-sm font-bold text-[var(--text-primary)]">
              Slot {slotOrder} Empty
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Assign an active LeetCode or Codeforces problem (6 required to publish).
            </p>
          </div>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        {problem ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!canMoveUp}
              onClick={() => onMoveUp(slotOrder)}
              aria-label={`Move slot ${slotOrder} up`}
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!canMoveDown}
              onClick={() => onMoveDown(slotOrder)}
              aria-label={`Move slot ${slotOrder} down`}
            >
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => onAssign(slotOrder)}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Replace</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onRemove(slotOrder)}
              aria-label={`Remove slot ${slotOrder}`}
            >
              <Trash2 className="h-4 w-4 text-[var(--action-destructive)]" aria-hidden="true" />
            </Button>
          </>
        ) : (
          <Button type="button" size="sm" variant="secondary" onClick={() => onAssign(slotOrder)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Assign Problem</span>
          </Button>
        )}
      </div>
    </div>
  );
}
