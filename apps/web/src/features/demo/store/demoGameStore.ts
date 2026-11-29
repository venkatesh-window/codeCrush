import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  createInitialDemoProgression,
  simulateCompleteLevel,
  simulateSolveProblem,
  type DemoProgressionState,
} from '@codecrush/shared';

/**
 * PHASE 1 LOCAL DEMO PROGRESSION STORE
 *
 * Strictly isolated from future Phase 2 backend authentication & submission verification.
 * Persists local simulation state in browser localStorage only.
 */
interface DemoGameStoreState {
  progression: DemoProgressionState;
  selectedLevelNumber: number | null;
  lastUnlockedLevelNumber: number | null;
  openLevelModal: (levelNumber: number) => void;
  closeLevelModal: () => void;
  solveProblemDemo: (levelNumber: number, problemId: string) => void;
  completeLevelDemo: (levelNumber: number, stars?: 1 | 2 | 3) => void;
  updateDemoProfile: (patch: { displayName?: string; username?: string; avatar?: string }) => void;
  resetDemoProgression: () => void;
  clearLastUnlockedBanner: () => void;
}

export const useDemoGameStore = create<DemoGameStoreState>()(
  persist(
    (set) => ({
      progression: createInitialDemoProgression(),
      selectedLevelNumber: null,
      lastUnlockedLevelNumber: null,

      openLevelModal: (levelNumber) => set({ selectedLevelNumber: levelNumber }),

      closeLevelModal: () => set({ selectedLevelNumber: null }),

      solveProblemDemo: (levelNumber, problemId) =>
        set((state) => {
          const prevCurrent = state.progression.currentLevel;
          const nextProgression = simulateSolveProblem(state.progression, levelNumber, problemId);
          return {
            progression: nextProgression,
            lastUnlockedLevelNumber:
              nextProgression.currentLevel > prevCurrent
                ? nextProgression.currentLevel
                : state.lastUnlockedLevelNumber,
          };
        }),

      completeLevelDemo: (levelNumber, stars = 3) =>
        set((state) => {
          const prevCurrent = state.progression.currentLevel;
          const nextProgression = simulateCompleteLevel(state.progression, levelNumber, stars);
          return {
            progression: nextProgression,
            lastUnlockedLevelNumber:
              nextProgression.currentLevel > prevCurrent
                ? nextProgression.currentLevel
                : state.lastUnlockedLevelNumber,
          };
        }),

      updateDemoProfile: (patch) =>
        set((state) => ({
          progression: {
            ...state.progression,
            user: {
              ...state.progression.user,
              ...(patch.displayName !== undefined ? { displayName: patch.displayName } : {}),
              ...(patch.username !== undefined ? { username: patch.username } : {}),
              ...(patch.avatar !== undefined ? { avatar: patch.avatar } : {}),
            },
          },
        })),

      resetDemoProgression: () =>
        set({
          progression: createInitialDemoProgression(),
          selectedLevelNumber: null,
          lastUnlockedLevelNumber: null,
        }),

      clearLastUnlockedBanner: () => set({ lastUnlockedLevelNumber: null }),
    }),
    {
      name: 'codecrush-demo-progression-v1',
      partialize: (state) => ({
        progression: state.progression,
      }),
    },
  ),
);
