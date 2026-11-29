import * as React from 'react';
import { Plus, X } from 'lucide-react';
import {
  CreateProblemSchema,
  Difficulty,
  Platform,
  type CatalogProblem,
  type CreateProblemInput,
  type TopicSummary,
  type UpdateProblemInput,
} from '@codecrush/shared';
import { Badge, Button, Dialog, Input, Label, SegmentedControl, Textarea } from '@codecrush/ui';
import { ApiError } from '@/lib/apiClient';

interface ProblemFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  problem: CatalogProblem | null;
  availableTopics: TopicSummary[];
  isSubmitting: boolean;
  onSubmit: (payload: CreateProblemInput | UpdateProblemInput) => Promise<void>;
}

export function ProblemFormDialog({
  open,
  onOpenChange,
  problem,
  availableTopics,
  isSubmitting,
  onSubmit,
}: ProblemFormDialogProps) {
  const isEditing = Boolean(problem);

  const [platform, setPlatform] = React.useState<Platform>(Platform.LEETCODE);
  const [title, setTitle] = React.useState('');
  const [externalProblemKey, setExternalProblemKey] = React.useState('');
  const [problemUrl, setProblemUrl] = React.useState('');
  const [difficulty, setDifficulty] = React.useState<Difficulty>(Difficulty.EASY);
  const [platformRating, setPlatformRating] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [selectedTopics, setSelectedTopics] = React.useState<string[]>([]);
  const [newTopicInput, setNewTopicInput] = React.useState('');
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    if (problem) {
      setPlatform(problem.platform);
      setTitle(problem.title);
      setExternalProblemKey(problem.externalProblemKey);
      setProblemUrl(problem.problemUrl);
      setDifficulty(problem.difficulty);
      setPlatformRating(problem.platformRating ? String(problem.platformRating) : '');
      setDescription(problem.description ?? '');
      setSelectedTopics(problem.topics.map((t) => t.name));
    } else {
      setPlatform(Platform.LEETCODE);
      setTitle('');
      setExternalProblemKey('');
      setProblemUrl('');
      setDifficulty(Difficulty.EASY);
      setPlatformRating('');
      setDescription('');
      setSelectedTopics([]);
    }
    setNewTopicInput('');
    setErrorMessage(null);
  }, [open, problem]);

  const toggleTopic = (name: string) => {
    setSelectedTopics((prev) =>
      prev.some((t) => t.toLowerCase() === name.toLowerCase())
        ? prev.filter((t) => t.toLowerCase() !== name.toLowerCase())
        : [...prev, name],
    );
  };

  const handleAddCustomTopic = () => {
    const trimmed = newTopicInput.trim().replace(/\s+/g, ' ');
    if (!trimmed) return;
    if (!selectedTopics.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      setSelectedTopics((prev) => [...prev, trimmed]);
    }
    setNewTopicInput('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    let ratingNumber: number | null = null;
    if (platformRating.trim()) {
      const parsedRating = Number(platformRating.trim());
      if (!Number.isInteger(parsedRating)) {
        setErrorMessage('Platform rating must be a whole integer.');
        return;
      }
      ratingNumber = parsedRating;
    }

    const candidate = {
      platform,
      title,
      externalProblemKey,
      problemUrl,
      difficulty,
      platformRating: ratingNumber,
      description: description.trim() || null,
      topics: selectedTopics,
    };

    const validated = CreateProblemSchema.safeParse(candidate);
    if (!validated.success) {
      setErrorMessage(validated.error.issues[0]?.message ?? 'Please check the problem fields.');
      return;
    }

    try {
      await onSubmit(validated.data);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Unable to save problem right now.');
      }
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'Edit Catalog Problem' : 'Add Catalog Problem'}
      description="Store verified platform identifiers, difficulty, normalized topics, and original external links. Do not paste full problem statements."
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Platform</Label>
            <SegmentedControl
              ariaLabel="Problem platform"
              value={platform}
              onChange={(val) => setPlatform(val as Platform)}
              options={[
                { value: Platform.LEETCODE, label: 'LeetCode' },
                { value: Platform.CODEFORCES, label: 'Codeforces' },
              ]}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Internal Difficulty</Label>
            <SegmentedControl
              ariaLabel="Problem difficulty"
              value={difficulty}
              onChange={(val) => setDifficulty(val as Difficulty)}
              options={[
                { value: Difficulty.EASY, label: 'Easy' },
                { value: Difficulty.MEDIUM, label: 'Medium' },
                { value: Difficulty.HARD, label: 'Hard' },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="prob-title">Problem Title</Label>
            <Input
              id="prob-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={platform === Platform.LEETCODE ? 'Two Sum' : 'Watermelon'}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prob-key">
              {platform === Platform.LEETCODE
                ? 'External Slug (e.g. two-sum)'
                : 'External Key (e.g. 4:A)'}
            </Label>
            <Input
              id="prob-key"
              value={externalProblemKey}
              onChange={(e) => setExternalProblemKey(e.target.value)}
              placeholder={platform === Platform.LEETCODE ? 'two-sum' : '4:A'}
              className="font-mono-code"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="prob-url">Original Platform URL (https://)</Label>
            <Input
              id="prob-url"
              type="url"
              value={problemUrl}
              onChange={(e) => setProblemUrl(e.target.value)}
              placeholder={
                platform === Platform.LEETCODE
                  ? 'https://leetcode.com/problems/two-sum/'
                  : 'https://codeforces.com/problemset/problem/4/A'
              }
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prob-rating">Platform Rating (Optional)</Label>
            <Input
              id="prob-rating"
              type="number"
              min={100}
              max={5000}
              value={platformRating}
              onChange={(e) => setPlatformRating(e.target.value)}
              placeholder={platform === Platform.CODEFORCES ? '800' : 'Optional'}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Normalized Topics</Label>
          <div className="flex flex-wrap gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3">
            {availableTopics.map((topic) => {
              const selected = selectedTopics.some(
                (t) => t.toLowerCase() === topic.name.toLowerCase(),
              );
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => toggleTopic(topic.name)}
                  className="rounded-[var(--radius-pill)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <Badge variant={selected ? 'success' : 'neutral'}>{topic.name}</Badge>
                </button>
              );
            })}
            {selectedTopics
              .filter(
                (name) =>
                  !availableTopics.some(
                    (existing) => existing.name.toLowerCase() === name.toLowerCase(),
                  ),
              )
              .map((custom) => (
                <button
                  key={custom}
                  type="button"
                  onClick={() => toggleTopic(custom)}
                  className="inline-flex items-center gap-1 rounded-[var(--radius-pill)]"
                >
                  <Badge variant="accent">
                    <span>{custom}</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </Badge>
                </button>
              ))}
          </div>

          <div className="flex gap-2">
            <Input
              aria-label="New topic name"
              value={newTopicInput}
              onChange={(e) => setNewTopicInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomTopic();
                }
              }}
              placeholder="Add or create topic name (e.g. Prefix Sums)"
            />
            <Button type="button" variant="secondary" onClick={handleAddCustomTopic}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Topic</span>
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prob-note">Internal Admin Note (Optional)</Label>
          <Textarea
            id="prob-note"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Internal curation hint (never store copied problem statements or solutions)"
          />
        </div>

        <div className="flex justify-end gap-2.5 border-t border-[var(--border-subtle)] pt-4">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" isLoading={isSubmitting}>
            {isEditing ? 'Save Changes' : 'Create Problem'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
