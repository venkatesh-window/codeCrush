import * as React from 'react';
import { Castle, CheckCircle2, Compass, Crown, Lock, Mountain, Trees } from 'lucide-react';
import { WorldTheme, type World, type WorldProgressSummary } from '@codecrush/shared';
import { cn } from '@codecrush/ui';
import { WORLD_VISUAL_REGISTRY } from '@/lib/worldThemes';

interface WorldOverviewStripProps {
  worlds: readonly World[];
  summaries: readonly WorldProgressSummary[];
  activeWorldId: string;
  currentLevelNumber: number;
  onSelectWorld: (worldId: string) => void;
}

function BiomeMiniIcon({ theme }: { theme: WorldTheme }) {
  switch (theme) {
    case WorldTheme.VALLEY:
      return <Compass className="h-4 w-4" aria-hidden="true" />;
    case WorldTheme.MOUNTAINS:
      return <Mountain className="h-4 w-4" aria-hidden="true" />;
    case WorldTheme.FOREST:
      return <Trees className="h-4 w-4" aria-hidden="true" />;
    case WorldTheme.KINGDOM:
      return <Crown className="h-4 w-4" aria-hidden="true" />;
    case WorldTheme.CASTLE:
      return <Castle className="h-4 w-4" aria-hidden="true" />;
  }
}

export function WorldOverviewStrip({
  worlds,
  summaries,
  activeWorldId,
  currentLevelNumber,
  onSelectWorld,
}: WorldOverviewStripProps) {
  return (
    <div className="relative rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)]/80 p-3 backdrop-blur-xs">
      <div className="mb-2 flex items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        <span>Expedition Route Overview</span>
        <span className="font-mono-code tabular-nums">5 Regions | 100 Stages</span>
      </div>

      <div className="relative grid grid-cols-2 gap-2 sm:grid-cols-5">
        {worlds.map((world, idx) => {
          const summary = summaries[idx];
          const visual = WORLD_VISUAL_REGISTRY[world.theme];
          const isUnlocked = summary?.isUnlocked ?? idx === 0;
          const isCompleted = summary?.isCompleted ?? false;
          const isCurrentWorld =
            currentLevelNumber >= world.startLevel && currentLevelNumber <= world.endLevel;
          const isViewing = activeWorldId === world.id;
          const done = summary?.completedCount ?? 0;
          const total = Math.max(1, summary?.totalCount ?? 20);
          const pct = Math.min(100, Math.round((done / total) * 100));

          return (
            <button
              key={world.id}
              type="button"
              onClick={() => onSelectWorld(world.id)}
              className={cn(
                'group relative flex flex-col gap-1.5 overflow-hidden rounded-[var(--radius-md)] border p-2.5 text-left transition-all cursor-pointer',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                isCurrentWorld || isViewing
                  ? 'border-[var(--action-primary)] bg-[var(--surface-card)] shadow-xs'
                  : isUnlocked
                    ? 'border-[var(--border-subtle)] bg-[var(--surface-card)]/85 hover:border-[var(--border-strong)] hover:bg-[var(--surface-card)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-page)]/80 opacity-75 hover:opacity-100',
              )}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span
                  className={cn(
                    'inline-flex h-6 w-6 items-center justify-center rounded-[var(--radius-sm)] text-white bg-gradient-to-br',
                    visual.bannerGradientClass,
                  )}
                >
                  <BiomeMiniIcon theme={world.theme} />
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                  {isCompleted ? (
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-[var(--status-success)]"
                      aria-hidden="true"
                    />
                  ) : !isUnlocked ? (
                    <Lock className="h-3 w-3" aria-hidden="true" />
                  ) : isCurrentWorld ? (
                    <span className="rounded-full bg-[var(--action-accent-tint)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--action-accent-depth)] dark:text-[var(--action-accent)]">
                      Here
                    </span>
                  ) : null}
                  <span>
                    {done}/{summary?.totalCount ?? 20}
                  </span>
                </span>
              </div>

              <div>
                <p className="truncate font-display text-xs font-bold text-[var(--text-primary)]">
                  {idx + 1}. {world.name}
                </p>
                <p className="font-mono-code text-[10px] text-[var(--text-muted)]">
                  Lv. {world.startLevel}-{world.endLevel}
                </p>
              </div>

              <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                <div
                  className={cn('h-full rounded-full bg-gradient-to-r', visual.bannerGradientClass)}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
