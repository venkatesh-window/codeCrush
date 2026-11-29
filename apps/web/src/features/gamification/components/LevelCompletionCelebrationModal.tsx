import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Award, Crown, Sparkles, Star, Trophy, Unlock } from 'lucide-react';
import type { RewardNotificationSummary } from '@codecrush/shared';
import { Badge, Button, Dialog } from '@codecrush/ui';

interface LevelCompletionCelebrationModalProps {
  notification: RewardNotificationSummary | null;
  reducedMotion?: boolean;
  onDismiss: (notificationId: string) => void;
  onOpenNextLevel?: (levelNumber: number, notificationId: string) => void;
}

export function LevelCompletionCelebrationModal({
  notification,
  reducedMotion = false,
  onDismiss,
  onOpenNextLevel,
}: LevelCompletionCelebrationModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const disableMotion = reducedMotion || Boolean(prefersReducedMotion);

  if (!notification) {
    return null;
  }

  const levelNumber = notification.levelNumber ?? 1;
  const starsEarned = Math.max(0, Math.min(3, notification.starsEarned));

  return (
    <Dialog
      open={Boolean(notification)}
      onOpenChange={(open) => {
        if (!open) {
          onDismiss(notification.id);
        }
      }}
      title={notification.isGameCompleted ? 'All 100 Levels Conquered!' : 'LEVEL COMPLETED!'}
      description={
        notification.isGameCompleted
          ? 'You solved all 6 problems in Level 100 and mastered the entire CodeCrush saga.'
          : `Level ${levelNumber} completed with all 6 problems verified.`
      }
      headerBadge={
        <Badge variant="success">
          {notification.isGameCompleted ? (
            <Crown className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>6 / 6 Problems Solved</span>
        </Badge>
      }
    >
      <div className="space-y-5">
        <motion.div
          initial={disableMotion ? undefined : { opacity: 0, scale: 0.96 }}
          animate={disableMotion ? undefined : { opacity: 1, scale: 1 }}
          transition={{ duration: 0.28 }}
          className="flex flex-col items-center gap-3 rounded-[var(--radius-xl)] border border-emerald-500/35 bg-[var(--status-success-bg)]/60 p-6 text-center"
        >
          <div className="flex items-center gap-3" aria-label={`${starsEarned} of 3 stars earned`}>
            {[1, 2, 3].map((slot) => (
              <motion.div
                key={slot}
                initial={disableMotion ? undefined : { scale: 0.5, opacity: 0 }}
                animate={disableMotion ? undefined : { scale: 1, opacity: 1 }}
                transition={{ delay: disableMotion ? 0 : slot * 0.1, duration: 0.25 }}
              >
                <Star
                  className={
                    slot <= starsEarned
                      ? 'h-9 w-9 fill-amber-400 text-amber-500'
                      : 'h-9 w-9 text-[var(--border-strong)]'
                  }
                  aria-hidden="true"
                />
              </motion.div>
            ))}
          </div>

          <div className="space-y-1">
            <p className="font-display text-lg font-extrabold text-[var(--text-primary)]">
              +{notification.levelBonusXP} XP Level Bonus
            </p>
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              Total XP earned on this milestone: +{notification.xpAwarded} XP
            </p>
          </div>

          {notification.unlockedNextLevelNumber ? (
            <Badge variant="accent">
              <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>LEVEL {notification.unlockedNextLevelNumber} UNLOCKED!</span>
            </Badge>
          ) : null}
        </motion.div>

        {notification.unlockedAchievements.length > 0 ? (
          <div className="space-y-2 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
              <Award className="h-4 w-4 text-amber-500" aria-hidden="true" />
              <span>Achievements Unlocked</span>
            </div>
            <div className="space-y-2">
              {notification.unlockedAchievements.map((ach) => (
                <div
                  key={ach.code}
                  className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs"
                >
                  <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    <span>{ach.name}</span>
                  </span>
                  {ach.rewardXP > 0 ? (
                    <Badge variant="success">+{ach.rewardXP} XP</Badge>
                  ) : (
                    <Badge variant="info">Unlocked</Badge>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => onDismiss(notification.id)}>
            Continue
          </Button>
          {notification.unlockedNextLevelNumber && onOpenNextLevel ? (
            <Button
              variant="primary"
              onClick={() =>
                onOpenNextLevel(notification.unlockedNextLevelNumber!, notification.id)
              }
            >
              Open Level {notification.unlockedNextLevelNumber}
            </Button>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}
