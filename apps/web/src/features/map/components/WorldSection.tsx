import * as React from 'react';
import { Lock, Mountain, Sparkles, Star, Trees, Castle, Crown, Compass } from 'lucide-react';
import {
  WorldTheme,
  type Level,
  type MapDirection,
  type World,
  type WorldProgressSummary,
} from '@codecrush/shared';
import { Badge, ProgressBar, cn } from '@codecrush/ui';
import { BiomeScenery } from '@/components/illustrations/BiomeScenery';
import { WORLD_VISUAL_REGISTRY } from '@/lib/worldThemes';
import { buildWorldLayoutGeometry } from '../mapGeometry';
import { LevelNode } from './LevelNode';

interface WorldSectionProps {
  world: World;
  worldIndex: number;
  levels: readonly Level[];
  summary: WorldProgressSummary;
  direction: MapDirection;
  reducedMotion: boolean;
  showLockedHints: boolean;
  onSelectLevel: (level: Level) => void;
  onArrowMove: (currentLevelNumber: number, direction: 'prev' | 'next') => void;
  registerNodeRef: (levelNumber: number, el: HTMLButtonElement | null) => void;
  sectionRef?: (el: HTMLElement | null) => void;
}

function WorldEmblemIcon({ theme }: { theme: WorldTheme }) {
  switch (theme) {
    case WorldTheme.VALLEY:
      return <Compass className="h-5 w-5" aria-hidden="true" />;
    case WorldTheme.MOUNTAINS:
      return <Mountain className="h-5 w-5" aria-hidden="true" />;
    case WorldTheme.FOREST:
      return <Trees className="h-5 w-5" aria-hidden="true" />;
    case WorldTheme.KINGDOM:
      return <Crown className="h-5 w-5" aria-hidden="true" />;
    case WorldTheme.CASTLE:
      return <Castle className="h-5 w-5" aria-hidden="true" />;
  }
}

export function WorldSection({
  world,
  worldIndex,
  levels,
  summary,
  direction,
  reducedMotion,
  showLockedHints,
  onSelectLevel,
  onArrowMove,
  registerNodeRef,
  sectionRef,
}: WorldSectionProps) {
  const visual = WORLD_VISUAL_REGISTRY[world.theme];

  const geometry = React.useMemo(
    () => buildWorldLayoutGeometry(levels, worldIndex, direction),
    [levels, worldIndex, direction],
  );

  return (
    <section
      id={world.id}
      ref={sectionRef}
      aria-labelledby={`${world.id}-heading`}
      className="relative overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-subtle)] shadow-[var(--shadow-card)]"
      style={{
        background: `linear-gradient(180deg, ${visual.skyVar} 0%, ${visual.groundVar} 100%)`,
      }}
    >
      <div
        className={cn(
          'relative z-20 flex flex-col gap-4 border-b border-white/20 bg-gradient-to-r px-5 py-5 text-white sm:flex-row sm:items-center sm:justify-between sm:px-7',
          visual.bannerGradientClass,
        )}
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] bg-white/20 backdrop-blur-xs">
              <WorldEmblemIcon theme={world.theme} />
            </span>
            <Badge className="border-white/30 bg-white/15 text-white">
              World {worldIndex + 1} | Levels {world.startLevel} to {world.endLevel}
            </Badge>
            {!summary.isUnlocked ? (
              <Badge className="border-white/30 bg-black/25 text-white">
                <Lock className="h-3 w-3" aria-hidden="true" />
                <span>Locked</span>
              </Badge>
            ) : summary.isCompleted ? (
              <Badge className="border-amber-300/60 bg-amber-400 text-slate-950">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Mastered</span>
              </Badge>
            ) : null}
          </div>
          <h2
            id={`${world.id}-heading`}
            className="font-display text-2xl font-bold tracking-tight sm:text-3xl"
          >
            {world.name}
          </h2>
          <p className="max-w-2xl text-sm text-white/90">{world.description}</p>
        </div>

        <div className="flex shrink-0 flex-col gap-2 rounded-[var(--radius-lg)] border border-white/25 bg-black/20 p-3.5 backdrop-blur-xs sm:w-56">
          <div className="flex items-center justify-between text-xs font-bold">
            <span>Stage Progress</span>
            <span className="tabular-nums">
              {summary.completedCount}/{summary.totalCount}
            </span>
          </div>
          <ProgressBar
            value={summary.completedCount}
            max={summary.totalCount}
            label={`${world.name} levels completed`}
            size="sm"
            tone="accent"
          />
          <div className="flex items-center justify-between text-xs font-semibold text-white/90">
            <span className="inline-flex items-center gap-1">
              <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-hidden="true" />
              <span>World Stars</span>
            </span>
            <span className="tabular-nums">
              {summary.earnedStars}/{summary.maxStars}
            </span>
          </div>
        </div>
      </div>

      <div className="relative w-full" style={{ height: `${geometry.totalHeightPx}px` }}>
        <BiomeScenery theme={world.theme} />

        <svg
          viewBox={`0 0 1000 ${geometry.totalHeightPx}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {geometry.segments.map((segment) => (
            <g key={segment.id}>
              <path
                d={segment.d}
                fill="none"
                stroke={visual.pathEdgeVar}
                strokeWidth="36"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                opacity={segment.isUnlocked ? 0.95 : 0.45}
              />
              <path
                d={segment.d}
                fill="none"
                stroke={visual.pathVar}
                strokeWidth="26"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                opacity={segment.isUnlocked ? 1 : 0.65}
              />
              {segment.isCompleted ? (
                <path
                  d={segment.d}
                  fill="none"
                  stroke={visual.accentVar}
                  strokeWidth="8"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  opacity="0.9"
                />
              ) : (
                <path
                  d={segment.d}
                  fill="none"
                  stroke={visual.pathEdgeVar}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray="10 12"
                  vectorEffect="non-scaling-stroke"
                  opacity={segment.isUnlocked ? 0.85 : 0.45}
                />
              )}
            </g>
          ))}
        </svg>

        {geometry.nodes.map(({ level, xPercent, yPx }) => (
          <LevelNode
            key={level.id}
            level={level}
            visual={visual}
            xPercent={xPercent}
            yPx={yPx}
            reducedMotion={reducedMotion}
            showLockedHints={showLockedHints}
            onSelectLevel={onSelectLevel}
            onArrowMove={onArrowMove}
            buttonRef={(el) => registerNodeRef(level.levelNumber, el)}
          />
        ))}
      </div>
    </section>
  );
}
