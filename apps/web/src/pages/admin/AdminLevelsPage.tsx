import * as React from 'react';
import { Link } from 'react-router';
import { CheckCircle2, Layers, Pencil, Search } from 'lucide-react';
import { CANONICAL_WORLDS } from '@codecrush/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  SegmentedControl,
  SelectMenu,
  Skeleton,
} from '@codecrush/ui';
import { DifficultyBadge } from '@/components/problems/DifficultyBadge';
import { AdminLayout } from '@/features/admin/components/AdminLayout';
import { useAdminLevelsQuery } from '@/features/admin/hooks/useAdminQueries';

export function AdminLevelsPage() {
  const [worldId, setWorldId] = React.useState('');
  const [publishedState, setPublishedState] = React.useState<
    'all' | 'published' | 'unpublished' | 'has_draft'
  >('all');
  const [search, setSearch] = React.useState('');

  const levelsQuery = useAdminLevelsQuery({
    worldId: worldId || undefined,
    publishedState,
    search: search.trim() || undefined,
  });

  const worldOptions = React.useMemo(
    () => [
      { value: '', label: 'All 5 Worlds (Levels 1-100)' },
      ...CANONICAL_WORLDS.map((w) => ({
        value: w.id,
        label: `${w.name} (${w.startLevel}-${w.endLevel})`,
      })),
    ],
    [],
  );

  return (
    <AdminLayout
      title="100-Level Content Builder"
      description="Assign exactly 6 verified active problems to each level and publish versioned revisions without affecting player history."
    >
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="relative md:col-span-2">
              <Search
                className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <Input
                aria-label="Filter levels"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by level number (e.g. 12), title, or topic..."
                className="pl-9"
              />
            </div>

            <SelectMenu
              ariaLabel="Filter by world"
              value={worldId}
              onChange={setWorldId}
              options={worldOptions}
            />
          </div>

          <SegmentedControl
            ariaLabel="Filter by publish status"
            value={publishedState}
            onChange={(val) => setPublishedState(val as typeof publishedState)}
            options={[
              { value: 'all', label: 'All Levels' },
              { value: 'published', label: 'Published (6/6)' },
              { value: 'unpublished', label: 'Unpublished' },
              { value: 'has_draft', label: 'Has Draft Changes' },
            ]}
          />
        </CardContent>
      </Card>

      {levelsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Skeleton className="h-28 w-full rounded-[var(--radius-xl)]" />
          <Skeleton className="h-28 w-full rounded-[var(--radius-xl)]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {(levelsQuery.data ?? []).map((level) => (
            <Card key={level.id}>
              <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--action-primary-tint)] font-display text-xs font-extrabold text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]">
                      {level.levelNumber}
                    </span>
                    <span className="truncate font-display text-base font-bold text-[var(--text-primary)]">
                      {level.title}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="neutral">{level.worldName}</Badge>
                    <DifficultyBadge difficulty={level.difficulty} />
                    {level.isPublished ? (
                      <Badge variant="success">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>Published v{level.publishedRevisionNumber ?? 1}</span>
                      </Badge>
                    ) : (
                      <Badge variant="warning">Draft Only ({level.draftSlotCount}/6)</Badge>
                    )}
                    {level.hasUnpublishedChanges && level.isPublished ? (
                      <Badge variant="info">
                        <Layers className="h-3 w-3" aria-hidden="true" />
                        <span>Unpublished Draft</span>
                      </Badge>
                    ) : null}
                  </div>
                </div>

                <Link to={`/admin/levels/${level.id}`} className="shrink-0">
                  <Button size="sm" variant="primary">
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit Slots</span>
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AdminLayout>
  );
}
