import { Tag } from 'lucide-react';
import { Badge } from '@codecrush/ui';

export function TopicBadge({ name }: { name: string }) {
  return (
    <Badge variant="neutral">
      <Tag className="h-3 w-3" aria-hidden="true" />
      <span>{name}</span>
    </Badge>
  );
}
