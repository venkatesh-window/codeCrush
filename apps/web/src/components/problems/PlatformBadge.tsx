import { Code2, Terminal } from 'lucide-react';
import { Platform } from '@codecrush/shared';
import { Badge } from '@codecrush/ui';

export function PlatformBadge({ platform }: { platform: Platform }) {
  const isLeetCode = platform === Platform.LEETCODE;
  return (
    <Badge variant={isLeetCode ? 'accent' : 'info'}>
      {isLeetCode ? (
        <Code2 className="h-3 w-3" aria-hidden="true" />
      ) : (
        <Terminal className="h-3 w-3" aria-hidden="true" />
      )}
      <span>{isLeetCode ? 'LeetCode' : 'Codeforces'}</span>
    </Badge>
  );
}
