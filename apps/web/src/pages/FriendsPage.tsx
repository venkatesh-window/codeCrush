import * as React from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  Activity,
  Ban,
  Check,
  Clock,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  SegmentedControl,
  Skeleton,
} from '@codecrush/ui';
import { AvatarEmblem } from '@/components/illustrations/AvatarEmblem';
import {
  useAcceptFriendRequestMutation,
  useBlockedUsersQuery,
  useCancelFriendRequestMutation,
  useDeclineFriendRequestMutation,
  useFriendsQuery,
  useIncomingRequestsQuery,
  useOutgoingRequestsQuery,
  usePlayerSearchQuery,
  useRemoveFriendMutation,
  useSendFriendRequestMutation,
  useSocialActivityFeedQuery,
  useUnblockUserMutation,
} from '@/features/social/hooks/useSocial';

type FriendsTab = 'friends' | 'requests' | 'search' | 'feed' | 'blocked';

function tabFromPath(pathname: string): FriendsTab {
  if (pathname.endsWith('/requests')) return 'requests';
  if (pathname.endsWith('/search')) return 'search';
  return 'friends';
}

export function FriendsPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = React.useState<FriendsTab>(() =>
    tabFromPath(location.pathname),
  );
  const [searchInput, setSearchInput] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    const t = tabFromPath(location.pathname);
    if (
      location.pathname.endsWith('/requests') ||
      location.pathname.endsWith('/search') ||
      location.pathname === '/friends'
    ) {
      setActiveTab(t);
    }
  }, [location.pathname]);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchInput.trim()), 200);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const friendsQuery = useFriendsQuery(true);
  const incomingQuery = useIncomingRequestsQuery(true);
  const outgoingQuery = useOutgoingRequestsQuery(true);
  const blocksQuery = useBlockedUsersQuery(activeTab === 'blocked');
  const searchQuery = usePlayerSearchQuery(debouncedQuery, 1, activeTab === 'search');
  const feedQuery = useSocialActivityFeedQuery(1, activeTab === 'feed');

  const sendMutation = useSendFriendRequestMutation();
  const acceptMutation = useAcceptFriendRequestMutation();
  const declineMutation = useDeclineFriendRequestMutation();
  const cancelMutation = useCancelFriendRequestMutation();
  const removeMutation = useRemoveFriendMutation();
  const unblockMutation = useUnblockUserMutation();

  function handleTabChange(next: string) {
    const typed = next as FriendsTab;
    setActiveTab(typed);
    setStatusMessage(null);
    setErrorMessage(null);
    if (typed === 'requests') navigate('/friends/requests');
    else if (typed === 'search') navigate('/friends/search');
    else navigate('/friends');
  }

  async function runAction(action: () => Promise<unknown>, successText: string) {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await action();
      setStatusMessage(successText);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to complete action.');
    }
  }

  const incomingCount = incomingQuery.data?.length ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Badge variant="info">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Social Connections</span>
              </Badge>
              <CardTitle className="mt-2 font-display text-2xl sm:text-3xl">
                Friends &amp; Coding Circle
              </CardTitle>
              <CardDescription>
                Search fellow problem solvers, manage friend requests, and view friend milestones.
              </CardDescription>
            </div>
            <Link to="/leaderboards/friends">
              <Button variant="secondary" size="sm">
                Friends Leaderboard
              </Button>
            </Link>
          </div>
        </CardHeader>

        <CardContent className="border-t border-[var(--border-subtle)] pt-4">
          <SegmentedControl
            ariaLabel="Friends sections"
            value={activeTab}
            onChange={handleTabChange}
            options={[
              { value: 'friends', label: `Friends (${friendsQuery.data?.length ?? 0})` },
              { value: 'requests', label: `Requests (${incomingCount})` },
              { value: 'search', label: 'Find Players' },
              { value: 'feed', label: 'Activity Feed' },
              { value: 'blocked', label: 'Blocked' },
            ]}
          />
        </CardContent>
      </Card>

      {statusMessage ? (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-3 text-xs font-semibold text-[var(--text-primary)]"
        >
          {statusMessage}
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-[var(--radius-md)] border border-rose-500/40 bg-[var(--status-error-bg)] px-4 py-3 text-xs font-semibold text-[var(--status-error)]"
        >
          {errorMessage}
        </div>
      ) : null}

      {activeTab === 'friends' ? (
        friendsQuery.isLoading ? (
          <Skeleton className="h-48 w-full rounded-[var(--radius-xl)]" />
        ) : (friendsQuery.data?.length ?? 0) === 0 ? (
          <Card className="p-8 text-center">
            <div className="mx-auto flex max-w-md flex-col items-center gap-3">
              <Users className="h-9 w-9 text-[var(--text-muted)]" aria-hidden="true" />
              <p className="font-display text-base font-bold">No friends added yet</p>
              <p className="text-sm text-[var(--text-secondary)]">
                Search players by username to send your first friend request.
              </p>
              <Button size="sm" onClick={() => handleTabChange('search')}>
                Find Players
              </Button>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {friendsQuery.data?.map((friend) => (
              <Card key={friend.friendshipId}>
                <CardContent className="flex items-center justify-between gap-3 p-4">
                  <Link
                    to={`/players/${encodeURIComponent(friend.username)}`}
                    className="group flex min-w-0 items-center gap-3"
                  >
                    <AvatarEmblem avatarId={friend.avatar} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[var(--text-primary)] group-hover:text-[var(--action-primary)]">
                        {friend.displayName ?? `@${friend.username}`}
                      </p>
                      <p className="truncate text-xs text-[var(--text-secondary)]">
                        @{friend.username} | {friend.tierName} | Lv.{friend.currentLevel} |{' '}
                        {friend.totalXP} XP
                      </p>
                    </div>
                  </Link>
                  <div className="flex shrink-0 items-center gap-2">
                    <Link to={`/players/${encodeURIComponent(friend.username)}`}>
                      <Button variant="outline" size="sm">
                        Profile
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${friend.username}`}
                      onClick={() =>
                        void runAction(
                          () => removeMutation.mutateAsync(friend.userId),
                          `Removed @${friend.username} from friends.`,
                        )
                      }
                    >
                      <UserMinus className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : null}

      {activeTab === 'requests' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Incoming Requests</CardTitle>
              <CardDescription>Accept or decline pending invitations.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(incomingQuery.data?.length ?? 0) === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">No incoming friend requests.</p>
              ) : (
                incomingQuery.data?.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <AvatarEmblem avatarId={req.user.avatar} size="sm" />
                      <div className="min-w-0">
                        <Link
                          to={`/players/${encodeURIComponent(req.user.username)}`}
                          className="truncate font-bold text-[var(--text-primary)] hover:underline"
                        >
                          {req.user.displayName ?? `@${req.user.username}`}
                        </Link>
                        <p className="text-xs text-[var(--text-muted)]">
                          @{req.user.username} | Lv.{req.user.currentLevel}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() =>
                          void runAction(
                            () => acceptMutation.mutateAsync(req.id),
                            `Accepted friend request from @${req.user.username}.`,
                          )
                        }
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Accept</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void runAction(
                            () => declineMutation.mutateAsync(req.id),
                            `Declined request from @${req.user.username}.`,
                          )
                        }
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                        <span>Decline</span>
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Outgoing Requests</CardTitle>
              <CardDescription>Invitations awaiting response.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(outgoingQuery.data?.length ?? 0) === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  No pending outgoing requests.
                </p>
              ) : (
                outgoingQuery.data?.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <AvatarEmblem avatarId={req.user.avatar} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[var(--text-primary)]">
                          {req.user.displayName ?? `@${req.user.username}`}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">@{req.user.username}</p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void runAction(
                          () => cancelMutation.mutateAsync(req.id),
                          `Cancelled request to @${req.user.username}.`,
                        )
                      }
                    >
                      Cancel
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {activeTab === 'search' ? (
        <Card>
          <CardHeader>
            <CardTitle>Find Players</CardTitle>
            <CardDescription>Search registered CodeCrush players by username.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search username or display name"
                aria-label="Search players by username"
                className="pl-9"
              />
            </div>

            {searchQuery.isLoading ? (
              <Skeleton className="h-32 w-full rounded-[var(--radius-lg)]" />
            ) : (searchQuery.data?.items.length ?? 0) === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">No matching players found.</p>
            ) : (
              <div className="space-y-2.5">
                {searchQuery.data?.items.map((player) => (
                  <div
                    key={player.userId}
                    className="flex flex-col justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5 sm:flex-row sm:items-center"
                  >
                    <Link
                      to={`/players/${encodeURIComponent(player.username)}`}
                      className="flex items-center gap-3"
                    >
                      <AvatarEmblem avatarId={player.avatar} size="sm" />
                      <div>
                        <p className="font-bold text-[var(--text-primary)]">
                          {player.displayName ?? `@${player.username}`}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          @{player.username} | {player.tierName}
                        </p>
                      </div>
                    </Link>
                    <div className="flex items-center gap-2">
                      {player.relationship === 'FRIEND' ? (
                        <Badge variant="success">
                          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Friends</span>
                        </Badge>
                      ) : player.relationship === 'PENDING_SENT' ? (
                        <Badge variant="neutral">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Pending</span>
                        </Badge>
                      ) : player.relationship === 'PENDING_RECEIVED' && player.friendRequestId ? (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() =>
                            void runAction(
                              () => acceptMutation.mutateAsync(player.friendRequestId!),
                              `Accepted friend request from @${player.username}.`,
                            )
                          }
                        >
                          Accept Request
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() =>
                            void runAction(
                              () => sendMutation.mutateAsync({ targetUserId: player.userId }),
                              `Friend request sent to @${player.username}.`,
                            )
                          }
                        >
                          <UserPlus className="h-4 w-4" aria-hidden="true" />
                          <span>Add Friend</span>
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'feed' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
              <span>Coding Progress Feed</span>
            </CardTitle>
            <CardDescription>Milestones shared by you and your accepted friends.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {feedQuery.isLoading ? (
              <Skeleton className="h-36 w-full rounded-[var(--radius-lg)]" />
            ) : (feedQuery.data?.items.length ?? 0) === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">No shared activity events yet.</p>
            ) : (
              feedQuery.data?.items.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3.5"
                >
                  <div className="flex items-start gap-3">
                    <AvatarEmblem avatarId={ev.avatar} size="sm" />
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-[var(--text-primary)]">
                        <Link
                          to={`/players/${encodeURIComponent(ev.username)}`}
                          className="hover:underline"
                        >
                          @{ev.username}
                        </Link>{' '}
                        <span className="font-semibold text-[var(--text-secondary)]">
                          | {ev.title}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">{ev.description}</p>
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                    {new Date(ev.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'blocked' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Ban className="h-5 w-5 text-rose-500" aria-hidden="true" />
              <span>Blocked Accounts</span>
            </CardTitle>
            <CardDescription>
              Blocked users cannot interact with you or see private activity.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(blocksQuery.data?.length ?? 0) === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">No blocked users.</p>
            ) : (
              blocksQuery.data?.map((blk) => (
                <div
                  key={blk.blockId}
                  className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3"
                >
                  <div className="flex items-center gap-3">
                    <AvatarEmblem avatarId={blk.avatar} size="sm" />
                    <div>
                      <p className="font-bold text-[var(--text-primary)]">
                        {blk.displayName ?? `@${blk.username}`}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">@{blk.username}</p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void runAction(
                        () => unblockMutation.mutateAsync(blk.userId),
                        `Unblocked @${blk.username}.`,
                      )
                    }
                  >
                    Unblock
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
