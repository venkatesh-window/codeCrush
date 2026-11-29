import * as React from 'react';
import { Compass, Lock, Sparkles, Target } from 'lucide-react';
import type { World, WorldProgressSummary } from '@codecrush/shared';
import { Button, cn } from '@codecrush/ui';

interface WorldNavBarProps {
  worlds: readonly World[];
  summaries: readonly WorldProgressSummary[];
  activeWorldId: string;
  currentLevelNumber: number;
  isDemoMode?: boolean;
  onJumpToWorld: (worldId: string) => void;
  onJumpToCurrentLevel: () => void;
}

export function WorldNavBar({
  worlds,
  summaries,
  activeWorldId,
  currentLevelNumber,
  isDemoMode = false,
  onJumpToWorld,
  onJumpToCurrentLevel,
}: WorldNavBarProps) {
  return (
    <div className="sticky top-16 z-30 border-b border-[var(--border-subtle)] bg-[var(--surface-page)]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0"
          role="navigation"
          aria-label="World biome shortcuts"
        >
          {worlds.map((world, idx) => {
            const summary = summaries[idx];
            const isActive = activeWorldId === world.id;
            const isUnlocked = summary?.isUnlocked ?? false;
            return (
              <button
                key={world.id}
                type="button"
                onClick={() => onJumpToWorld(world.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 rounded-[var(--radius-pill)] border px-3 py-1.5 text-xs font-bold transition-all cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                  isActive
                    ? 'border-[var(--action-primary-depth)] bg-[var(--action-primary)] text-white shadow-sm'
                    : isUnlocked
                      ? 'border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                )}
              >
                {isUnlocked ? (
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Lock className="h-3 w-3" aria-hidden="true" />
                )}
                <span>
                  W{idx + 1}: {world.name}
                </span>
                <span className="opacity-80 tabular-nums">
                  ({summary?.completedCount ?? 0}/{summary?.totalCount ?? 20})
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="hidden items-center gap-3 text-[11px] font-semibold text-[var(--text-secondary)] xl:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
              Completed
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
              Unlocked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full bg-[var(--border-strong)]"
                aria-hidden="true"
              />
              Locked
            </span>
          </div>

          <Button size="sm" variant="accent" onClick={onJumpToCurrentLevel}>
            <Target className="h-4 w-4" aria-hidden="true" />
            <span>Jump to Level {currentLevelNumber}</span>
          </Button>
        </div>
      </div>

      <div
        className={cn(
          'border-t border-[var(--border-subtle)] px-4 py-1.5 text-center text-xs font-medium text-[var(--text-secondary)] sm:px-6',
          isDemoMode ? 'bg-[var(--action-accent-tint)]/60' : 'bg-[var(--action-primary-tint)]/55',
        )}
      >
        <span className="inline-flex items-center gap-1.5">
          <Sparkles
            className={cn(
              'h-3.5 w-3.5',
              isDemoMode ? 'text-[var(--action-accent)]' : 'text-[var(--action-primary)]',
            )}
            aria-hidden="true"
          />
          <span>
            {isDemoMode
              ? 'Isolated Demo Sandbox: Click any unlocked node to inspect its 6 coding slots and test local demo progression.'
              : 'Persistent Account Map: Your progression is synced with PostgreSQL. Click your current level to inspect its 6 coding slots.'}
          </span>
        </span>
      </div>
    </div>
  );
}
