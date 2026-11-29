import * as React from 'react';
import { Check, Search } from 'lucide-react';
import { Difficulty, Platform, type CatalogProblem, type TopicSummary } from '@codecrush/shared';
import {
  Badge,
  Button,
  Dialog,
  Input,
  SegmentedControl,
  SelectMenu,
  Skeleton,
} from '@codecrush/ui';
import { DifficultyBadge } from '@/components/problems/DifficultyBadge';
import { PlatformBadge } from '@/components/problems/PlatformBadge';
import { useAdminProblemsQuery } from '@/features/admin/hooks/useAdminQueries';

interface ProblemSelectorProps {
  open: boolean;
  slotOrder: number | null;
  excludedProblemIds: string[];
  topics: TopicSummary[];
  onOpenChange: (open: boolean) => void;
  onSelectProblem: (problem: CatalogProblem) => void;
}

export function ProblemSelector({
  open,
  slotOrder,
  excludedProblemIds,
  topics,
  onOpenChange,
  onSelectProblem,
}: ProblemSelectorProps) {
  const [search, setSearch] = React.useState('');
  const [platform, setPlatform] = React.useState<Platform | ''>('');
  const [difficulty, setDifficulty] = React.useState<Difficulty | ''>('');
  const [topic, setTopic] = React.useState('');
  const [unassignedOnly, setUnassignedOnly] = React.useState(false);

  const problemsQuery = useAdminProblemsQuery(
    {
      search: search.trim() || undefined,
      platform,
      difficulty,
      topic: topic || undefined,
      isActive: 'true',
      unassignedOnly,
      page: 1,
      pageSize: 30,
    },
    open,
  );

  const excludedSet = React.useMemo(() => new Set(excludedProblemIds), [excludedProblemIds]);
  const topicOptions = React.useMemo(
    () => [
      { value: '', label: 'All Topics' },
      ...topics.map((t) => ({ value: t.slug, label: t.name })),
    ],
    [topics],
  );

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={slotOrder ? `Select Active Problem for Slot ${slotOrder}` : 'Select Active Problem'}
      description="Only active, valid catalog problems can be assigned. Duplicate problems within a level are disabled."
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <Input
              aria-label="Search active problems"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, slug, or CF key..."
              className="pl-9"
            />
          </div>

          <SelectMenu
            ariaLabel="Filter by topic"
            value={topic}
            onChange={setTopic}
            options={topicOptions}
            placeholder="All Topics"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedControl
            ariaLabel="Filter by platform"
            value={platform}
            onChange={(val) => setPlatform(val as Platform | '')}
            options={[
              { value: '', label: 'All' },
              { value: Platform.LEETCODE, label: 'LeetCode' },
              { value: Platform.CODEFORCES, label: 'Codeforces' },
            ]}
          />

          <SegmentedControl
            ariaLabel="Filter by difficulty"
            value={difficulty}
            onChange={(val) => setDifficulty(val as Difficulty | '')}
            options={[
              { value: '', label: 'Any' },
              { value: Difficulty.EASY, label: 'Easy' },
              { value: Difficulty.MEDIUM, label: 'Medium' },
              { value: Difficulty.HARD, label: 'Hard' },
            ]}
          />

          <Button
            type="button"
            size="sm"
            variant={unassignedOnly ? 'primary' : 'outline'}
            onClick={() => setUnassignedOnly((prev) => !prev)}
          >
            Unassigned Only
          </Button>
        </div>

        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {problemsQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full rounded-[var(--radius-md)]" />
              <Skeleton className="h-16 w-full rounded-[var(--radius-md)]" />
            </div>
          ) : (problemsQuery.data?.items.length ?? 0) === 0 ? (
            <p className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 text-center text-sm text-[var(--text-secondary)]">
              No active problems match your search filters.
            </p>
          ) : (
            problemsQuery.data?.items.map((item) => {
              const alreadySelected = excludedSet.has(item.id);
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <PlatformBadge platform={item.platform} />
                      <span className="font-mono-code text-xs font-bold text-[var(--text-secondary)]">
                        {item.externalProblemKey}
                      </span>
                      <DifficultyBadge difficulty={item.difficulty} />
                      {item.assignedLevelNumbers && item.assignedLevelNumbers.length > 0 ? (
                        <Badge variant="neutral">
                          Used in Lv. {item.assignedLevelNumbers.join(', ')}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="truncate font-display text-sm font-bold text-[var(--text-primary)]">
                      {item.title}
                    </div>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant={alreadySelected ? 'ghost' : 'primary'}
                    disabled={alreadySelected}
                    onClick={() => {
                      onSelectProblem(item);
                      onOpenChange(false);
                    }}
                  >
                    {alreadySelected ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Already Selected</span>
                      </>
                    ) : (
                      <span>Select</span>
                    )}
                  </Button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Dialog>
  );
}
