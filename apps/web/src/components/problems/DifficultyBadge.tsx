import { Difficulty } from '@codecrush/shared';
import { Badge } from '@codecrush/ui';

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  const variant =
    difficulty === Difficulty.EASY
      ? 'success'
      : difficulty === Difficulty.MEDIUM
        ? 'warning'
        : 'destructive';

  return <Badge variant={variant}>{difficulty}</Badge>;
}
