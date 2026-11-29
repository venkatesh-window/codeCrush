import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import {
  CANONICAL_CATALOG,
  CANONICAL_WORLDS,
  CompletionVerificationStatus,
  LevelStatus,
  ProblemSlotState,
  VerificationMethod,
  computeAllWorldProgress,
  deriveAuthenticatedLevels,
  type AuthenticatedProgressionResponse,
  type Difficulty,
  type Level,
  type Platform,
  type World,
  type WorldTheme,
} from '@codecrush/shared';
import { GamificationService } from '../gamification/gamification.service';
import { mapUserToProfile } from '../users/user-profile.mapper';
import { ProgressionRepository } from './progression.repository';

@Injectable()
export class ProgressionService {
  constructor(
    @Inject(ProgressionRepository) private readonly progressionRepository: ProgressionRepository,
    @Inject(GamificationService) private readonly gamificationService: GamificationService,
  ) {}

  async getMyProgression(userId: string): Promise<AuthenticatedProgressionResponse> {
    const user = await this.progressionRepository.findUserById(userId);
    if (!user || user.isDemo || !user.email) {
      throw new UnauthorizedException('Authenticated user account not found.');
    }

    const [levelProgress, problemCompletions, activeLaunches, dbCatalog, gamificationBundle] =
      await Promise.all([
        this.progressionRepository.findUserLevelProgress(user.id),
        this.progressionRepository.findUserProblemCompletions(user.id),
        this.progressionRepository.findActiveChallengeLaunches(user.id),
        this.progressionRepository.findCatalogFromDatabase(),
        this.gamificationService.getUserProgressionBundle(user.id),
      ]);

    const worlds: World[] =
      dbCatalog.worlds.length > 0
        ? dbCatalog.worlds.map((w) => ({
            id: w.id,
            name: w.name,
            description: w.description,
            theme: w.theme as WorldTheme,
            startLevel: w.startLevel,
            endLevel: w.endLevel,
            subtitle: w.subtitle ?? undefined,
            badgeLabel: w.badgeLabel ?? undefined,
          }))
        : [...CANONICAL_WORLDS];

    // Public authenticated progression NEVER injects fake 600 demo problems.
    // Only published revisions expose problem slots; unpublished levels show empty slots.
    const baseLevels: Level[] =
      dbCatalog.levels.length > 0
        ? dbCatalog.levels.map((lv) => {
            const pub = lv.isPublished ? lv.publishedRevision : null;
            return {
              id: lv.id,
              levelNumber: lv.levelNumber,
              worldId: lv.worldId,
              title: pub?.title ?? lv.title,
              description: pub?.description ?? lv.description ?? undefined,
              difficulty: (pub?.difficulty ?? lv.difficulty) as Difficulty,
              status: LevelStatus.LOCKED,
              stars: 0,
              isMilestone: pub?.isMilestone ?? lv.isMilestone,
              isPublished: Boolean(pub),
              publishedRevisionNumber: pub?.revisionNumber,
              xpReward: pub?.xpReward ?? lv.xpReward,
              focusTopic: pub?.focusTopic ?? lv.focusTopic ?? undefined,
              problems: pub
                ? pub.slots.map((slot) => ({
                    id: slot.problem.id,
                    title: slot.problem.title,
                    platform: slot.problem.platform as Platform,
                    externalProblemId: slot.problem.externalProblemKey,
                    externalProblemKey: slot.problem.externalProblemKey,
                    difficulty: slot.problem.difficulty as Difficulty,
                    externalUrl: slot.problem.problemUrl,
                    problemUrl: slot.problem.problemUrl,
                    platformRating: slot.problem.platformRating,
                    order: slot.slotOrder,
                    topicTags: slot.problem.topics.map((pt) => pt.topic.name),
                    slotState: ProblemSlotState.LOCKED,
                    isCompleted: false,
                  }))
                : [],
            };
          })
        : CANONICAL_CATALOG.levels.map((lv) => ({
            ...lv,
            isPublished: false,
            problems: [],
          }));

    const derivedLevels = deriveAuthenticatedLevels(
      {
        currentLevel: user.currentLevel,
        levelProgress: levelProgress.map((lp) => ({
          levelId: lp.levelId,
          status: lp.status as LevelStatus,
          stars: lp.stars,
        })),
        completedProblemIds: problemCompletions.map((pc) => pc.problemId),
        completionRecords: problemCompletions.map((pc) => ({
          problemId: pc.problemId,
          verificationMethod: (pc.verificationMethod as VerificationMethod | null) ?? null,
          verificationStatus: pc.verificationStatus as CompletionVerificationStatus,
        })),
        activeLaunches: activeLaunches.map((launch) => ({
          id: launch.id,
          problemId: launch.problemId,
          levelId: launch.levelId,
          expiresAt: launch.expiresAt.toISOString(),
        })),
      },
      baseLevels,
    );

    const worldSummaries = computeAllWorldProgress(derivedLevels, worlds);
    const totalStarsEarned = derivedLevels.reduce((sum, lv) => sum + lv.stars, 0);
    const completedLevelsCount = derivedLevels.filter(
      (lv) => lv.status === LevelStatus.COMPLETED,
    ).length;

    const profile = mapUserToProfile(user, {
      completedLevelsCount,
      problemsSolvedCount: problemCompletions.length,
      xpTier: gamificationBundle.xpSummary,
    });

    return {
      user: profile,
      worlds,
      levels: derivedLevels,
      worldSummaries,
      totalStarsEarned,
      maxTotalStars: derivedLevels.length * 3,
      xpSummary: gamificationBundle.xpSummary,
      streakSummary: gamificationBundle.streakSummary,
      dailyGoal: gamificationBundle.dailyGoal,
      pendingCelebrations: gamificationBundle.pendingCelebrations,
    };
  }
}
