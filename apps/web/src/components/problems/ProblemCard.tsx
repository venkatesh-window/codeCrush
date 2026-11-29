import { ExternalLink } from 'lucide-react';
import type { CatalogProblem } from '@codecrush/shared';
import { Badge, cn } from '@codecrush/ui';
import { DifficultyBadge } from './DifficultyBadge';
import { PlatformBadge } from './PlatformBadge';
import { TopicBadge } from './TopicBadge';

interface ProblemCardProps {
  problem: CatalogProblem;
  compact?: boolean;
  actions?: React.ReactNode;
  className?: string;
}

export function ProblemCard({ problem, compact = false, actions, className }: ProblemCardProps) {
  return (
    <article
      className={cn(
        'flex flex-col justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-[var(--shadow-card)]',
        !problem.isActive && 'opacity-70',
        className,
      )}
    >
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <PlatformBadge platform={problem.platform} />
            <span className="font-mono-code text-xs font-bold text-[var(--text-secondary)]">
              {problem.externalProblemKey}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {!problem.isActive ? <Badge variant="destructive">Archived</Badge> : null}
            {problem.platformRating ? (
              <Badge variant="neutral">CF {problem.platformRating}</Badge>
            ) : null}
          </div>
        </div>

        <h3 className="font-display text-base font-bold leading-snug text-[var(--text-primary)]">
          {problem.title}
        </h3>

        <div className="flex flex-wrap items-center gap-1.5">
          <DifficultyBadge difficulty={problem.difficulty} />
          {problem.topics.slice(0, compact ? 2 : 4).map((topic) => (
            <TopicBadge key={topic.id} name={topic.name} />
          ))}
        </div>

        {!compact && problem.description ? (
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {problem.description}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
        <a
          href={problem.problemUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--status-info)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded"
        >
          <span>Open Problem</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </article>
  );
}
