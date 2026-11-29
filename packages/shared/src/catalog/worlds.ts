import { WorldTheme } from '../enums';
import type { World } from '../types';

export const TOTAL_WORLDS = 5;
export const LEVELS_PER_WORLD = 20;
export const TOTAL_LEVELS = TOTAL_WORLDS * LEVELS_PER_WORLD;
export const PROBLEMS_PER_LEVEL = 6;

export const CANONICAL_WORLDS: readonly World[] = [
  {
    id: 'world-1',
    name: 'Beginner Valley',
    subtitle: 'Foundations & Simulation',
    description:
      'Sunlit meadows where you master control flow, basic math, hashing, and warm-up problem solving.',
    theme: WorldTheme.VALLEY,
    startLevel: 1,
    endLevel: 20,
    badgeLabel: 'Meadowlands',
  },
  {
    id: 'world-2',
    name: 'Array Mountains',
    subtitle: 'Pointers, Windows & Binary Search',
    description:
      'Crisp alpine ridges forged from prefix sums, two pointers, sliding windows, and monotonic stacks.',
    theme: WorldTheme.MOUNTAINS,
    startLevel: 21,
    endLevel: 40,
    badgeLabel: 'Highland Peaks',
  },
  {
    id: 'world-3',
    name: 'String Forest',
    subtitle: 'Tries, Hashing & Pattern Matching',
    description:
      'Bioluminescent woodlands woven with palindromes, KMP automata, suffix tries, and lexical puzzles.',
    theme: WorldTheme.FOREST,
    startLevel: 41,
    endLevel: 60,
    badgeLabel: 'Lantern Canopy',
  },
  {
    id: 'world-4',
    name: 'Graph Kingdom',
    subtitle: 'Traversals, Flows & Shortest Paths',
    description:
      'Royal stone citadels linked by BFS bridges, Dijkstra highways, topological gates, and union-find.',
    theme: WorldTheme.KINGDOM,
    startLevel: 61,
    endLevel: 80,
    badgeLabel: 'Royal Citadel',
  },
  {
    id: 'world-5',
    name: 'Dynamic Programming Castle',
    subtitle: 'States, Transitions & Optimization',
    description:
      'Astral fortress at the summit featuring knapsack vaults, bitmask chambers, and tree DP spires.',
    theme: WorldTheme.CASTLE,
    startLevel: 81,
    endLevel: 100,
    badgeLabel: 'Grand Summit',
  },
] as const;
