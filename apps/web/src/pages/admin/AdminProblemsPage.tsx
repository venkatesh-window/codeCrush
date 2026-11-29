import * as React from 'react';
import { Link } from 'react-router';
import { Download, FileUp, Plus, Search } from 'lucide-react';
import {
  Difficulty,
  Platform,
  type CatalogProblem,
  type CreateProblemInput,
  type UpdateProblemInput,
} from '@codecrush/shared';
import {
  Button,
  Card,
  CardContent,
  Input,
  SegmentedControl,
  SelectMenu,
  Skeleton,
} from '@codecrush/ui';
import { exportAdminProblemsCsv } from '@/lib/api';
import { AdminLayout } from '@/features/admin/components/AdminLayout';
import { ProblemFormDialog } from '@/features/admin/components/ProblemFormDialog';
import { ProblemTable } from '@/features/admin/components/ProblemTable';
import {
  useAdminProblemsQuery,
  useAdminTopicsQuery,
  useArchiveProblemMutation,
  useCreateProblemMutation,
  useUpdateProblemMutation,
} from '@/features/admin/hooks/useAdminQueries';

export function AdminProblemsPage() {
  const [search, setSearch] = React.useState('');
  const [platform, setPlatform] = React.useState<Platform | ''>('');
  const [difficulty, setDifficulty] = React.useState<Difficulty | ''>('');
  const [topic, setTopic] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'true' | 'false'>('true');
  const [sortBy, setSortBy] = React.useState<
    'createdAt' | 'title' | 'difficulty' | 'platformRating'
  >('createdAt');
  const [page, setPage] = React.useState(1);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingProblem, setEditingProblem] = React.useState<CatalogProblem | null>(null);
  const [archivingId, setArchivingId] = React.useState<string | null>(null);
  const [isExporting, setIsExporting] = React.useState(false);

  const query = React.useMemo(
    () => ({
      search: search.trim() || undefined,
      platform,
      difficulty,
      topic: topic || undefined,
      isActive: statusFilter,
      sortBy,
      sortOrder: sortBy === 'title' ? ('asc' as const) : ('desc' as const),
      page,
      pageSize: 15,
    }),
    [search, platform, difficulty, topic, statusFilter, sortBy, page],
  );

  const problemsQuery = useAdminProblemsQuery(query);
  const topicsQuery = useAdminTopicsQuery();
  const createMutation = useCreateProblemMutation();
  const updateMutation = useUpdateProblemMutation();
  const archiveMutation = useArchiveProblemMutation();

  const topics = React.useMemo(() => topicsQuery.data ?? [], [topicsQuery.data]);
  const topicOptions = React.useMemo(
    () => [
      { value: '', label: 'All Topics' },
      ...topics.map((t) => ({ value: t.slug, label: `${t.name} (${t.problemCount ?? 0})` })),
    ],
    [topics],
  );

  const handleOpenCreate = () => {
    setEditingProblem(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (problem: CatalogProblem) => {
    setEditingProblem(problem);
    setFormOpen(true);
  };

  const handleSubmitForm = async (payload: CreateProblemInput | UpdateProblemInput) => {
    if (editingProblem) {
      await updateMutation.mutateAsync({
        id: editingProblem.id,
        input: payload as UpdateProblemInput,
      });
    } else {
      await createMutation.mutateAsync(payload as CreateProblemInput);
    }
  };

  const handleToggleArchive = async (problem: CatalogProblem) => {
    setArchivingId(problem.id);
    try {
      await archiveMutation.mutateAsync({ id: problem.id, isActive: !problem.isActive });
    } finally {
      setArchivingId(null);
    }
  };

  const handleExportCsv = async () => {
    setIsExporting(true);
    try {
      const csv = await exportAdminProblemsCsv(query);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'codecrush-problems-catalog.csv';
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <AdminLayout
      title="Centralized Problem Catalog"
      description="Curate verified LeetCode and Codeforces metadata, normalized topics, internal notes, and archive state without deleting player history."
      actions={
        <>
          <Button
            type="button"
            size="sm"
            variant="outline"
            isLoading={isExporting}
            onClick={() => void handleExportCsv()}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </Button>
          <Link to="/admin/problems/import">
            <Button size="sm" variant="secondary">
              <FileUp className="h-4 w-4" aria-hidden="true" />
              <span>Bulk Import</span>
            </Button>
          </Link>
          <Button type="button" size="sm" variant="primary" onClick={handleOpenCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Problem</span>
          </Button>
        </>
      }
    >
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search
                className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <Input
                aria-label="Search problem catalog"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search title, LeetCode slug, or Codeforces key (e.g. 4:A)..."
                className="pl-9"
              />
            </div>

            <SelectMenu
              ariaLabel="Filter by topic"
              value={topic}
              onChange={(val) => {
                setTopic(val);
                setPage(1);
              }}
              options={topicOptions}
            />

            <SelectMenu
              ariaLabel="Sort catalog"
              value={sortBy}
              onChange={(val) => setSortBy(val as typeof sortBy)}
              options={[
                { value: 'createdAt', label: 'Sort: Newest First' },
                { value: 'title', label: 'Sort: Title (A-Z)' },
                { value: 'difficulty', label: 'Sort: Difficulty' },
                { value: 'platformRating', label: 'Sort: CF Rating' },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedControl
              ariaLabel="Filter by platform"
              value={platform}
              onChange={(val) => {
                setPlatform(val as Platform | '');
                setPage(1);
              }}
              options={[
                { value: '', label: 'All Platforms' },
                { value: Platform.LEETCODE, label: 'LeetCode' },
                { value: Platform.CODEFORCES, label: 'Codeforces' },
              ]}
            />

            <SegmentedControl
              ariaLabel="Filter by difficulty"
              value={difficulty}
              onChange={(val) => {
                setDifficulty(val as Difficulty | '');
                setPage(1);
              }}
              options={[
                { value: '', label: 'All Levels' },
                { value: Difficulty.EASY, label: 'Easy' },
                { value: Difficulty.MEDIUM, label: 'Medium' },
                { value: Difficulty.HARD, label: 'Hard' },
              ]}
            />

            <SegmentedControl
              ariaLabel="Filter by archive status"
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val as typeof statusFilter);
                setPage(1);
              }}
              options={[
                { value: 'true', label: 'Active' },
                { value: 'false', label: 'Archived' },
                { value: 'all', label: 'All' },
              ]}
            />
          </div>
        </CardContent>
      </Card>

      {problemsQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full rounded-[var(--radius-xl)]" />
          <Skeleton className="h-20 w-full rounded-[var(--radius-xl)]" />
        </div>
      ) : (
        <>
          <ProblemTable
            problems={problemsQuery.data?.items ?? []}
            onEdit={handleOpenEdit}
            onToggleArchive={(problem) => void handleToggleArchive(problem)}
            isArchivingId={archivingId}
          />

          {problemsQuery.data && problemsQuery.data.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-3 text-sm">
              <span className="text-[var(--text-secondary)]">
                Page {problemsQuery.data.page} of {problemsQuery.data.totalPages} (
                {problemsQuery.data.total} problems)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= problemsQuery.data.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <ProblemFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        problem={editingProblem}
        availableTopics={topics}
        isSubmitting={createMutation.isPending || updateMutation.isPending}
        onSubmit={handleSubmitForm}
      />
    </AdminLayout>
  );
}
