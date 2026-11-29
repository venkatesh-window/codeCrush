import { Platform } from '@codecrush/shared';
import { cn } from '@codecrush/ui';

export function PlatformLogo({ platform, className }: { platform: Platform; className?: string }) {
  if (platform === Platform.LEETCODE) {
    return (
      <span
        className={cn(
          'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-orange-500/30 bg-[var(--action-accent-tint)] text-[var(--action-accent-depth)] dark:text-[var(--action-accent)]',
          className,
        )}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        >
          <path d="M14.5 5.5 8 12l6.5 6.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 12h7.5" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-sky-500/30 bg-[var(--status-info-bg)] text-[var(--status-info)]',
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
        <rect x="4" y="10" width="4" height="10" rx="1.2" />
        <rect x="10" y="4" width="4" height="16" rx="1.2" />
        <rect x="16" y="7" width="4" height="13" rx="1.2" />
      </svg>
    </span>
  );
}
