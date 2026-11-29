import { Difficulty } from '../enums';
import type { LevelAdvisoryWarning } from '../types';

export interface LevelWarningSlotInput {
  slotOrder: number;
  problem: {
    id: string;
    title: string;
    difficulty: Difficulty;
    isActive: boolean;
    topics: Array<{ name: string; slug: string }>;
  };
}

const DIFFICULTY_RANK: Record<Difficulty, number> = {
  [Difficulty.EASY]: 1,
  [Difficulty.MEDIUM]: 2,
  [Difficulty.HARD]: 3,
};

export function analyzeLevelSlotWarnings(
  slots: readonly LevelWarningSlotInput[],
  otherLevelNumbersByProblemId?: ReadonlyMap<string, readonly number[]>,
): LevelAdvisoryWarning[] {
  const ordered = [...slots].sort((a, b) => a.slotOrder - b.slotOrder);
  const warnings: LevelAdvisoryWarning[] = [];

  for (const slot of ordered) {
    if (!slot.problem.isActive) {
      warnings.push({
        code: 'INACTIVE_PROBLEM',
        severity: 'warning',
        message: `Slot ${slot.slotOrder} ("${slot.problem.title}") references an archived problem.`,
        problemId: slot.problem.id,
        slotOrder: slot.slotOrder,
      });
    }

    const reusedIn = otherLevelNumbersByProblemId?.get(slot.problem.id) ?? [];
    if (reusedIn.length > 0) {
      warnings.push({
        code: 'CROSS_LEVEL_REUSE',
        severity: 'warning',
        message: `Slot ${slot.slotOrder} ("${slot.problem.title}") is also assigned to level ${reusedIn.join(', ')}.`,
        problemId: slot.problem.id,
        slotOrder: slot.slotOrder,
        relatedLevelNumbers: [...reusedIn],
      });
    }
  }

  for (let i = 1; i < ordered.length; i += 1) {
    const prev = ordered[i - 1]!;
    const curr = ordered[i]!;
    if (DIFFICULTY_RANK[curr.problem.difficulty] - DIFFICULTY_RANK[prev.problem.difficulty] >= 2) {
      warnings.push({
        code: 'DIFFICULTY_SPIKE',
        severity: 'warning',
        message: `Sharp difficulty jump between Slot ${prev.slotOrder} (${prev.problem.difficulty}) and Slot ${curr.slotOrder} (${curr.problem.difficulty}).`,
        problemId: curr.problem.id,
        slotOrder: curr.slotOrder,
      });
    }
  }

  if (ordered.length > 0) {
    const distinctTopicSlugs = new Set<string>();
    for (const slot of ordered) {
      for (const topic of slot.problem.topics) {
        distinctTopicSlugs.add(topic.slug);
      }
    }
    if (distinctTopicSlugs.size === 0) {
      warnings.push({
        code: 'LOW_TOPIC_DIVERSITY',
        severity: 'warning',
        message: 'None of the assigned problems have normalized topic tags yet.',
      });
    } else if (ordered.length >= 4 && distinctTopicSlugs.size === 1) {
      warnings.push({
        code: 'LOW_TOPIC_DIVERSITY',
        severity: 'warning',
        message: 'All assigned problems share a single topic; consider mixing related skills.',
      });
    }
  }

  return warnings;
}
