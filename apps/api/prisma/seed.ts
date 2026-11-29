import {
  AchievementCategory,
  Difficulty,
  LevelStatus,
  PrismaClient,
  UserRole,
  WorldTheme,
  type Prisma,
} from '@prisma/client';
import {
  CANONICAL_CATALOG,
  CANONICAL_WORLDS,
  DEFAULT_GAMIFICATION_CONFIG,
  INITIAL_ACHIEVEMENT_CATALOG,
  createInitialDemoProgression,
} from '@codecrush/shared';

const prisma = new PrismaClient();

const DEFAULT_TOPICS: Array<{ name: string; slug: string; description: string }> = [
  {
    name: 'Arrays',
    slug: 'arrays',
    description: 'Contiguous sequences, prefix sums, and matrix traversal',
  },
  {
    name: 'Hash Table',
    slug: 'hash-table',
    description: 'Key-value indexing, frequency counting, and set membership',
  },
  {
    name: 'Two Pointers',
    slug: 'two-pointers',
    description: 'Converging and fast/slow pointer patterns',
  },
  {
    name: 'Sliding Window',
    slug: 'sliding-window',
    description: 'Fixed and variable range window optimization',
  },
  {
    name: 'Strings',
    slug: 'strings',
    description: 'Text scanning, parsing, palindromes, and pattern matching',
  },
  {
    name: 'Stack',
    slug: 'stack',
    description: 'LIFO evaluation, monotonic stacks, and expression parsing',
  },
  {
    name: 'Binary Search',
    slug: 'binary-search',
    description: 'Logarithmic search on sorted arrays and monotonic predicates',
  },
  {
    name: 'Linked List',
    slug: 'linked-list',
    description: 'Pointer manipulation, reversal, and cycle detection',
  },
  {
    name: 'Trees',
    slug: 'trees',
    description: 'Binary trees, BST invariants, and recursive traversals',
  },
  {
    name: 'Graphs',
    slug: 'graphs',
    description: 'BFS, DFS, shortest paths, topological sort, and union-find',
  },
  {
    name: 'Dynamic Programming',
    slug: 'dynamic-programming',
    description: 'Optimal substructure, memoization, and state transitions',
  },
  {
    name: 'Greedy',
    slug: 'greedy',
    description: 'Locally optimal choices, intervals, and priority ordering',
  },
  {
    name: 'Math',
    slug: 'math',
    description: 'Number theory, modular arithmetic, and combinatorics',
  },
  {
    name: 'Implementation',
    slug: 'implementation',
    description: 'Constructive logic, simulation, and careful state tracking',
  },
];

async function main() {
  const ifEmpty = process.argv.includes('--if-empty');
  if (ifEmpty) {
    const [worldCount, levelCount, configRow, metaCount] = await Promise.all([
      prisma.world.count(),
      prisma.level.count(),
      prisma.gamificationConfig.findUnique({ where: { id: 'default' } }),
      prisma.leaderboardMeta.count(),
    ]);
    if (
      worldCount >= CANONICAL_WORLDS.length &&
      levelCount >= CANONICAL_CATALOG.levels.length &&
      configRow !== null &&
      metaCount >= 6
    ) {
      console.info('Database already initialized (--if-empty): skipping redundant seed upserts.');
      return;
    }
  }

  console.info(
    'Seeding CodeCrush worlds, draft level shells, normalized topics, and demo account...',
  );

  for (const world of CANONICAL_WORLDS) {
    await prisma.world.upsert({
      where: { id: world.id },
      update: {
        name: world.name,
        subtitle: world.subtitle ?? null,
        description: world.description,
        theme: world.theme as WorldTheme,
        startLevel: world.startLevel,
        endLevel: world.endLevel,
        badgeLabel: world.badgeLabel ?? null,
      },
      create: {
        id: world.id,
        name: world.name,
        subtitle: world.subtitle ?? null,
        description: world.description,
        theme: world.theme as WorldTheme,
        startLevel: world.startLevel,
        endLevel: world.endLevel,
        badgeLabel: world.badgeLabel ?? null,
      },
    });
  }

  // Seed 100 level shells in unpublished draft state until an administrator
  // imports real catalog problems and publishes verified 6-problem revisions.
  for (const level of CANONICAL_CATALOG.levels) {
    await prisma.level.upsert({
      where: { id: level.id },
      update: {
        levelNumber: level.levelNumber,
        worldId: level.worldId,
        title: level.title,
        difficulty: level.difficulty as Difficulty,
        isMilestone: Boolean(level.isMilestone),
        xpReward: level.xpReward ?? 200,
        focusTopic: level.focusTopic ?? null,
      },
      create: {
        id: level.id,
        levelNumber: level.levelNumber,
        worldId: level.worldId,
        title: level.title,
        difficulty: level.difficulty as Difficulty,
        isMilestone: Boolean(level.isMilestone),
        xpReward: level.xpReward ?? 200,
        focusTopic: level.focusTopic ?? null,
        isPublished: false,
      },
    });
  }

  for (const topic of DEFAULT_TOPICS) {
    await prisma.topic.upsert({
      where: { slug: topic.slug },
      update: {
        name: topic.name,
        description: topic.description,
      },
      create: {
        name: topic.name,
        slug: topic.slug,
        description: topic.description,
      },
    });
  }

  const includeDemo = process.env.SEED_INCLUDE_DEMO !== 'false';
  if (includeDemo) {
    const demo = createInitialDemoProgression();
    const demoUser = await prisma.user.upsert({
      where: { username: demo.user.username },
      update: {
        displayName: demo.user.displayName ?? null,
        avatar: demo.user.avatar,
        totalXP: demo.user.totalXP,
        currentLevel: demo.user.currentLevel,
        completedLevels: demo.user.completedLevels,
        streakDays: demo.user.streakDays ?? 0,
        role: UserRole.USER,
        isDemo: true,
      },
      create: {
        id: demo.user.id,
        username: demo.user.username,
        displayName: demo.user.displayName ?? null,
        avatar: demo.user.avatar,
        totalXP: demo.user.totalXP,
        currentLevel: demo.user.currentLevel,
        completedLevels: demo.user.completedLevels,
        streakDays: demo.user.streakDays ?? 0,
        role: UserRole.USER,
        isDemo: true,
      },
    });

    for (const levelNumber of demo.completedLevelNumbers) {
      const levelId = `level-${levelNumber}`;
      const stars = demo.starsByLevel[levelNumber] ?? 3;

      await prisma.userLevelProgress.upsert({
        where: {
          userId_levelId: {
            userId: demoUser.id,
            levelId,
          },
        },
        update: {
          status: LevelStatus.COMPLETED,
          stars,
        },
        create: {
          userId: demoUser.id,
          levelId,
          status: LevelStatus.COMPLETED,
          stars,
          completedAt: new Date(),
        },
      });
    }

    await prisma.userLevelProgress.upsert({
      where: {
        userId_levelId: {
          userId: demoUser.id,
          levelId: `level-${demo.currentLevel}`,
        },
      },
      update: {
        status: LevelStatus.CURRENT,
        stars: 0,
      },
      create: {
        userId: demoUser.id,
        levelId: `level-${demo.currentLevel}`,
        status: LevelStatus.CURRENT,
        stars: 0,
      },
    });
  } else {
    console.info('SEED_INCLUDE_DEMO=false: skipping demo sandbox user upsert for production.');
  }

  await prisma.gamificationConfig.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      easyProblemXP: DEFAULT_GAMIFICATION_CONFIG.easyProblemXP,
      mediumProblemXP: DEFAULT_GAMIFICATION_CONFIG.mediumProblemXP,
      hardProblemXP: DEFAULT_GAMIFICATION_CONFIG.hardProblemXP,
      levelCompletionBonusXP: DEFAULT_GAMIFICATION_CONFIG.levelCompletionBonusXP,
      dailyFirstCompletionXP: DEFAULT_GAMIFICATION_CONFIG.dailyFirstCompletionXP,
      dailyGoalBonusXP: DEFAULT_GAMIFICATION_CONFIG.dailyGoalBonusXP,
      dailyGoalOptionsJson:
        DEFAULT_GAMIFICATION_CONFIG.dailyGoalOptions as unknown as Prisma.InputJsonValue,
      streakMilestonesJson:
        DEFAULT_GAMIFICATION_CONFIG.streakMilestones as unknown as Prisma.InputJsonValue,
      xpTiersJson: DEFAULT_GAMIFICATION_CONFIG.xpTiers as unknown as Prisma.InputJsonValue,
      starThresholdsJson:
        DEFAULT_GAMIFICATION_CONFIG.starThresholds as unknown as Prisma.InputJsonValue,
    },
  });

  for (const achievement of INITIAL_ACHIEVEMENT_CATALOG) {
    await prisma.achievement.upsert({
      where: { code: achievement.code },
      update: {
        name: achievement.name,
        description: achievement.description,
        iconKey: achievement.iconKey,
        category: achievement.category as AchievementCategory,
        targetValue: achievement.targetValue,
        displayOrder: achievement.displayOrder,
      },
      create: {
        code: achievement.code,
        name: achievement.name,
        description: achievement.description,
        iconKey: achievement.iconKey,
        category: achievement.category as AchievementCategory,
        targetValue: achievement.targetValue,
        rewardXP: achievement.rewardXP,
        isActive: achievement.isActive,
        displayOrder: achievement.displayOrder,
      },
    });
  }

  for (const category of [
    'GLOBAL_XP',
    'PROBLEMS_SOLVED',
    'STARS',
    'LONGEST_STREAK',
    'CURRENT_STREAK',
    'WORLD_COMPLETION',
  ]) {
    await prisma.leaderboardMeta.upsert({
      where: { category },
      update: {},
      create: {
        category,
        isDirty: true,
        totalEligiblePlayers: 0,
      },
    });
  }

  console.info(
    `Seeded ${CANONICAL_WORLDS.length} worlds, ${CANONICAL_CATALOG.levels.length} unpublished level shells, ${DEFAULT_TOPICS.length} baseline topics, and ${INITIAL_ACHIEVEMENT_CATALOG.length} achievements.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error('Database seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
