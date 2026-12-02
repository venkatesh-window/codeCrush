import * as React from 'react';
import { ArrowDownUp, Compass, LocateFixed, Lock } from 'lucide-react';
import type { MapDirection, World, WorldProgressSummary } from '@codecrush/shared';
import { Button, cn } from '@codecrush/ui';

interface WorldNavBarProps {
  worlds: readonly World[];
  summaries: readonly WorldProgressSummary[];
  activeWorldId: string;
  currentLevelNumber: number;
  mapDirection?: MapDirection;
  onToggleMapDirection?: () => void;
  onJumpToWorld: (worldId: string) => void;
  onJumpToCurrentLevel: () => void;
}

export function WorldNavBar({
  worlds,
  summaries,
  activeWorldId,
  currentLevelNumber,
  mapDirection,
  onToggleMapDirection,
  onJumpToWorld,
  onJumpToCurrentLevel,
}: WorldNavBarProps) {
  return (
    <div className="sticky top-16 z-30 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-2.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0"
          role="navigation"
          aria-label="World biome shortcuts"
        >
          {worlds.map((world, idx) => {
            const summary = summaries[idx];
            const isActive = activeWorldId === world.id;
            const isUnlocked = summary?.isUnlocked ?? false;
            const completed = summary?.completedCount ?? 0;
            const total = Math.max(1, summary?.totalCount ?? 20);
            const pct = Math.min(100, Math.round((completed / total) * 100));

            return (
              <button
                key={world.id}
                type="button"
                onClick={() => onJumpToWorld(world.id)}
                className={cn(
                  'group relative flex shrink-0 flex-col gap-1 overflow-hidden rounded-[var(--radius-md)] border px-3 py-1.5 text-left transition-all cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                  isActive
                    ? 'border-[var(--action-primary-depth)] bg-[var(--action-primary)] text-white shadow-xs'
                    : isUnlocked
                      ? 'border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:bg-[var(--surface-muted)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-page)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap">
                  {isUnlocked ? (
                    <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    W{idx + 1}: {world.name}
                  </span>
                  <span className="ml-0.5 text-[11px] opacity-80 tabular-nums">
                    {completed}/{summary?.totalCount ?? 20}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-1 w-full overflow-hidden rounded-full',
                    isActive ? 'bg-white/25' : 'bg-black/10 dark:bg-white/10',
                  )}
                >
                  <span
                    className={cn(
                      'block h-full rounded-full transition-all',
                      isActive ? 'bg-white' : 'bg-[var(--action-primary)]',
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="hidden items-center gap-3 text-[11px] font-medium text-[var(--text-secondary)] xl:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
              Done
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-amber-400/40"
                aria-hidden="true"
              />
              Current
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" aria-hidden="true" />
              Open
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]"
                aria-hidden="true"
              />
              Locked
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onToggleMapDirection && mapDirection ? (
              <Button
                size="sm"
                variant="outline"
                onClick={onToggleMapDirection}
                title="Toggle map elevation order"
                className="hidden sm:inline-flex"
              >
                <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{mapDirection === 'top-to-bottom' ? '1 to 100' : 'Summit Ascent'}</span>
              </Button>
            ) : null}

            <Button size="sm" variant="accent" onClick={onJumpToCurrentLevel}>
              <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Jump to Level {currentLevelNumber}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
