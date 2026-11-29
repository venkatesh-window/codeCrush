import * as React from 'react';
import { Star } from 'lucide-react';
import { cn } from '../utils/cn';

export interface StarRatingProps {
  stars: number;
  maxStars?: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function StarRating({ stars, maxStars = 3, size = 'sm', className }: StarRatingProps) {
  const iconSize = size === 'lg' ? 'h-5 w-5' : size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  return (
    <div
      className={cn('inline-flex items-center gap-0.5', className)}
      aria-label={`${stars} of ${maxStars} stars earned`}
    >
      {Array.from({ length: maxStars }, (_, idx) => {
        const filled = idx < stars;
        return (
          <Star
            key={idx}
            aria-hidden="true"
            className={cn(
              iconSize,
              filled
                ? 'fill-amber-400 text-amber-500 drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]'
                : 'fill-transparent text-[var(--border-strong)]',
            )}
          />
        );
      })}
    </div>
  );
}
