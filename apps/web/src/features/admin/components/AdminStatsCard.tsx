import { Card, CardContent, cn } from '@codecrush/ui';

interface AdminStatsCardProps {
  label: string;
  value: number | string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'primary' | 'accent' | 'info' | 'warning';
}

export function AdminStatsCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'primary',
}: AdminStatsCardProps) {
  const iconToneClass =
    tone === 'primary'
      ? 'bg-[var(--action-primary-tint)] text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]'
      : tone === 'accent'
        ? 'bg-[var(--action-accent-tint)] text-[var(--action-accent-depth)] dark:text-[var(--action-accent)]'
        : tone === 'warning'
          ? 'bg-[var(--status-warning-bg)] text-[var(--status-warning)]'
          : 'bg-[var(--status-info-bg)] text-[var(--status-info)]';

  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-4 p-5">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {label}
          </p>
          <p className="font-display text-3xl font-extrabold tabular-nums text-[var(--text-primary)]">
            {value}
          </p>
          {hint ? <p className="text-xs text-[var(--text-secondary)]">{hint}</p> : null}
        </div>
        <div
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-lg)]',
            iconToneClass,
          )}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      </CardContent>
    </Card>
  );
}
