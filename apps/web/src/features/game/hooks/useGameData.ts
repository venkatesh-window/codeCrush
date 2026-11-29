import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CANONICAL_CATALOG,
  CANONICAL_WORLDS,
  computeAllWorldProgress,
  deriveLevelsWithProgression,
} from '@codecrush/shared';
import { fetchBackendHealth } from '@/lib/api';
import { useProgressionQuery } from '@/features/auth/hooks/useAuth';
import { useDemoGameStore } from '@/features/demo/store/demoGameStore';

export function useBackendHealthQuery() {
  return useQuery({
    queryKey: ['backend-health'],
    queryFn: ({ signal }) => fetchBackendHealth(signal),
    retry: 1,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

/**
 * Isolated Phase 1 Demo Sandbox hook.
 */
export function useGameAdventureData() {
  const progression = useDemoGameStore((state) => state.progression);
  const selectedLevelNumber = useDemoGameStore((state) => state.selectedLevelNumber);
  const [isHydratingMap, setIsHydratingMap] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsHydratingMap(false);
    }, 180);
    return () => window.clearTimeout(timer);
  }, []);

  const levels = useMemo(
    () => deriveLevelsWithProgression(progression, CANONICAL_CATALOG.levels),
    [progression],
  );

  const worldSummaries = useMemo(() => computeAllWorldProgress(levels, CANONICAL_WORLDS), [levels]);

  const selectedLevel = useMemo(
    () => levels.find((lv) => lv.levelNumber === selectedLevelNumber) ?? null,
    [levels, selectedLevelNumber],
  );

  const totalStarsEarned = useMemo(
    () => levels.reduce((sum, level) => sum + level.stars, 0),
    [levels],
  );

  return {
    isHydratingMap,
    user: progression.user,
    worlds: CANONICAL_WORLDS,
    levels,
    worldSummaries,
    selectedLevel,
    totalStarsEarned,
    maxTotalStars: levels.length * 3,
    isDemoMode: progression.isDemoMode,
  };
}

/**
 * Phase 2 Authenticated Account Progression hook backed by PostgreSQL API.
 */
export function useAuthenticatedAdventureData(selectedLevelNumber: number | null) {
  const query = useProgressionQuery();

  const selectedLevel = useMemo(() => {
    if (!query.data || !selectedLevelNumber) return null;
    return query.data.levels.find((lv) => lv.levelNumber === selectedLevelNumber) ?? null;
  }, [query.data, selectedLevelNumber]);

  return {
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    user: query.data?.user ?? null,
    worlds: query.data?.worlds ?? CANONICAL_WORLDS,
    levels: query.data?.levels ?? [],
    worldSummaries: query.data?.worldSummaries ?? [],
    selectedLevel,
    totalStarsEarned: query.data?.totalStarsEarned ?? 0,
    maxTotalStars: query.data?.maxTotalStars ?? 300,
    xpSummary: query.data?.xpSummary ?? null,
    streakSummary: query.data?.streakSummary ?? null,
    dailyGoal: query.data?.dailyGoal ?? null,
    pendingCelebrations: query.data?.pendingCelebrations ?? [],
  };
}
