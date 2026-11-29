import { Archive, ArchiveRestore, ExternalLink, Pencil } from 'lucide-react';
import type { CatalogProblem } from '@codecrush/shared';
import { Badge, Button, Card } from '@codecrush/ui';
import { DifficultyBadge } from '@/components/problems/DifficultyBadge';
import { PlatformBadge } from '@/components/problems/PlatformBadge';
import { ProblemCard } from '@/components/problems/ProblemCard';
import { TopicBadge } from '@/components/problems/TopicBadge';

interface ProblemTableProps {
  problems: CatalogProblem[];
  onEdit: (problem: CatalogProblem) => void;
  onToggleArchive: (problem: CatalogProblem) => void;
  isArchivingId?: string | null;
}

export function ProblemTable({
  problems,
  onEdit,
  onToggleArchive,
  isArchivingId,
}: ProblemTableProps) {
  if (problems.length === 0) {
    return (
      <Card className="p-8 text-center">
        <p className="font-display text-base font-bold text-[var(--text-primary)]">
          No catalog problems match your current filters.
        </p>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Adjust filters or create / bulk-import verified LeetCode and Codeforces problems.
        </p>
      </Card>
    );
  }

  return (
    <>
      <div className="hidden overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] lg:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="px-4 py-3">Problem</th>
                <th className="px-4 py-3">Platform & Key</th>
                <th className="px-4 py-3">Difficulty</th>
                <th className="px-4 py-3">Topics</th>
                <th className="px-4 py-3">Levels</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {problems.map((problem) => {
                const isMutating = isArchivingId === problem.id;
                return (
                  <tr
                    key={problem.id}
                    className="transition-colors hover:bg-[var(--surface-elevated)]/60"
                  >
                    <td className="max-w-xs px-4 py-3.5 align-top">
                      <div className="font-display font-bold text-[var(--text-primary)]">
                        {problem.title}
                      </div>
                      <a
                        href={problem.problemUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--status-info)] hover:underline"
                      >
                        <span>Original Link</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="flex flex-col items-start gap-1.5">
                        <PlatformBadge platform={problem.platform} />
                        <span className="font-mono-code text-xs font-bold text-[var(--text-secondary)]">
                          {problem.externalProblemKey}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="flex flex-col items-start gap-1.5">
                        <DifficultyBadge difficulty={problem.difficulty} />
                        {problem.platformRating ? (
                          <span className="font-mono-code text-xs text-[var(--text-muted)]">
                            Rating {problem.platformRating}
                          </span>
                        ) : null}
                      </div>
                    </td>

                    <td className="max-w-xs px-4 py-3.5 align-top">
                      <div className="flex flex-wrap gap-1.5">
                        {problem.topics.length > 0 ? (
                          problem.topics.map((topic) => (
                            <TopicBadge key={topic.id} name={topic.name} />
                          ))
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">Untagged</span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      {problem.assignedLevelNumbers && problem.assignedLevelNumbers.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {problem.assignedLevelNumbers.map((num) => (
                            <Badge key={num} variant="neutral">
                              Lv.{num}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--text-muted)]">Unassigned</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <Badge variant={problem.isActive ? 'success' : 'destructive'}>
                        {problem.isActive ? 'Active' : 'Archived'}
                      </Badge>
                    </td>

                    <td className="px-4 py-3.5 text-right align-top">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onEdit(problem)}
                          aria-label={`Edit ${problem.title}`}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          size="sm"
                          variant={problem.isActive ? 'secondary' : 'primary'}
                          isLoading={isMutating}
                          onClick={() => onToggleArchive(problem)}
                          aria-label={`${problem.isActive ? 'Archive' : 'Restore'} ${problem.title}`}
                        >
                          {problem.isActive ? (
                            <>
                              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Archive</span>
                            </>
                          ) : (
                            <>
                              <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Restore</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
        {problems.map((problem) => (
          <ProblemCard
            key={problem.id}
            problem={problem}
            actions={
              <>
                <Button size="sm" variant="outline" onClick={() => onEdit(problem)}>
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </Button>
                <Button
                  size="sm"
                  variant={problem.isActive ? 'secondary' : 'primary'}
                  isLoading={isArchivingId === problem.id}
                  onClick={() => onToggleArchive(problem)}
                >
                  {problem.isActive ? 'Archive' : 'Restore'}
                </Button>
              </>
            }
          />
        ))}
      </div>
    </>
  );
}
