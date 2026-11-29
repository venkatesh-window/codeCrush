import { CANONICAL_CATALOG } from '../catalog/levels';
import { CANONICAL_WORLDS, PROBLEMS_PER_LEVEL, TOTAL_LEVELS } from '../catalog/worlds';
import {
  CompletionVerificationStatus,
  LevelStatus,
  ProblemChallengeState,
  ProblemSlotState,
  VerificationMethod,
} from '../enums';
import { computeStarsForCompletionCount } from '../gamification/calculations';
import type { DemoProgressionState, Level, Problem, World, WorldProgressSummary } from '../types';

export function getWorldForLevel(
  levelNumber: number,
  worlds: readonly World[] = CANONICAL_WORLDS,
): World {
  return worlds.find((w) => levelNumber >= w.startLevel && levelNumber <= w.endLevel) ?? worlds[0]!;
}

export interface PersistentProgressRecord {
  levelId: string;
  status: LevelStatus;
  stars: number;
}

export interface PersistentCompletionRecord {
  problemId: string;
  verificationMethod?: VerificationMethod | null;
  verificationStatus?: CompletionVerificationStatus;
}

export interface PersistentActiveLaunchRecord {
  id: string;
  problemId: string;
  levelId: string;
  expiresAt: string;
}

export function deriveAuthenticatedLevels(
  params: {
    currentLevel: number;
    levelProgress: readonly PersistentProgressRecord[];
    completedProblemIds: readonly string[];
    completionRecords?: readonly PersistentCompletionRecord[];
    activeLaunches?: readonly PersistentActiveLaunchRecord[];
  },
  baseLevels: readonly Level[] = CANONICAL_CATALOG.levels,
): Level[] {
  const progressByLevelId = new Map(params.levelProgress.map((row) => [row.levelId, row]));
  const completionByProblemId = new Map<string, PersistentCompletionRecord>();

  if (params.completionRecords) {
    for (const rec of params.completionRecords) {
      if (rec.verificationStatus !== CompletionVerificationStatus.REJECTED) {
        completionByProblemId.set(rec.problemId, rec);
      }
    }
  } else {
    for (const id of params.completedProblemIds) {
      completionByProblemId.set(id, {
        problemId: id,
        verificationStatus: CompletionVerificationStatus.PLATFORM_VERIFIED,
      });
    }
  }

  const launchByLevelAndProblem = new Map<string, PersistentActiveLaunchRecord>();
  for (const launch of params.activeLaunches ?? []) {
    const key = `${launch.levelId}:${launch.problemId}`;
    if (!launchByLevelAndProblem.has(key)) {
      launchByLevelAndProblem.set(key, launch);
    }
  }

  return baseLevels.map((level) => {
    const saved = progressByLevelId.get(level.id);
    const isCurrent = level.levelNumber === params.currentLevel;
    const isCompleted = saved?.status === LevelStatus.COMPLETED;
    const isExplicitlyUnlocked =
      saved?.status === LevelStatus.UNLOCKED ||
      saved?.status === LevelStatus.IN_PROGRESS ||
      saved?.status === LevelStatus.CURRENT;
    const isUnlocked =
      isCompleted || isExplicitlyUnlocked || level.levelNumber <= params.currentLevel;

    const problems: Problem[] = level.problems.map((problem) => {
      const completionRecord = completionByProblemId.get(problem.id);
      const problemCompleted = isCompleted || Boolean(completionRecord);
      const activeLaunch = launchByLevelAndProblem.get(`${level.id}:${problem.id}`);

      let slotState: ProblemSlotState = ProblemSlotState.LOCKED;
      let challengeState: ProblemChallengeState = ProblemChallengeState.NOT_STARTED;

      if (problemCompleted) {
        slotState = ProblemSlotState.COMPLETED;
        const isUserConfirmed =
          completionRecord?.verificationMethod === VerificationMethod.LEETCODE_USER_CONFIRMATION ||
          completionRecord?.verificationStatus === CompletionVerificationStatus.USER_CONFIRMED;
        challengeState = isUserConfirmed
          ? ProblemChallengeState.USER_CONFIRMED
          : ProblemChallengeState.PLATFORM_VERIFIED;
      } else if (isUnlocked) {
        slotState = ProblemSlotState.AVAILABLE;
        challengeState = activeLaunch
          ? ProblemChallengeState.CHALLENGE_ACTIVE
          : ProblemChallengeState.NOT_STARTED;
      }

      return {
        ...problem,
        isCompleted: problemCompleted,
        slotState,
        challengeState,
        verificationMethod: completionRecord?.verificationMethod ?? null,
        verificationStatus: completionRecord?.verificationStatus ?? null,
        activeLaunchId: activeLaunch?.id ?? null,
        activeLaunchExpiresAt: activeLaunch?.expiresAt ?? null,
      };
    });

    const completedProblemCount = problems.filter((p) => p.isCompleted).length;

    let status: LevelStatus = LevelStatus.LOCKED;
    if (isCompleted) {
      status = LevelStatus.COMPLETED;
    } else if (completedProblemCount > 0) {
      status = LevelStatus.IN_PROGRESS;
    } else if (isCurrent) {
      status = LevelStatus.CURRENT;
    } else if (isUnlocked) {
      status = LevelStatus.UNLOCKED;
    }

    const computedStars = computeStarsForCompletionCount(completedProblemCount);
    const stars = saved
      ? saved.stars > 0 || completedProblemCount === 0
        ? saved.stars
        : computedStars
      : completedProblemCount > 0
        ? computedStars
        : 0;

    return {
      ...level,
      status,
      isCurrent,
      stars,
      completedProblemCount,
      problems,
    };
  });
}

export function getRankTitleForLevel(levelNumber: number): string {
  if (levelNumber >= 81) return 'Grandmaster Strategist';
  if (levelNumber >= 61) return 'Citadel Navigator';
  if (levelNumber >= 41) return 'Lexical Ranger';
  if (levelNumber >= 21) return 'Ridge Climber';
  return 'Valley Explorer';
}

export function createInitialDemoProgression(): DemoProgressionState {
  const completedProblemIdsByLevel: Record<number, string[]> = {};
  const starsByLevel: Record<number, number> = {
    1: 3,
    2: 3,
    3: 2,
    4: 3,
    5: 3,
  };

  for (let lv = 1; lv <= 5; lv += 1) {
    const canonicalLevel = CANONICAL_CATALOG.levels[lv - 1];
    if (canonicalLevel) {
      completedProblemIdsByLevel[lv] = canonicalLevel.problems.map((p) => p.id);
    }
  }

  return {
    user: {
      id: 'demo-user-01',
      username: 'algo_voyager',
      displayName: 'Alex Rivera',
      avatar: 'compass-fox',
      totalXP: 1100,
      currentLevel: 6,
      completedLevels: 5,
      streakDays: 6,
      rankTitle: getRankTitleForLevel(6),
    },
    currentLevel: 6,
    completedLevelNumbers: [1, 2, 3, 4, 5],
    starsByLevel,
    completedProblemIdsByLevel,
    isDemoMode: true,
  };
}

export function calculateEarnedStars(solvedCount: number): number {
  if (solvedCount >= PROBLEMS_PER_LEVEL) return 3;
  if (solvedCount >= 4) return 2;
  if (solvedCount >= 2) return 1;
  return 0;
}

export function deriveLevelsWithProgression(
  progression: DemoProgressionState,
  baseLevels: readonly Level[] = CANONICAL_CATALOG.levels,
): Level[] {
  const completedSet = new Set(progression.completedLevelNumbers);

  return baseLevels.map((level) => {
    const isCompleted = completedSet.has(level.levelNumber);
    const isCurrent = level.levelNumber === progression.currentLevel;
    const isUnlocked = isCompleted || level.levelNumber <= progression.currentLevel;
    const solvedProblemIds = new Set(
      progression.completedProblemIdsByLevel[level.levelNumber] ?? [],
    );

    const problems: Problem[] = level.problems.map((problem) => {
      const problemCompleted = isCompleted || solvedProblemIds.has(problem.id);
      let slotState: ProblemSlotState = ProblemSlotState.LOCKED;
      if (problemCompleted) {
        slotState = ProblemSlotState.COMPLETED;
      } else if (isUnlocked) {
        slotState = ProblemSlotState.AVAILABLE;
      }

      return {
        ...problem,
        isCompleted: problemCompleted,
        slotState,
      };
    });

    const completedProblemCount = problems.filter((p) => p.isCompleted).length;

    let status: LevelStatus = LevelStatus.LOCKED;
    if (isCompleted) {
      status = LevelStatus.COMPLETED;
    } else if (completedProblemCount > 0) {
      status = LevelStatus.IN_PROGRESS;
    } else if (isCurrent) {
      status = LevelStatus.CURRENT;
    } else if (isUnlocked) {
      status = LevelStatus.UNLOCKED;
    }

    const stars = isCompleted
      ? (progression.starsByLevel[level.levelNumber] ?? 3)
      : calculateEarnedStars(completedProblemCount);

    return {
      ...level,
      status,
      isCurrent,
      stars,
      completedProblemCount,
      problems,
    };
  });
}

export function computeWorldProgress(world: World, levels: readonly Level[]): WorldProgressSummary {
  const worldLevels = levels.filter((lv) => lv.worldId === world.id);
  const completedCount = worldLevels.filter((lv) => lv.status === LevelStatus.COMPLETED).length;
  const totalCount = worldLevels.length;
  const earnedStars = worldLevels.reduce((acc, lv) => acc + lv.stars, 0);
  const maxStars = totalCount * 3;
  const isUnlocked = worldLevels.some((lv) => lv.status !== LevelStatus.LOCKED);
  const isCompleted = totalCount > 0 && completedCount === totalCount;

  return {
    worldId: world.id,
    completedCount,
    totalCount,
    earnedStars,
    maxStars,
    isUnlocked,
    isCompleted,
  };
}

export function computeAllWorldProgress(
  levels: readonly Level[],
  worlds: readonly World[] = CANONICAL_WORLDS,
): WorldProgressSummary[] {
  return worlds.map((world) => computeWorldProgress(world, levels));
}

export function simulateSolveProblem(
  progression: DemoProgressionState,
  levelNumber: number,
  problemId: string,
  baseLevels: readonly Level[] = CANONICAL_CATALOG.levels,
): DemoProgressionState {
  if (levelNumber > progression.currentLevel) {
    return progression;
  }

  const targetLevel = baseLevels.find((lv) => lv.levelNumber === levelNumber);
  if (!targetLevel) {
    return progression;
  }

  const problemExists = targetLevel.problems.some((p) => p.id === problemId);
  if (!problemExists) {
    return progression;
  }

  const existingSolved = new Set(progression.completedProblemIdsByLevel[levelNumber] ?? []);
  if (existingSolved.has(problemId)) {
    return progression;
  }

  existingSolved.add(problemId);
  const nextSolvedList = Array.from(existingSolved);
  const updatedByLevel = {
    ...progression.completedProblemIdsByLevel,
    [levelNumber]: nextSolvedList,
  };

  const levelJustFinished = nextSolvedList.length >= PROBLEMS_PER_LEVEL;
  const alreadyCompleted = progression.completedLevelNumbers.includes(levelNumber);

  if (levelJustFinished && !alreadyCompleted) {
    return finalizeDemoLevelCompletion(
      {
        ...progression,
        completedProblemIdsByLevel: updatedByLevel,
      },
      levelNumber,
      3,
      targetLevel.xpReward ?? 200,
    );
  }

  return {
    ...progression,
    completedProblemIdsByLevel: updatedByLevel,
    user: {
      ...progression.user,
      totalXP: progression.user.totalXP + 35,
    },
  };
}

export function simulateCompleteLevel(
  progression: DemoProgressionState,
  levelNumber: number,
  stars: 1 | 2 | 3 = 3,
  baseLevels: readonly Level[] = CANONICAL_CATALOG.levels,
): DemoProgressionState {
  if (levelNumber > progression.currentLevel) {
    return progression;
  }

  const targetLevel = baseLevels.find((lv) => lv.levelNumber === levelNumber);
  if (!targetLevel) {
    return progression;
  }

  const allProblemIds = targetLevel.problems.map((p) => p.id);
  const updatedByLevel = {
    ...progression.completedProblemIdsByLevel,
    [levelNumber]: allProblemIds,
  };

  return finalizeDemoLevelCompletion(
    {
      ...progression,
      completedProblemIdsByLevel: updatedByLevel,
    },
    levelNumber,
    stars,
    targetLevel.xpReward ?? 200,
  );
}

function finalizeDemoLevelCompletion(
  progression: DemoProgressionState,
  levelNumber: number,
  stars: 1 | 2 | 3,
  xpReward: number,
): DemoProgressionState {
  const completedSet = new Set(progression.completedLevelNumbers);
  const wasAlreadyCompleted = completedSet.has(levelNumber);
  completedSet.add(levelNumber);

  const nextCompleted = Array.from(completedSet).sort((a, b) => a - b);
  const prevStars = progression.starsByLevel[levelNumber] ?? 0;
  const bestStars = Math.max(prevStars, stars);

  const nextCurrentLevel =
    levelNumber >= progression.currentLevel
      ? Math.min(TOTAL_LEVELS, levelNumber + 1)
      : progression.currentLevel;

  const xpGain = wasAlreadyCompleted ? 0 : xpReward;
  const nextXP = progression.user.totalXP + xpGain;

  return {
    ...progression,
    currentLevel: nextCurrentLevel,
    completedLevelNumbers: nextCompleted,
    starsByLevel: {
      ...progression.starsByLevel,
      [levelNumber]: bestStars,
    },
    user: {
      ...progression.user,
      totalXP: nextXP,
      currentLevel: nextCurrentLevel,
      completedLevels: nextCompleted.length,
      rankTitle: getRankTitleForLevel(nextCurrentLevel),
    },
  };
}
