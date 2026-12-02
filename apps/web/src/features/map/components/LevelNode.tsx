import * as React from 'react';
import { motion } from 'framer-motion';
import { Check, Crown, Flag, Lock, Play } from 'lucide-react';
import { LevelStatus, type Level } from '@codecrush/shared';
import { StarRating, Tooltip, cn } from '@codecrush/ui';
import type { WorldVisualConfig } from '@/lib/worldThemes';

interface LevelNodeProps {
  level: Level;
  visual: WorldVisualConfig;
  xPercent: number;
  yPx: number;
  reducedMotion: boolean;
  showLockedHints: boolean;
  onSelectLevel: (level: Level) => void;
  onArrowMove: (currentLevelNumber: number, direction: 'prev' | 'next') => void;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}

export function LevelNode({
  level,
  visual,
  xPercent,
  yPx,
  reducedMotion,
  showLockedHints,
  onSelectLevel,
  onArrowMove,
  buttonRef,
}: LevelNodeProps) {
  const [lockedFeedback, setLockedFeedback] = React.useState(false);

  const isLocked = level.status === LevelStatus.LOCKED;
  const isCompleted = level.status === LevelStatus.COMPLETED;
  const isInProgress = level.status === LevelStatus.IN_PROGRESS;
  const isCurrent = level.status === LevelStatus.CURRENT || Boolean(level.isCurrent);
  const solvedCount = level.completedProblemCount ?? 0;
  const isMilestone = Boolean(level.isMilestone) || level.levelNumber % 10 === 0;

  const nodeSizeClass = isMilestone ? 'h-20 w-20 sm:h-22 sm:w-22' : 'h-16 w-16 sm:h-18 sm:w-18';
  const progressFraction = Math.min(1, Math.max(0, solvedCount / 6));
  const ringRadius = isMilestone ? 42 : 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressFraction);

  const handleClick = () => {
    if (isLocked) {
      setLockedFeedback(true);
      window.setTimeout(() => setLockedFeedback(false), 500);
      return;
    }
    onSelectLevel(level);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault();
      onArrowMove(level.levelNumber, 'next');
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault();
      onArrowMove(level.levelNumber, 'prev');
    }
  };

  const stateSurfaceClass = isLocked
    ? 'bg-[var(--status-locked-bg)] text-[var(--status-locked-ink)] border-2 border-[var(--border-strong)] border-b-4 cursor-not-allowed opacity-90'
    : isCompleted
      ? 'bg-emerald-600 text-white border-2 border-emerald-800 border-b-[5px] border-b-emerald-900 hover:bg-emerald-500 cursor-pointer'
      : isCurrent || isInProgress
        ? cn(
            visual.nodeBgClass,
            'border-2 border-b-[5px] cursor-pointer',
            visual.nodeBorderClass,
            visual.nodeHoverClass,
          )
        : cn(
            visual.nodeBgClass,
            'border-2 border-b-[5px] cursor-pointer brightness-105',
            visual.nodeBorderClass,
            visual.nodeHoverClass,
          );

  const tooltipText = isLocked
    ? `Complete Level ${Math.max(1, level.levelNumber - 1)} to unlock`
    : `Level ${level.levelNumber}: ${level.title} (${solvedCount}/6 solved)`;

  const nodeButton = (
    <div
      className={cn(
        'relative rounded-full p-1 transition-transform',
        isLocked
          ? 'bg-black/5 dark:bg-white/5'
          : 'bg-white/75 ring-1 ring-black/10 shadow-md backdrop-blur-xs dark:bg-slate-900/75 dark:ring-white/15',
      )}
    >
      <motion.button
        ref={buttonRef}
        type="button"
        data-level-node={level.levelNumber}
        aria-disabled={isLocked || undefined}
        aria-label={`Level ${level.levelNumber}, ${level.title}, status ${level.status.toLowerCase().replace('_', ' ')}, ${level.stars} of 3 stars`}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        whileHover={!isLocked && !reducedMotion ? { scale: 1.07, y: -3 } : undefined}
        whileTap={!isLocked && !reducedMotion ? { scale: 0.96, y: 2 } : undefined}
        animate={lockedFeedback && !reducedMotion ? { x: [-4, 4, -3, 3, 0] } : undefined}
        transition={{ duration: 0.2 }}
        className={cn(
          'relative flex flex-col items-center justify-center overflow-visible rounded-full select-none',
          'shadow-[var(--shadow-node)] transition-colors',
          'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-page)]',
          nodeSizeClass,
          stateSurfaceClass,
        )}
      >
        {!isLocked ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-2 top-1 h-1/3 rounded-full bg-gradient-to-b from-white/35 to-transparent"
          />
        ) : null}

        {isCurrent && !reducedMotion ? (
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-3 rounded-full border-2 border-amber-400/85"
            animate={{ scale: [1, 1.12, 1], opacity: [0.85, 0.25, 0.85] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          />
        ) : isCurrent ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-3 rounded-full border-2 border-amber-400"
          />
        ) : null}

        {isInProgress ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 96 96"
            className="pointer-events-none absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)] -rotate-90"
          >
            <circle
              cx="48"
              cy="48"
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.3)"
              strokeWidth="5"
            />
            <circle
              cx="48"
              cy="48"
              r={ringRadius}
              fill="none"
              stroke="#fbbf24"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringDashOffset}
            />
          </svg>
        ) : null}

        {isMilestone ? (
          <Crown
            className={cn(
              'mb-0.5 h-3.5 w-3.5',
              isLocked ? 'text-[var(--status-locked-ink)]' : 'text-amber-200',
            )}
            aria-hidden="true"
          />
        ) : null}

        {isLocked ? (
          <div className="flex flex-col items-center gap-0.5">
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span className="font-display text-xs font-bold tabular-nums">{level.levelNumber}</span>
          </div>
        ) : (
          <span
            className={cn(
              'font-display font-bold leading-none tabular-nums',
              isMilestone ? 'text-xl' : 'text-lg sm:text-xl',
            )}
          >
            {level.levelNumber}
          </span>
        )}

        {isCompleted ? (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-amber-400 text-slate-900 shadow-sm"
          >
            <Check className="h-3.5 w-3.5 stroke-[3]" />
          </span>
        ) : null}

        {isInProgress ? (
          <span
            aria-hidden="true"
            className="absolute -right-2 -top-1 rounded-full border border-amber-700 bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-slate-950 shadow-sm tabular-nums"
          >
            {solvedCount}/6
          </span>
        ) : null}

        {level.status === LevelStatus.UNLOCKED && !isCurrent ? (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-sky-400 text-slate-950 shadow-sm"
          >
            <Play className="h-3 w-3 fill-current" />
          </span>
        ) : null}
      </motion.button>
    </div>
  );

  return (
    <div
      className="absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
      style={{ left: `${xPercent}%`, top: `${yPx}px` }}
    >
      {isCurrent ? (
        <motion.div
          animate={!reducedMotion ? { y: [0, -4, 0] } : undefined}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="mb-1.5 inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-amber-600 bg-amber-400 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-950 shadow-md"
        >
          <Flag className="h-3 w-3 fill-current" aria-hidden="true" />
          <span>Current</span>
        </motion.div>
      ) : null}

      {showLockedHints || !isLocked ? (
        <Tooltip content={tooltipText} side="top">
          {nodeButton}
        </Tooltip>
      ) : (
        nodeButton
      )}

      <div className="mt-1.5 flex flex-col items-center gap-1 text-center">
        {isCompleted || (isInProgress && level.stars > 0) ? (
          <div className="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-card)]/95 px-2 py-0.5 shadow-xs">
            <StarRating stars={level.stars} size="sm" />
          </div>
        ) : null}

        <span
          className={cn(
            'max-w-[148px] truncate rounded-[var(--radius-pill)] border px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-xs',
            isLocked
              ? 'border-[var(--border-subtle)] bg-[var(--surface-card)]/80 text-[var(--text-muted)]'
              : 'border-[var(--border-strong)] bg-[var(--surface-card)]/95 text-[var(--text-primary)] shadow-xs',
          )}
        >
          {isMilestone ? `Gate: ${level.title}` : level.title}
        </span>
      </div>
    </div>
  );
}
