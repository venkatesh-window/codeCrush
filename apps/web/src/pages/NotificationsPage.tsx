import * as React from 'react';
import { Bell, CheckCheck, CheckCircle2, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SegmentedControl,
  Skeleton,
  cn,
} from '@codecrush/ui';
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from '@/features/social/hooks/useSocial';

export function NotificationsPage() {
  const [page, setPage] = React.useState(1);
  const [filter, setFilter] = React.useState<'all' | 'unread'>('all');

  const query = useNotificationsQuery(page, filter === 'unread', true);
  const markOneMutation = useMarkNotificationReadMutation();
  const markAllMutation = useMarkAllNotificationsReadMutation();

  const data = query.data;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Badge variant="info">
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Activity Alerts</span>
              </Badge>
              <CardTitle className="mt-2 font-display text-2xl sm:text-3xl">
                Notifications
              </CardTitle>
              <CardDescription>
                Friend requests, competition schedules, tournament promotions, and achievements.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={(data?.unreadCount ?? 0) > 0 ? 'accent' : 'neutral'}>
                {data?.unreadCount ?? 0} Unread
              </Badge>
              <Button
                size="sm"
                variant="outline"
                disabled={(data?.unreadCount ?? 0) === 0 || markAllMutation.isPending}
                onClick={() => markAllMutation.mutate()}
              >
                <CheckCheck className="h-4 w-4" aria-hidden="true" />
                <span>Mark All Read</span>
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="border-t border-[var(--border-subtle)] pt-4">
          <SegmentedControl
            ariaLabel="Filter notifications"
            value={filter}
            onChange={(val) => {
              setFilter(val as 'all' | 'unread');
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All' },
              { value: 'unread', label: 'Unread Only' },
            ]}
          />
        </CardContent>
      </Card>

      {query.isLoading ? (
        <Skeleton className="h-64 w-full rounded-[var(--radius-xl)]" />
      ) : (data?.items.length ?? 0) === 0 ? (
        <Card className="p-10 text-center">
          <Bell className="mx-auto h-9 w-9 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="mt-2 font-display text-base font-bold">You are all caught up</p>
          <p className="text-sm text-[var(--text-secondary)]">
            No {filter === 'unread' ? 'unread ' : ''}notifications to review.
          </p>
        </Card>
      ) : (
        <Card>
          <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
            {data?.items.map((item) => (
              <div
                key={item.id}
                className={cn(
                  'flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center',
                  !item.isRead && 'bg-[var(--action-primary-tint)]/40',
                )}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-[var(--text-primary)]">
                      {item.title}
                    </span>
                    {!item.isRead ? <Badge variant="accent">Unread</Badge> : null}
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {item.message}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {new Date(item.createdAt).toLocaleString()}
                  </p>
                </div>

                {!item.isRead ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => markOneMutation.mutate(item.id)}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Mark Read</span>
                  </Button>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {data && data.totalPages > 1 ? (
        <div className="flex items-center justify-between">
          <p className="text-xs text-[var(--text-secondary)]">
            Page {data.page} of {data.totalPages}
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Previous</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              <span>Next</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
