import * as React from 'react';
import { Pencil, Plus, Tag } from 'lucide-react';
import type { TopicSummary } from '@codecrush/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  Input,
  Label,
  Skeleton,
  Textarea,
} from '@codecrush/ui';
import { ApiError } from '@/lib/apiClient';
import { AdminLayout } from '@/features/admin/components/AdminLayout';
import {
  useAdminTopicsQuery,
  useCreateTopicMutation,
  useUpdateTopicMutation,
} from '@/features/admin/hooks/useAdminQueries';

export function AdminTopicsPage() {
  const topicsQuery = useAdminTopicsQuery();
  const createMutation = useCreateTopicMutation();
  const updateMutation = useUpdateTopicMutation();

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingTopic, setEditingTopic] = React.useState<TopicSummary | null>(null);
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const openCreate = () => {
    setEditingTopic(null);
    setName('');
    setDescription('');
    setErrorMessage(null);
    setDialogOpen(true);
  };

  const openEdit = (topic: TopicSummary) => {
    setEditingTopic(topic);
    setName(topic.name);
    setDescription(topic.description ?? '');
    setErrorMessage(null);
    setDialogOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    try {
      if (editingTopic) {
        await updateMutation.mutateAsync({
          id: editingTopic.id,
          input: { name, description: description.trim() || null },
        });
      } else {
        await createMutation.mutateAsync({
          name,
          description: description.trim() || null,
        });
      }
      setDialogOpen(false);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Unable to save topic.');
    }
  };

  return (
    <AdminLayout
      title="Normalized Topic Taxonomy"
      description="Manage reusable algorithm and data-structure tags shared cleanly across LeetCode and Codeforces problems."
      actions={
        <Button type="button" size="sm" variant="primary" onClick={openCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New Topic</span>
        </Button>
      }
    >
      {topicsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-28 w-full rounded-[var(--radius-xl)]" />
          <Skeleton className="h-28 w-full rounded-[var(--radius-xl)]" />
          <Skeleton className="h-28 w-full rounded-[var(--radius-xl)]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(topicsQuery.data ?? []).map((topic) => (
            <Card key={topic.id}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Tag className="h-4 w-4 text-[var(--action-primary)]" aria-hidden="true" />
                      <CardTitle className="text-base">{topic.name}</CardTitle>
                    </div>
                    <CardDescription className="font-mono-code text-xs">
                      slug: {topic.slug}
                    </CardDescription>
                  </div>
                  <Badge variant="neutral">{topic.problemCount ?? 0} problems</Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col justify-between gap-3 pt-1">
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {topic.description || 'No description added yet.'}
                </p>
                <div className="flex justify-end">
                  <Button size="sm" variant="outline" onClick={() => openEdit(topic)}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={editingTopic ? 'Edit Normalized Topic' : 'Create Normalized Topic'}
        description="Slugs are normalized automatically to prevent inconsistent capitalization or spacing duplicates."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[var(--radius-md)] border border-red-500/40 bg-[var(--action-destructive-tint)] px-3.5 py-2.5 text-xs font-semibold text-[var(--action-destructive)]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="topic-name">Topic Name</Label>
            <Input
              id="topic-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Monotonic Stack"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="topic-desc">Description (Optional)</Label>
            <Textarea
              id="topic-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short scope summary for content curators"
            />
          </div>

          <div className="flex justify-end gap-2.5 border-t border-[var(--border-subtle)] pt-4">
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              isLoading={createMutation.isPending || updateMutation.isPending}
            >
              {editingTopic ? 'Save Topic' : 'Create Topic'}
            </Button>
          </div>
        </form>
      </Dialog>
    </AdminLayout>
  );
}
