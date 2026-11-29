import { describe, expect, it } from 'vitest';
import { CANONICAL_CATALOG } from '../catalog/levels';
import { CANONICAL_WORLDS, PROBLEMS_PER_LEVEL, TOTAL_LEVELS } from '../catalog/worlds';
import {
  CompletionVerificationStatus,
  LevelStatus,
  ProblemChallengeState,
  ProblemSlotState,
  VerificationMethod,
} from '../enums';
import { evaluatePasswordStrength } from '../auth/passwordStrength';
import { RegisterSchema } from '../schemas';
import {
  computeAllWorldProgress,
  createInitialDemoProgression,
  deriveAuthenticatedLevels,
  deriveLevelsWithProgression,
  simulateCompleteLevel,
  simulateSolveProblem,
} from './engine';

describe('Canonical catalog & demo progression engine', () => {
  it('provides 5 themed worlds and 100 levels with 6 problems each', () => {
    expect(CANONICAL_WORLDS).toHaveLength(5);
    expect(CANONICAL_CATALOG.levels).toHaveLength(TOTAL_LEVELS);
    for (const level of CANONICAL_CATALOG.levels) {
      expect(level.problems).toHaveLength(PROBLEMS_PER_LEVEL);
    }
  });

  it('starts demo user with levels 1-5 completed, level 6 current, and 7-100 locked', () => {
    const initial = createInitialDemoProgression();
    const levels = deriveLevelsWithProgression(initial);

    expect(initial.user.currentLevel).toBe(6);
    expect(initial.user.completedLevels).toBe(5);

    for (let i = 0; i < 5; i += 1) {
      expect(levels[i]?.status).toBe(LevelStatus.COMPLETED);
      expect(levels[i]?.stars).toBeGreaterThanOrEqual(2);
      expect(levels[i]?.problems.every((p) => p.slotState === ProblemSlotState.COMPLETED)).toBe(
        true,
      );
    }

    expect(levels[5]?.levelNumber).toBe(6);
    expect(levels[5]?.status).toBe(LevelStatus.CURRENT);
    expect(levels[5]?.isCurrent).toBe(true);
    expect(levels[5]?.problems.every((p) => p.slotState === ProblemSlotState.AVAILABLE)).toBe(true);

    for (let i = 6; i < TOTAL_LEVELS; i += 1) {
      expect(levels[i]?.status).toBe(LevelStatus.LOCKED);
      expect(levels[i]?.problems.every((p) => p.slotState === ProblemSlotState.LOCKED)).toBe(true);
    }
  });

  it('transitions current level to IN_PROGRESS when solving partial problems and unlocks level 7 on 6th solve', () => {
    let state = createInitialDemoProgression();
    const lv6 = CANONICAL_CATALOG.levels[5]!;

    state = simulateSolveProblem(state, 6, lv6.problems[0]!.id);
    let levels = deriveLevelsWithProgression(state);
    expect(levels[5]?.status).toBe(LevelStatus.IN_PROGRESS);
    expect(levels[5]?.isCurrent).toBe(true);
    expect(levels[5]?.completedProblemCount).toBe(1);

    for (let idx = 1; idx < 6; idx += 1) {
      state = simulateSolveProblem(state, 6, lv6.problems[idx]!.id);
    }

    levels = deriveLevelsWithProgression(state);
    expect(levels[5]?.status).toBe(LevelStatus.COMPLETED);
    expect(levels[5]?.stars).toBe(3);
    expect(levels[6]?.status).toBe(LevelStatus.CURRENT);
    expect(state.user.currentLevel).toBe(7);
    expect(state.user.completedLevels).toBe(6);
  });

  it('does not allow solving or completing a locked level', () => {
    const initial = createInitialDemoProgression();
    const lockedLv10 = CANONICAL_CATALOG.levels[9]!;

    const afterSolve = simulateSolveProblem(initial, 10, lockedLv10.problems[0]!.id);
    const afterComplete = simulateCompleteLevel(initial, 10);

    expect(afterSolve).toEqual(initial);
    expect(afterComplete).toEqual(initial);
  });

  it('computes accurate world summaries across all 5 worlds', () => {
    const initial = createInitialDemoProgression();
    const levels = deriveLevelsWithProgression(initial);
    const summaries = computeAllWorldProgress(levels);

    expect(summaries[0]?.completedCount).toBe(5);
    expect(summaries[0]?.isUnlocked).toBe(true);
    expect(summaries[1]?.isUnlocked).toBe(false);
    expect(summaries[4]?.totalCount).toBe(20);
  });

  it('starts authenticated new user at Level 1 unlocked/current and Levels 2-100 locked', () => {
    const levels = deriveAuthenticatedLevels({
      currentLevel: 1,
      levelProgress: [{ levelId: 'level-1', status: LevelStatus.CURRENT, stars: 0 }],
      completedProblemIds: [],
    });

    expect(levels[0]?.status).toBe(LevelStatus.CURRENT);
    expect(levels[0]?.isCurrent).toBe(true);
    expect(levels[0]?.problems.every((p) => p.slotState === ProblemSlotState.AVAILABLE)).toBe(true);

    for (let i = 1; i < TOTAL_LEVELS; i += 1) {
      expect(levels[i]?.status).toBe(LevelStatus.LOCKED);
      expect(levels[i]?.problems.every((p) => p.slotState === ProblemSlotState.LOCKED)).toBe(true);
    }
  });

  it('validates strong passwords and registration schemas accurately', () => {
    expect(evaluatePasswordStrength('weak').isAcceptable).toBe(false);
    expect(evaluatePasswordStrength('StrongPass1!').isAcceptable).toBe(true);
    expect(evaluatePasswordStrength('StrongPass1!').score).toBe(4);

    const badMatch = RegisterSchema.safeParse({
      username: 'hero_01',
      email: 'hero@example.com',
      password: 'Password1',
      confirmPassword: 'Password2',
    });
    expect(badMatch.success).toBe(false);
  });

  it('derives Phase 5 & Phase 6 challenge states, excludes rejected completions, and computes partial stars without unlocking Level 2', () => {
    const lv1 = CANONICAL_CATALOG.levels[0]!;
    const cfProb = lv1.problems[0]!;
    const lcProb = lv1.problems[1]!;
    const activeProb = lv1.problems[2]!;
    const rejectedProb = lv1.problems[3]!;

    const levels = deriveAuthenticatedLevels({
      currentLevel: 1,
      levelProgress: [{ levelId: lv1.id, status: LevelStatus.CURRENT, stars: 0 }],
      completedProblemIds: [],
      completionRecords: [
        {
          problemId: cfProb.id,
          verificationMethod: VerificationMethod.CODEFORCES_API,
          verificationStatus: CompletionVerificationStatus.PLATFORM_VERIFIED,
        },
        {
          problemId: lcProb.id,
          verificationMethod: VerificationMethod.LEETCODE_USER_CONFIRMATION,
          verificationStatus: CompletionVerificationStatus.USER_CONFIRMED,
        },
        {
          problemId: rejectedProb.id,
          verificationMethod: VerificationMethod.LEETCODE_USER_CONFIRMATION,
          verificationStatus: CompletionVerificationStatus.REJECTED,
        },
      ],
      activeLaunches: [
        {
          id: 'launch-active-1',
          problemId: activeProb.id,
          levelId: lv1.id,
          expiresAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    });

    const outLv1 = levels[0]!;
    expect(outLv1.completedProblemCount).toBe(2);
    expect(outLv1.stars).toBe(1);
    expect(outLv1.status).toBe(LevelStatus.IN_PROGRESS);
    expect(levels[1]?.status).toBe(LevelStatus.LOCKED);
    expect(outLv1.problems[0]?.challengeState).toBe(ProblemChallengeState.PLATFORM_VERIFIED);
    expect(outLv1.problems[1]?.challengeState).toBe(ProblemChallengeState.USER_CONFIRMED);
    expect(outLv1.problems[2]?.challengeState).toBe(ProblemChallengeState.CHALLENGE_ACTIVE);
    expect(outLv1.problems[2]?.activeLaunchId).toBe('launch-active-1');
    expect(outLv1.problems[3]?.challengeState).toBe(ProblemChallengeState.NOT_STARTED);
    expect(outLv1.problems[3]?.slotState).toBe(ProblemSlotState.AVAILABLE);
  });
});
