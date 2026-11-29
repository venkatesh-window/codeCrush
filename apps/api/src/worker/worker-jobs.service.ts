import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ChallengeLaunchStatus as PrismaLaunchStatus,
  CompetitionParticipantStatus as PrismaParticipantStatus,
  CompetitionStatus as PrismaCompetitionStatus,
  Platform as PrismaPlatform,
} from '@prisma/client';
import { LeaderboardCategory, UserNotificationType } from '@codecrush/shared';
import type { AppEnv } from '../config/env.validation';
import { CompetitionsVerificationService } from '../competitions/competitions-verification.service';
import { LeaderboardsService } from '../leaderboards/leaderboards.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

export interface WorkerCycleSummary {
  leaderboardsRefreshed: number;
  startingSoonNotified: number;
  competitionsFinalized: number;
  codeforcesSyncedCount: number;
  expiredLaunchesUpdated: number;
  expiredTokensCleaned: number;
  expiredSessionsCleaned: number;
}

@Injectable()
export class WorkerJobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkerJobsService.name);
  private intervalHandle: NodeJS.Timeout | null = null;
  private isCycleRunning = false;

  constructor(
    @Inject(ConfigService) private readonly config: ConfigService<AppEnv, true>,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(LeaderboardsService) private readonly leaderboards: LeaderboardsService,
    @Inject(CompetitionsVerificationService)
    private readonly competitionsVerification: CompetitionsVerificationService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    const nodeEnv = this.config.get('NODE_ENV', { infer: true });
    const role = this.config.get('PROCESS_ROLE', { infer: true });
    const embedded = this.config.get('ENABLE_EMBEDDED_WORKER', { infer: true });

    if (nodeEnv === 'test') {
      return;
    }

    if (role === 'worker' || role === 'all' || embedded) {
      const intervalMs = this.config.get('WORKER_INTERVAL_MS', { infer: true });
      this.logger.log(
        JSON.stringify({
          event: 'worker_scheduler_started',
          processRole: role,
          intervalMs,
        }),
      );
      this.intervalHandle = setInterval(() => {
        void this.executeSafeCycle();
      }, intervalMs);
      this.intervalHandle.unref();
    }
  }

  onModuleDestroy(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
      this.logger.log(JSON.stringify({ event: 'worker_scheduler_stopped' }));
    }
  }

  async executeSafeCycle(): Promise<WorkerCycleSummary | null> {
    if (this.isCycleRunning) {
      return null;
    }
    this.isCycleRunning = true;
    try {
      const summary = await this.runAllMaintenanceCycles();
      this.logger.log(JSON.stringify({ event: 'worker_cycle_completed', ...summary }));
      return summary;
    } catch (error) {
      this.logger.error(
        JSON.stringify({
          event: 'worker_cycle_failed',
          error: error instanceof Error ? error.message : 'Unknown worker error',
        }),
      );
      return null;
    } finally {
      this.isCycleRunning = false;
    }
  }

  async runAllMaintenanceCycles(now = new Date()): Promise<WorkerCycleSummary> {
    const summary: WorkerCycleSummary = {
      leaderboardsRefreshed: 0,
      startingSoonNotified: 0,
      competitionsFinalized: 0,
      codeforcesSyncedCount: 0,
      expiredLaunchesUpdated: 0,
      expiredTokensCleaned: 0,
      expiredSessionsCleaned: 0,
    };

    const runWithLock = async (lockKey: string, task: () => Promise<void>) => {
      if (typeof this.prisma.tryWithAdvisoryLock === 'function') {
        await this.prisma.tryWithAdvisoryLock(lockKey, task);
      } else {
        await task();
      }
    };

    await runWithLock('codecrush:worker:leaderboards', async () => {
      summary.leaderboardsRefreshed = await this.refreshDirtyLeaderboards(now);
    });

    await runWithLock('codecrush:worker:competitions', async () => {
      const compRes = await this.processCompetitionSchedules(now);
      summary.startingSoonNotified = compRes.startingSoonNotified;
      summary.competitionsFinalized = compRes.competitionsFinalized;
      summary.codeforcesSyncedCount = compRes.codeforcesSyncedCount;
    });

    await runWithLock('codecrush:worker:cleanup', async () => {
      const cleanRes = await this.cleanupExpiredArtifacts(now);
      summary.expiredLaunchesUpdated = cleanRes.expiredLaunchesUpdated;
      summary.expiredTokensCleaned = cleanRes.expiredTokensCleaned;
      summary.expiredSessionsCleaned = cleanRes.expiredSessionsCleaned;
    });

    return summary;
  }

  private async refreshDirtyLeaderboards(now: Date): Promise<number> {
    const staleThreshold = new Date(now.getTime() - 120_000);
    const metaRows = await this.prisma.leaderboardMeta.findMany({
      where: {
        OR: [
          { isDirty: true },
          { lastComputedAt: null },
          { lastComputedAt: { lt: staleThreshold } },
        ],
      },
      take: 3,
      orderBy: { updatedAt: 'asc' },
    });

    let refreshed = 0;
    for (const meta of metaRows) {
      try {
        if (meta.category.startsWith(`${LeaderboardCategory.WEEKLY_XP}:`)) {
          await this.leaderboards.getWeeklyLeaderboard('SYSTEM_WORKER', {
            page: 1,
            pageSize: 20,
          });
          refreshed += 1;
        } else if (
          Object.values(LeaderboardCategory).includes(meta.category as LeaderboardCategory) &&
          meta.category !== LeaderboardCategory.FRIENDS
        ) {
          await this.leaderboards.getGlobalLeaderboard('SYSTEM_WORKER', {
            metric: meta.category as LeaderboardCategory,
            page: 1,
            pageSize: 20,
          });
          refreshed += 1;
        }
      } catch (error) {
        this.logger.warn(
          JSON.stringify({
            event: 'worker_leaderboard_refresh_failed',
            category: meta.category,
            error: error instanceof Error ? error.message : 'Leaderboard refresh error',
          }),
        );
      }
    }

    return refreshed;
  }

  private async processCompetitionSchedules(now: Date): Promise<{
    startingSoonNotified: number;
    competitionsFinalized: number;
    codeforcesSyncedCount: number;
  }> {
    let startingSoonNotified = 0;
    let competitionsFinalized = 0;
    let codeforcesSyncedCount = 0;

    // 1. Notify registered players for competitions starting in the next 60 minutes.
    const soonWindowEnd = new Date(now.getTime() + 60 * 60 * 1000);
    const startingSoon = await this.prisma.competition.findMany({
      where: {
        publishedAt: { not: null },
        cancelledAt: null,
        finalizedAt: null,
        status: {
          in: [PrismaCompetitionStatus.SCHEDULED, PrismaCompetitionStatus.REGISTRATION_OPEN],
        },
        startAt: { gte: now, lte: soonWindowEnd },
      },
      include: {
        participants: {
          where: { status: PrismaParticipantStatus.REGISTERED },
          select: { userId: true },
        },
      },
      take: 10,
    });

    for (const comp of startingSoon) {
      if (comp.participants.length === 0) continue;
      const payloads = comp.participants.map((p) => ({
        userId: p.userId,
        type: UserNotificationType.COMPETITION_STARTING_SOON,
        title: `Starting Soon: ${comp.title}`,
        message: `${comp.title} begins at ${comp.startAt.toISOString()}.`,
        payload: { competitionSlug: comp.slug, startAt: comp.startAt.toISOString() },
        dedupeKey: `comp-soon:${comp.id}:${p.userId}`,
      }));
      await this.notifications.createBulkNotifications(payloads);
      startingSoonNotified += payloads.length;
    }

    // 2. Auto-finalize ended published competitions.
    const endedCompetitions = await this.prisma.competition.findMany({
      where: {
        publishedAt: { not: null },
        cancelledAt: null,
        finalizedAt: null,
        status: {
          in: [
            PrismaCompetitionStatus.SCHEDULED,
            PrismaCompetitionStatus.REGISTRATION_OPEN,
            PrismaCompetitionStatus.LIVE,
          ],
        },
        endAt: { lte: now },
      },
      select: { id: true, title: true },
      take: 5,
    });

    for (const ended of endedCompetitions) {
      try {
        await this.competitionsVerification.finalizeCompetition(null, ended.id);
        competitionsFinalized += 1;
      } catch (error) {
        this.logger.warn(
          JSON.stringify({
            event: 'worker_competition_finalize_failed',
            competitionId: ended.id,
            error: error instanceof Error ? error.message : 'Finalize error',
          }),
        );
      }
    }

    // 3. Bounded Codeforces sync for live competitions (max 3 participant syncs per sweep).
    const liveCfComps = await this.prisma.competition.findMany({
      where: {
        publishedAt: { not: null },
        cancelledAt: null,
        finalizedAt: null,
        platform: PrismaPlatform.CODEFORCES,
        startAt: { lte: now },
        endAt: { gt: now },
      },
      include: {
        participants: {
          where: {
            status: { in: [PrismaParticipantStatus.REGISTERED, PrismaParticipantStatus.JOINED] },
          },
          select: { userId: true },
          take: 3,
        },
      },
      take: 2,
    });

    for (const comp of liveCfComps) {
      for (const participant of comp.participants) {
        try {
          await this.competitionsVerification.syncCodeforcesAttempts(
            participant.userId,
            comp.id,
            now,
          );
          codeforcesSyncedCount += 1;
        } catch {
          // Skip transient per-participant sync failures without stalling the worker sweep.
        }
      }
    }

    return {
      startingSoonNotified,
      competitionsFinalized,
      codeforcesSyncedCount,
    };
  }

  private async cleanupExpiredArtifacts(now: Date): Promise<{
    expiredLaunchesUpdated: number;
    expiredTokensCleaned: number;
    expiredSessionsCleaned: number;
  }> {
    const expiredLaunches = await this.prisma.challengeLaunch.updateMany({
      where: {
        status: PrismaLaunchStatus.ACTIVE,
        expiresAt: { lt: now },
      },
      data: {
        status: PrismaLaunchStatus.EXPIRED,
      },
    });

    const tokenCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const sessionCutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [expiredTokens, expiredPairings, expiredUserSessions] = await Promise.all([
      this.prisma.accountActionToken.deleteMany({
        where: {
          OR: [{ expiresAt: { lt: tokenCutoff } }, { consumedAt: { lt: tokenCutoff } }],
        },
      }),
      this.prisma.extensionPairingCode.deleteMany({
        where: {
          expiresAt: { lt: tokenCutoff },
        },
      }),
      this.prisma.userSession.deleteMany({
        where: {
          expiresAt: { lt: sessionCutoff },
        },
      }),
    ]);

    return {
      expiredLaunchesUpdated: expiredLaunches.count,
      expiredTokensCleaned: expiredTokens.count + expiredPairings.count,
      expiredSessionsCleaned: expiredUserSessions.count,
    };
  }
}
