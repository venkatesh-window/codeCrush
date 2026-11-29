import * as React from 'react';
import { Link, useParams } from 'react-router';
import {
  Award,
  Ban,
  Flame,
  Lock,
  ShieldAlert,
  Star,
  Target,
  Trophy,
  UserCheck,
  UserPlus,
  Zap,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  Skeleton,
} from '@codecrush/ui';
import { AvatarEmblem } from '@/components/illustrations/AvatarEmblem';
import {
  useAcceptFriendRequestMutation,
  useBlockUserMutation,
  useCreateReportMutation,
  usePublicPlayerProfileQuery,
  useRemoveFriendMutation,
  useSendFriendRequestMutation,
} from '@/features/social/hooks/useSocial';

export function PublicPlayerProfilePage() {
  const { username = '' } = useParams();
  const profileQuery = usePublicPlayerProfileQuery(username, true);
  const sendMutation = useSendFriendRequestMutation();
  const acceptMutation = useAcceptFriendRequestMutation();
  const removeMutation = useRemoveFriendMutation();
  const blockMutation = useBlockUserMutation();
  const reportMutation = useCreateReportMutation();

  const [notice, setNotice] = React.useState<string | null>(null);
  const [reportOpen, setReportOpen] = React.useState(false);
  const [reportReason, setReportReason] = React.useState('');

  if (profileQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <Skeleton className="h-48 w-full rounded-[var(--radius-xl)]" />
        <Skeleton className="h-64 w-full rounded-[var(--radius-xl)]" />
      </div>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <Card className="p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" aria-hidden="true" />
          <h1 className="mt-3 font-display text-xl font-bold">Profile Unavailable</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            This account does not exist or is restricted by privacy or blocking rules.
          </p>
          <div className="mt-4">
            <Link to="/leaderboards">
              <Button variant="outline" size="sm">
                Back to Leaderboards
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const profile = profileQuery.data;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {notice ? (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)]"
        >
          {notice}
        </div>
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <AvatarEmblem avatarId={profile.avatar} size="lg" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-extrabold text-[var(--text-primary)]">
                  {profile.displayName ?? `@${profile.username}`}
                </h1>
                <Badge variant="neutral">{profile.profileVisibility}</Badge>
              </div>
              <p className="text-xs font-semibold text-[var(--text-muted)]">
                @{profile.username} | Joined {new Date(profile.joinedAt).toLocaleDateString()}
              </p>
              {profile.bio ? (
                <p className="max-w-xl text-sm text-[var(--text-secondary)]">{profile.bio}</p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {profile.relationship === 'NONE' ? (
              <Button
                size="sm"
                variant="primary"
                onClick={async () => {
                  await sendMutation.mutateAsync({ username: profile.username });
                  setNotice(`Sent friend request to @${profile.username}.`);
                }}
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Add Friend</span>
              </Button>
            ) : profile.relationship === 'PENDING_RECEIVED' && profile.friendRequestId ? (
              <Button
                size="sm"
                variant="primary"
                onClick={async () => {
                  await acceptMutation.mutateAsync(profile.friendRequestId!);
                  setNotice(`You are now friends with @${profile.username}.`);
                }}
              >
                Accept Friend Request
              </Button>
            ) : profile.relationship === 'FRIEND' ? (
              <Badge variant="success">
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Friend</span>
              </Badge>
            ) : profile.relationship === 'PENDING_SENT' ? (
              <Badge variant="neutral">Request Pending</Badge>
            ) : null}

            {profile.relationship !== 'SELF' ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setReportOpen(true)}
                  aria-label="Report player"
                >
                  Report
                </Button>
                {profile.relationship === 'FRIEND' ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (profile.recentActivity[0]?.userId) {
                        await removeMutation.mutateAsync(profile.recentActivity[0].userId);
                      }
                      setNotice(`Removed @${profile.username} from friends.`);
                    }}
                  >
                    Remove Friend
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    const targetId = profile.recentActivity[0]?.userId;
                    if (targetId) {
                      await blockMutation.mutateAsync(targetId);
                      setNotice(`Blocked @${profile.username}.`);
                    }
                  }}
                >
                  <Ban className="h-4 w-4 text-rose-500" aria-hidden="true" />
                </Button>
              </>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {!profile.isAccessible || !profile.stats ? (
        <Card className="p-8 text-center">
          <Lock className="mx-auto h-10 w-10 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 className="mt-3 font-display text-lg font-bold">Protected Player Stats</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {profile.restrictionReason ?? 'This profile cannot be viewed publicly.'}
          </p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Total XP
                </p>
                <p className="mt-1 flex items-center gap-1.5 font-display text-2xl font-extrabold tabular-nums">
                  <Zap className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
                  <span>{profile.stats.totalXP}</span>
                </p>
                <p className="text-xs text-[var(--text-secondary)]">{profile.stats.tierName}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Level Progress
                </p>
                <p className="mt-1 flex items-center gap-1.5 font-display text-2xl font-extrabold tabular-nums">
                  <Target className="h-5 w-5 text-emerald-500" aria-hidden="true" />
                  <span>Lv. {profile.stats.currentLevel}</span>
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {profile.stats.completedLevels}/100 completed
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Stars &amp; Solves
                </p>
                <p className="mt-1 flex items-center gap-1.5 font-display text-2xl font-extrabold tabular-nums">
                  <Star className="h-5 w-5 fill-amber-400 text-amber-500" aria-hidden="true" />
                  <span>{profile.stats.totalStars}</span>
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {profile.stats.problemsSolved} problems solved
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Coding Streak
                </p>
                <p className="mt-1 flex items-center gap-1.5 font-display text-2xl font-extrabold tabular-nums">
                  <Flame className="h-5 w-5 text-orange-500" aria-hidden="true" />
                  <span>{profile.stats.currentStreak}d</span>
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Longest: {profile.stats.longestStreak}d
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Award className="h-5 w-5 text-amber-500" aria-hidden="true" />
                  <span>Achievement Highlights</span>
                </CardTitle>
                <CardDescription>Verified milestones earned in CodeCrush.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {profile.achievements.length === 0 ? (
                  <p className="text-sm text-[var(--text-secondary)]">
                    No unlocked achievements yet.
                  </p>
                ) : (
                  profile.achievements.map((a) => (
                    <Badge key={a.code} variant="success">
                      <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{a.name}</span>
                    </Badge>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Connected Platforms</CardTitle>
                <CardDescription>Public coding handles and verification strength.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {profile.platforms.length === 0 ? (
                  <p className="text-sm text-[var(--text-secondary)]">
                    No public platform handles displayed.
                  </p>
                ) : (
                  profile.platforms.map((plat) => (
                    <div
                      key={`${plat.platform}-${plat.username}`}
                      className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[var(--text-primary)]">
                          {plat.platform}: {plat.username}
                        </p>
                        <p className="text-[var(--text-muted)]">{plat.verificationLabel}</p>
                      </div>
                      {plat.currentRating !== null ? (
                        <Badge variant="info">Rating {plat.currentRating}</Badge>
                      ) : null}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      <Dialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        title={`Report @${profile.username}`}
        description="Submit a moderation review request for abusive usernames or competition violations."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (reportReason.trim().length < 5) return;
            await reportMutation.mutateAsync({
              reportedUserId: profile.username,
              category: 'PROFILE_CONDUCT',
              reason: reportReason.trim(),
            });
            setReportReason('');
            setReportOpen(false);
            setNotice('Moderation report submitted for admin review.');
          }}
          className="space-y-3"
        >
          <textarea
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            required
            minLength={5}
            rows={3}
            placeholder="Describe the issue clearly..."
            className="w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={reportMutation.isPending}>
              Submit Report
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
