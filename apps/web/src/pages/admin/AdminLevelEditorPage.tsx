import * as React from 'react';
import { Link, useParams } from 'react-router';
import { AlertTriangle, ArrowLeft, CheckCircle2, Rocket, Save, ShieldAlert } from 'lucide-react';
import {
  Difficulty,
  analyzeLevelSlotWarnings,
  type CatalogProblem,
  type LevelRevisionSummary,
} from '@codecrush/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  SegmentedControl,
  Skeleton,
  Switch,
  Textarea,
} from '@codecrush/ui';
import { ApiError } from '@/lib/apiClient';
import { AdminLayout } from '@/features/admin/components/AdminLayout';
import { LevelProblemSlot } from '@/features/admin/components/LevelProblemSlot';
import { LevelRevisionHistory } from '@/features/admin/components/LevelRevisionHistory';
import { ProblemSelector } from '@/features/admin/components/ProblemSelector';
import { PublishConfirmationDialog } from '@/features/admin/components/PublishConfirmationDialog';
import {
  useAdminLevelDetailQuery,
  useAdminTopicsQuery,
  usePublishLevelMutation,
  useSaveLevelDraftMutation,
} from '@/features/admin/hooks/useAdminQueries';

function toSixSlots(problems: CatalogProblem[]): Array<CatalogProblem | null> {
  const next: Array<CatalogProblem | null> = [null, null, null, null, null, null];
  for (let i = 0; i < Math.min(6, problems.length); i += 1) {
    next[i] = problems[i] ?? null;
  }
  return next;
}

export function AdminLevelEditorPage() {
  const { levelId = '' } = useParams<{ levelId: string }>();
  const detailQuery = useAdminLevelDetailQuery(levelId);
  const topicsQuery = useAdminTopicsQuery();
  const saveDraftMutation = useSaveLevelDraftMutation(levelId);
  const publishMutation = usePublishLevelMutation(levelId);

  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [difficulty, setDifficulty] = React.useState<Difficulty>(Difficulty.EASY);
  const [focusTopic, setFocusTopic] = React.useState('');
  const [xpReward, setXpReward] = React.useState(200);
  const [isMilestone, setIsMilestone] = React.useState(false);
  const [changeNote, setChangeNote] = React.useState('');
  const [slots, setSlots] = React.useState<Array<CatalogProblem | null>>([
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  const [isDirty, setIsDirty] = React.useState(false);

  const [selectorSlot, setSelectorSlot] = React.useState<number | null>(null);
  const [dragSourceSlot, setDragSourceSlot] = React.useState<number | null>(null);
  const [publishDialogOpen, setPublishDialogOpen] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    const data = detailQuery.data;
    if (!data) return;

    const baseline = data.draftRevision ?? data.publishedRevision;
    setTitle(baseline?.title ?? data.level.title);
    setDescription(baseline?.description ?? data.level.description ?? '');
    setDifficulty(baseline?.difficulty ?? data.level.difficulty);
    setFocusTopic(baseline?.focusTopic ?? data.level.focusTopic ?? '');
    setXpReward(baseline?.xpReward ?? data.level.xpReward);
    setIsMilestone(baseline?.isMilestone ?? data.level.isMilestone);
    setChangeNote(baseline?.changeNote ?? '');

    const orderedProblems = (baseline?.slots ?? [])
      .slice()
      .sort((a, b) => a.slotOrder - b.slotOrder)
      .map((s) => s.problem);
    setSlots(toSixSlots(orderedProblems));
    setIsDirty(false);
  }, [detailQuery.data]);

  const packedProblems = React.useMemo(
    () => slots.filter((p): p is CatalogProblem => p !== null),
    [slots],
  );

  const liveWarnings = React.useMemo(() => {
    const serverReuseMap = new Map<string, number[]>();
    for (const w of detailQuery.data?.warnings ?? []) {
      if (w.code === 'CROSS_LEVEL_REUSE' && w.problemId && w.relatedLevelNumbers) {
        serverReuseMap.set(w.problemId, w.relatedLevelNumbers);
      }
    }

    return analyzeLevelSlotWarnings(
      packedProblems.map((problem, idx) => ({
        slotOrder: idx + 1,
        problem: {
          id: problem.id,
          title: problem.title,
          difficulty: problem.difficulty,
          isActive: problem.isActive,
          topics: problem.topics.map((t) => ({ name: t.name, slug: t.slug })),
        },
      })),
      serverReuseMap,
    );
  }, [packedProblems, detailQuery.data?.warnings]);

  const canPublish =
    packedProblems.length === 6 &&
    new Set(packedProblems.map((p) => p.id)).size === 6 &&
    packedProblems.every((p) => p.isActive);

  const handleAssignProblem = (problem: CatalogProblem) => {
    if (!selectorSlot) return;
    setSlots((prev) => {
      const next = [...prev];
      next[selectorSlot - 1] = problem;
      // Pack non-null entries cleanly if earlier slots were empty? Keep exact target or pack cleanly:
      const compacted = next.filter((p): p is CatalogProblem => p !== null);
      return toSixSlots(compacted);
    });
    setIsDirty(true);
    setStatusMessage(null);
    setErrorMessage(null);
  };

  const handleRemoveSlot = (slotOrder: number) => {
    setSlots((prev) => {
      const filtered = prev.filter((_, idx) => idx !== slotOrder - 1);
      const compacted = filtered.filter((p): p is CatalogProblem => p !== null);
      return toSixSlots(compacted);
    });
    setIsDirty(true);
    setStatusMessage(null);
  };

  const handleSwapSlots = (fromOrder: number, toOrder: number) => {
    setSlots((prev) => {
      const next = [...prev];
      const fromIdx = fromOrder - 1;
      const toIdx = toOrder - 1;
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= 6 || toIdx >= 6) return prev;
      if (!next[fromIdx] || !next[toIdx]) return prev;
      const temp = next[fromIdx]!;
      next[fromIdx] = next[toIdx]!;
      next[toIdx] = temp;
      return next;
    });
    setIsDirty(true);
    setStatusMessage(null);
  };

  const handleSaveDraft = async (): Promise<boolean> => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await saveDraftMutation.mutateAsync({
        title: title.trim(),
        description: description.trim() || null,
        difficulty,
        focusTopic: focusTopic.trim() || null,
        xpReward,
        isMilestone,
        changeNote: changeNote.trim() || null,
        problemIds: packedProblems.map((p) => p.id),
      });
      setIsDirty(false);
      setStatusMessage(
        `Draft saved (${packedProblems.length}/6 slots). Published level was not modified.`,
      );
      return true;
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Unable to save draft revision.');
      return false;
    }
  };

  const handleOpenPublishDialog = async () => {
    setErrorMessage(null);
    if (!canPublish) {
      setErrorMessage('Assign 6 distinct active problems before publishing.');
      return;
    }
    if (isDirty || !detailQuery.data?.draftRevision) {
      const saved = await handleSaveDraft();
      if (!saved) return;
    }
    setPublishDialogOpen(true);
  };

  const handleConfirmPublish = async (publishNote: string | null) => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await publishMutation.mutateAsync({
        revisionId: detailQuery.data?.draftRevision?.id,
        changeNote: publishNote,
        confirmWarnings: true,
      });
      setPublishDialogOpen(false);
      setIsDirty(false);
      setStatusMessage('Level revision published cleanly. Historical player progress is intact.');
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to publish level.');
    }
  };

  const handleLoadHistoricalRevision = (revision: LevelRevisionSummary) => {
    setTitle(revision.title);
    setDescription(revision.description ?? '');
    setDifficulty(revision.difficulty);
    setFocusTopic(revision.focusTopic ?? '');
    setXpReward(revision.xpReward);
    setIsMilestone(revision.isMilestone);
    setChangeNote(`Restored from v${revision.revisionNumber}`);
    setSlots(
      toSixSlots(
        revision.slots
          .slice()
          .sort((a, b) => a.slotOrder - b.slotOrder)
          .map((s) => s.problem),
      ),
    );
    setIsDirty(true);
    setStatusMessage(
      `Loaded Revision v${revision.revisionNumber} into draft editor. Save Draft to persist.`,
    );
  };

  const detail = detailQuery.data;

  return (
    <AdminLayout
      title={
        detail
          ? `Level ${detail.level.levelNumber}: ${detail.level.title}`
          : 'Level Slot & Revision Editor'
      }
      description="Configure level metadata, arrange the 6 coding problem slots in progression order, review warnings, and publish safely."
      actions={
        <Link to="/admin/levels">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>All 100 Levels</span>
          </Button>
        </Link>
      }
    >
      {detailQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-40 w-full rounded-[var(--radius-xl)]" />
          <Skeleton className="h-72 w-full rounded-[var(--radius-xl)]" />
        </div>
      ) : detailQuery.isError || !detail ? (
        <Card className="p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--action-destructive)]">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            <span>Unable to load level details.</span>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[var(--radius-lg)] border border-red-500/40 bg-[var(--action-destructive-tint)] px-4 py-3 text-sm font-semibold text-[var(--action-destructive)]"
            >
              {errorMessage}
            </div>
          ) : null}

          {statusMessage ? (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-[var(--radius-lg)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-3 text-sm font-semibold text-[var(--text-primary)]"
            >
              <CheckCircle2 className="h-4 w-4 text-[var(--status-success)]" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>Level Metadata & Publishing Status</CardTitle>
                  <CardDescription>
                    World: {detail.level.worldName} | Filled Slots: {packedProblems.length} / 6
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={detail.level.isPublished ? 'success' : 'warning'}>
                    {detail.level.isPublished
                      ? `Published v${detail.level.publishedRevisionNumber ?? 1}`
                      : 'Unpublished Draft'}
                  </Badge>
                  {isDirty || detail.draftRevision ? (
                    <Badge variant="info">Draft Changes Active</Badge>
                  ) : null}
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="lv-title">Level Title</Label>
                  <Input
                    id="lv-title"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setIsDirty(true);
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="lv-topic">Focus Topic</Label>
                  <Input
                    id="lv-topic"
                    value={focusTopic}
                    onChange={(e) => {
                      setFocusTopic(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="e.g. Arrays & Hashing"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="lv-xp">XP Reward</Label>
                  <Input
                    id="lv-xp"
                    type="number"
                    min={50}
                    max={5000}
                    value={xpReward}
                    onChange={(e) => {
                      setXpReward(Number(e.target.value) || 200);
                      setIsDirty(true);
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Level Difficulty Tier</Label>
                  <SegmentedControl
                    ariaLabel="Level difficulty tier"
                    value={difficulty}
                    onChange={(val) => {
                      setDifficulty(val as Difficulty);
                      setIsDirty(true);
                    }}
                    options={[
                      { value: Difficulty.EASY, label: 'Easy' },
                      { value: Difficulty.MEDIUM, label: 'Medium' },
                      { value: Difficulty.HARD, label: 'Hard' },
                    ]}
                  />
                </div>

                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-4 py-2">
                  <Switch
                    checked={isMilestone}
                    onCheckedChange={(checked) => {
                      setIsMilestone(checked);
                      setIsDirty(true);
                    }}
                    label="World Milestone Gate"
                    description="Marks major boss or checkpoint nodes on the adventure map."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="lv-desc">Level Description (Optional)</Label>
                  <Textarea
                    id="lv-desc"
                    rows={2}
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="Short player-facing summary of concepts practiced in this stage"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="lv-note">Draft Revision Note (Optional)</Label>
                  <Textarea
                    id="lv-note"
                    rows={2}
                    value={changeNote}
                    onChange={(e) => {
                      setChangeNote(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="Internal summary of updates in this revision"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {liveWarnings.length > 0 ? (
            <div className="space-y-2 rounded-[var(--radius-xl)] border border-amber-500/40 bg-[var(--status-warning-bg)] p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--status-warning)]">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <span>Curation Warnings ({liveWarnings.length})</span>
              </div>
              <ul className="space-y-1 text-sm text-[var(--text-primary)]">
                {liveWarnings.map((warning, idx) => (
                  <li key={`${warning.code}-${idx}`}>{warning.message}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Six Coding Problem Slots ({packedProblems.length}/6)</CardTitle>
                  <CardDescription>
                    Drag slots or use the arrow buttons to arrange progression from Slot 1 to Slot
                    6.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    type="button"
                    variant="secondary"
                    isLoading={saveDraftMutation.isPending}
                    onClick={() => void handleSaveDraft()}
                  >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    <span>Save Draft</span>
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!canPublish}
                    isLoading={publishMutation.isPending}
                    onClick={() => void handleOpenPublishDialog()}
                  >
                    <Rocket className="h-4 w-4" aria-hidden="true" />
                    <span>Publish Revision</span>
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {[1, 2, 3, 4, 5, 6].map((slotOrder) => {
                const problem = slots[slotOrder - 1] ?? null;
                return (
                  <LevelProblemSlot
                    key={slotOrder}
                    slotOrder={slotOrder}
                    problem={problem}
                    totalSlotsFilled={packedProblems.length}
                    onAssign={(order) => setSelectorSlot(order)}
                    onRemove={handleRemoveSlot}
                    onMoveUp={(order) => handleSwapSlots(order, order - 1)}
                    onMoveDown={(order) => handleSwapSlots(order, order + 1)}
                    onDragStartSlot={(order) => setDragSourceSlot(order)}
                    onDropOnSlot={(targetOrder) => {
                      if (dragSourceSlot && dragSourceSlot !== targetOrder) {
                        handleSwapSlots(dragSourceSlot, targetOrder);
                      }
                      setDragSourceSlot(null);
                    }}
                    isDragTarget={Boolean(
                      dragSourceSlot && dragSourceSlot !== slotOrder && problem,
                    )}
                  />
                );
              })}
            </CardContent>
          </Card>

          <LevelRevisionHistory
            revisions={detail.revisions}
            onLoadIntoDraft={handleLoadHistoricalRevision}
          />
        </div>
      )}

      <ProblemSelector
        open={selectorSlot !== null}
        slotOrder={selectorSlot}
        excludedProblemIds={packedProblems
          .filter((_, idx) => idx !== (selectorSlot ?? 1) - 1)
          .map((p) => p.id)}
        topics={topicsQuery.data ?? []}
        onOpenChange={(open) => {
          if (!open) setSelectorSlot(null);
        }}
        onSelectProblem={handleAssignProblem}
      />

      {detail ? (
        <PublishConfirmationDialog
          open={publishDialogOpen}
          onOpenChange={setPublishDialogOpen}
          levelNumber={detail.level.levelNumber}
          levelTitle={title}
          slotCount={packedProblems.length}
          warnings={liveWarnings}
          isPublishing={publishMutation.isPending}
          onConfirmPublish={handleConfirmPublish}
        />
      ) : null}
    </AdminLayout>
  );
}
