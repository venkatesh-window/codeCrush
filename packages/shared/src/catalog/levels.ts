import { Difficulty, LevelStatus, Platform, ProblemSlotState } from '../enums';
import type { Level, Problem } from '../types';
import { CANONICAL_WORLDS, LEVELS_PER_WORLD, PROBLEMS_PER_LEVEL, TOTAL_LEVELS } from './worlds';

interface CuratedSeedProblem {
  title: string;
  platform: Platform;
  externalProblemId: string;
  difficulty: Difficulty;
  externalUrl: string;
  tags: string[];
}

const WORLD_STAGE_TITLES: Record<string, readonly string[]> = {
  'world-1': [
    'Pebble Crossing',
    'Arithmetic Brook',
    'Hash Map Crossing',
    'Looping Lanterns',
    'Parity Pasture',
    'Set Stones',
    'Digit Forge',
    'Greedy Clover',
    'Counting Mill',
    'Valley Gate Trial',
    'Sorting Steppes',
    'Interval Orchard',
    'Frequency Barn',
    'Bitwise Breeze',
    'Matrix Clearing',
    'Recursion Pond',
    'Simulation Trail',
    'Prime Creek',
    'Stack Outpost',
    'Valley Boss Citadel',
  ],
  'world-2': [
    'Basecamp Arrays',
    'Two Pointer Pass',
    'Sliding Ridge',
    'Prefix Cliff',
    'Binary Ascent',
    'Rotated Glacier',
    'Monotonic Ledge',
    'Subarray Canyon',
    'Cyclic Summit',
    'Mountain Gate Trial',
    'Partition Crag',
    'Merge Valley',
    'Peak Finder',
    'Deque Avalanche',
    'Difference Slope',
    'Order Statistic',
    'Sparse Table Spire',
    'Sweep Line Bridge',
    'Median Overlook',
    'Mountain Boss Peak',
  ],
  'world-3': [
    'Token Thicket',
    'Anagram Glade',
    'Palindrome Brook',
    'Sliding Charset',
    'Prefix Trie Grove',
    'Rolling Hash Hollow',
    'Z-Function Canopy',
    'KMP Clearing',
    'Lexicographic Trail',
    'Forest Gate Trial',
    'Bracket Bough',
    'Suffix Timber',
    'Edit Distance Vine',
    'Aho-Corasick Den',
    'Wildcard Mist',
    'Run-Length Bark',
    'Periodicity Path',
    'Subsequence Moss',
    'Automaton Shrine',
    'Forest Boss Sanctum',
  ],
  'world-4': [
    'Adjacency Bastion',
    'Breadth-First Moat',
    'Depth-First Keep',
    'Connected Courtyards',
    'Bipartite Gallery',
    'Cycle Watchtower',
    'Topological Arch',
    'Union-Find Guild',
    'Shortest Road',
    'Kingdom Gate Trial',
    'Bellman Drawbridge',
    'Spanning Aqueduct',
    'Bridge and Articulation',
    'Eulerian Promenade',
    'Strongly Connected',
    'Zero-One Courtyard',
    'Tree Ancestor Hall',
    'Network Flow Vault',
    'Bipartite Matching',
    'Kingdom Boss Crown',
  ],
  'world-5': [
    'Memoization Foyer',
    'Climbing Stairwell',
    'Grid Path Vault',
    'Coin Change Mint',
    'Knapsack Armory',
    'Subsequence Spire',
    'Partition Chamber',
    'Interval Belfry',
    'State Machine Hall',
    'Castle Gate Trial',
    'Bitmask Observatory',
    'Digit DP Crypt',
    'Tree DP Nave',
    'Probability Tower',
    'Game Theory Throne',
    'Broken Profile Bridge',
    'Monotonic Queue Loft',
    'Convex Hull Rampart',
    'Divide Conquer Spire',
    'Grand Crown Finale',
  ],
};

const CURATED_EARLY_PROBLEMS: Record<number, readonly CuratedSeedProblem[]> = {
  1: [
    {
      title: 'Two Sum',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-1',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/two-sum/',
      tags: ['Array', 'Hash Table'],
    },
    {
      title: 'Watermelon',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-4A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/4/A',
      tags: ['Math', 'Brute Force'],
    },
    {
      title: 'Palindrome Number',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-9',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/palindrome-number/',
      tags: ['Math'],
    },
    {
      title: 'Way Too Long Words',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-71A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/71/A',
      tags: ['Strings'],
    },
    {
      title: 'Fizz Buzz',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-412',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/fizz-buzz/',
      tags: ['Math', 'Simulation'],
    },
    {
      title: 'Team',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-231A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/231/A',
      tags: ['Greedy', 'Implementation'],
    },
  ],
  2: [
    {
      title: 'Running Sum of 1d Array',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-1480',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/running-sum-of-1d-array/',
      tags: ['Array', 'Prefix Sum'],
    },
    {
      title: 'Bit++',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-282A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/282/A',
      tags: ['Implementation'],
    },
    {
      title: 'Plus One',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-66',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/plus-one/',
      tags: ['Array', 'Math'],
    },
    {
      title: 'Next Round',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-158A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/158/A',
      tags: ['Implementation'],
    },
    {
      title: 'Richest Customer Wealth',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-1672',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/richest-customer-wealth/',
      tags: ['Matrix'],
    },
    {
      title: 'Domino Piling',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-50A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/50/A',
      tags: ['Math', 'Greedy'],
    },
  ],
  3: [
    {
      title: 'Contains Duplicate',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-217',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/contains-duplicate/',
      tags: ['Array', 'Hash Table'],
    },
    {
      title: 'Boy or Girl',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-236A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/236/A',
      tags: ['Strings', 'Hash Set'],
    },
    {
      title: 'Valid Anagram',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-242',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/valid-anagram/',
      tags: ['Hash Table', 'Sorting'],
    },
    {
      title: 'Pangram',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-520A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/520/A',
      tags: ['Strings', 'Implementation'],
    },
    {
      title: 'Intersection of Two Arrays',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-349',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/intersection-of-two-arrays/',
      tags: ['Hash Set'],
    },
    {
      title: 'Anton and Letters',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-443A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/443/A',
      tags: ['Set', 'Strings'],
    },
  ],
  4: [
    {
      title: 'Best Time to Buy and Sell Stock',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-121',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/best-time-to-buy-and-sell-stock/',
      tags: ['Array', 'Greedy'],
    },
    {
      title: 'Beautiful Matrix',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-263A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/263/A',
      tags: ['Implementation'],
    },
    {
      title: 'Maximum Subarray',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-53',
      difficulty: Difficulty.MEDIUM,
      externalUrl: 'https://leetcode.com/problems/maximum-subarray/',
      tags: ['Array', 'Kadane'],
    },
    {
      title: 'Petya and Strings',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-112A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/112/A',
      tags: ['Strings'],
    },
    {
      title: 'Single Number',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-136',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/single-number/',
      tags: ['Bit Manipulation'],
    },
    {
      title: 'Helpful Maths',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-339A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/339/A',
      tags: ['Sorting', 'Greedy'],
    },
  ],
  5: [
    {
      title: 'Move Zeroes',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-283',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/move-zeroes/',
      tags: ['Two Pointers'],
    },
    {
      title: 'Bear and Big Brother',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-791A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/791/A',
      tags: ['Implementation'],
    },
    {
      title: 'Majority Element',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-169',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/majority-element/',
      tags: ['Array', 'Counting'],
    },
    {
      title: 'Stones on the Table',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-266A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/266/A',
      tags: ['Strings'],
    },
    {
      title: 'Merge Sorted Array',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-88',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/merge-sorted-array/',
      tags: ['Two Pointers', 'Sorting'],
    },
    {
      title: 'Soldier and Bananas',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-546A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/546/A',
      tags: ['Math'],
    },
  ],
  6: [
    {
      title: 'Valid Parentheses',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-20',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/valid-parentheses/',
      tags: ['Stack', 'Strings'],
    },
    {
      title: 'Elephant',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-617A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/617/A',
      tags: ['Math'],
    },
    {
      title: 'Group Anagrams',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-49',
      difficulty: Difficulty.MEDIUM,
      externalUrl: 'https://leetcode.com/problems/group-anagrams/',
      tags: ['Hash Table', 'Strings'],
    },
    {
      title: 'Tram',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-116A',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://codeforces.com/problemset/problem/116/A',
      tags: ['Implementation'],
    },
    {
      title: 'Missing Number',
      platform: Platform.LEETCODE,
      externalProblemId: 'LC-268',
      difficulty: Difficulty.EASY,
      externalUrl: 'https://leetcode.com/problems/missing-number/',
      tags: ['Bit Manipulation', 'Math'],
    },
    {
      title: 'Registration System',
      platform: Platform.CODEFORCES,
      externalProblemId: 'CF-4C',
      difficulty: Difficulty.MEDIUM,
      externalUrl: 'https://codeforces.com/problemset/problem/4/C',
      tags: ['Hashing', 'Implementation'],
    },
  ],
};

const SLOT_PATTERNS = [
  'Warmup',
  'Core Drill',
  'Pattern Twist',
  'Speed Trial',
  'Edge-Case Check',
  'Boss Challenge',
] as const;

function resolveLevelDifficulty(levelNumber: number): Difficulty {
  if (levelNumber <= 25) return Difficulty.EASY;
  if (levelNumber <= 70) return Difficulty.MEDIUM;
  return Difficulty.HARD;
}

function resolveSlotDifficulty(levelNumber: number, slotIndex: number): Difficulty {
  const base = resolveLevelDifficulty(levelNumber);
  if (base === Difficulty.EASY) {
    return slotIndex === 5 && levelNumber >= 10 ? Difficulty.MEDIUM : Difficulty.EASY;
  }
  if (base === Difficulty.MEDIUM) {
    if (slotIndex === 0) return Difficulty.EASY;
    if (slotIndex === 5 && levelNumber >= 50) return Difficulty.HARD;
    return Difficulty.MEDIUM;
  }
  return slotIndex <= 1 ? Difficulty.MEDIUM : Difficulty.HARD;
}

function buildGeneratedProblem(
  levelNumber: number,
  levelTitle: string,
  slotIndex: number,
  worldSubtitle: string,
): Problem {
  const order = slotIndex + 1;
  const platform = slotIndex % 2 === 0 ? Platform.LEETCODE : Platform.CODEFORCES;
  const difficulty = resolveSlotDifficulty(levelNumber, slotIndex);
  const pattern = SLOT_PATTERNS[slotIndex] ?? 'Challenge';

  const lcNumber = 100 + levelNumber * 13 + slotIndex * 3;
  const cfContest = 1200 + levelNumber * 7 + slotIndex;
  const cfLetter = (['A', 'B', 'C', 'D', 'E', 'F'] as const)[slotIndex] ?? 'A';

  const externalProblemId =
    platform === Platform.LEETCODE ? `LC-${lcNumber}` : `CF-${cfContest}${cfLetter}`;

  const slugBase = levelTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const externalUrl =
    platform === Platform.LEETCODE
      ? `https://leetcode.com/problems/${slugBase}-${order}/`
      : `https://codeforces.com/problemset/problem/${cfContest}/${cfLetter}`;

  return {
    id: `prob-${levelNumber}-${order}`,
    title: `${levelTitle}: ${pattern}`,
    platform,
    externalProblemId,
    difficulty,
    externalUrl,
    order,
    topicTags: [worldSubtitle.split(',')[0]?.trim() ?? 'Algorithms', pattern],
    slotState: ProblemSlotState.LOCKED,
    isCompleted: false,
  };
}

export function createCanonicalCatalog(): {
  worlds: typeof CANONICAL_WORLDS;
  levels: Level[];
} {
  const levels: Level[] = [];

  for (let levelNumber = 1; levelNumber <= TOTAL_LEVELS; levelNumber += 1) {
    const worldIndex = Math.floor((levelNumber - 1) / LEVELS_PER_WORLD);
    const indexInWorld = (levelNumber - 1) % LEVELS_PER_WORLD;
    const world = CANONICAL_WORLDS[worldIndex];

    if (!world) {
      throw new Error(`Missing world definition for level ${levelNumber}`);
    }

    const titlesForWorld = WORLD_STAGE_TITLES[world.id] ?? [];
    const title = titlesForWorld[indexInWorld] ?? `Stage ${levelNumber}`;
    const curated = CURATED_EARLY_PROBLEMS[levelNumber];

    const problems: Problem[] = Array.from({ length: PROBLEMS_PER_LEVEL }, (_, slotIndex) => {
      const order = slotIndex + 1;
      const curatedSeed = curated?.[slotIndex];
      if (curatedSeed) {
        return {
          id: `prob-${levelNumber}-${order}`,
          title: curatedSeed.title,
          platform: curatedSeed.platform,
          externalProblemId: curatedSeed.externalProblemId,
          difficulty: curatedSeed.difficulty,
          externalUrl: curatedSeed.externalUrl,
          order,
          topicTags: curatedSeed.tags,
          slotState: ProblemSlotState.LOCKED,
          isCompleted: false,
        };
      }
      return buildGeneratedProblem(levelNumber, title, slotIndex, world.subtitle ?? world.name);
    });

    const isMilestone = levelNumber % 10 === 0;
    const difficulty = resolveLevelDifficulty(levelNumber);

    levels.push({
      id: `level-${levelNumber}`,
      levelNumber,
      worldId: world.id,
      title,
      difficulty,
      status: LevelStatus.LOCKED,
      problems,
      stars: 0,
      isMilestone,
      isCurrent: false,
      completedProblemCount: 0,
      xpReward: isMilestone ? 450 : 200 + Math.floor((levelNumber - 1) / 20) * 50,
      focusTopic: world.subtitle ?? world.name,
    });
  }

  return {
    worlds: CANONICAL_WORLDS,
    levels,
  };
}

export const CANONICAL_CATALOG = createCanonicalCatalog();
