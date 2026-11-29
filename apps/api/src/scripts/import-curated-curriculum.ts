import { readFile } from 'node:fs/promises';
import * as path from 'node:path';
import {
  Difficulty,
  ImportBatchStatus,
  ImportSourceFormat,
  Platform,
  PrismaClient,
  RevisionStatus,
  UserRole,
} from '@prisma/client';
import {
  Platform as SharedPlatform,
  normalizeTopicName,
  normalizeTopicSlug,
  validateExternalProblemKey,
  validatePlatformProblemUrl,
} from '@codecrush/shared';

interface ParsedCsvProblem {
  platform: Platform;
  externalProblemKey: string;
  problemUrl: string;
  title: string;
  difficulty: Difficulty;
  platformRating: number | null;
  description: string;
  topics: string[];
  patternNumber?: number;
  patternName?: string;
  patternOrder?: number;
  cfStage?: number;
  isPremium: boolean;
}

interface LevelSlotAssignment {
  levelNumber: number;
  slotOrder: number;
  problem: ParsedCsvProblem;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

function extractLeetCodeSlug(url: string): string {
  const match = /leetcode\.com\/problems\/([^/?#]+)/i.exec(url);
  if (!match?.[1]) {
    throw new Error(`Unable to extract LeetCode slug from URL: ${url}`);
  }
  return match[1].toLowerCase();
}

function extractCodeforcesRef(url: string, problemNo: string): { key: string; problemUrl: string } {
  const slashMatch = /codeforces\.com\/problemset\/problem\/(\d+)\/([A-Za-z0-9]+)/i.exec(url);
  if (slashMatch?.[1] && slashMatch?.[2]) {
    const contestId = slashMatch[1];
    const indexPart = slashMatch[2].toUpperCase();
    return {
      key: `${contestId}:${indexPart}`,
      problemUrl: `https://codeforces.com/problemset/problem/${contestId}/${indexPart}`,
    };
  }
  const joinedMatch = /^(\d+)([A-Za-z][A-Za-z0-9]*)$/i.exec(problemNo.trim());
  if (joinedMatch?.[1] && joinedMatch?.[2]) {
    const contestId = joinedMatch[1];
    const indexPart = joinedMatch[2].toUpperCase();
    return {
      key: `${contestId}:${indexPart}`,
      problemUrl: `https://codeforces.com/problemset/problem/${contestId}/${indexPart}`,
    };
  }
  throw new Error(`Unable to extract Codeforces key from URL (${url}) or no. (${problemNo})`);
}

function mapDifficulty(raw: string): Difficulty {
  const normalized = raw.trim().toUpperCase();
  if (normalized === 'EASY') return Difficulty.EASY;
  if (normalized === 'HARD') return Difficulty.HARD;
  return Difficulty.MEDIUM;
}

function mapCfRatingDifficulty(rating: number): Difficulty {
  if (rating <= 1100) return Difficulty.EASY;
  if (rating <= 1600) return Difficulty.MEDIUM;
  return Difficulty.HARD;
}

function parseCodeforcesStage(stageRaw: string): number {
  const num = Number.parseInt(stageRaw.split('-')[0]?.trim() ?? '1', 10);
  return Number.isFinite(num) ? num : 1;
}

async function loadCuratedDatasets(dataDir: string): Promise<{
  allProblems: ParsedCsvProblem[];
  cfProblems: ParsedCsvProblem[];
  lcByPattern: Map<number, ParsedCsvProblem[]>;
  lcUniqueFree: ParsedCsvProblem[];
}> {
  const [cfRaw, lcRaw] = await Promise.all([
    readFile(path.join(dataDir, 'codeforces-200.csv'), 'utf8'),
    readFile(path.join(dataDir, 'leetcode-672.csv'), 'utf8'),
  ]);

  const cfRows = parseCsvRows(cfRaw);
  const lcRows = parseCsvRows(lcRaw);

  const uniqueMap = new Map<string, ParsedCsvProblem>();
  const cfProblems: ParsedCsvProblem[] = [];
  const lcByPattern = new Map<number, ParsedCsvProblem[]>();

  // Skip header row of Codeforces CSV (#,Stage,Problem No.,...)
  for (let i = 1; i < cfRows.length; i += 1) {
    const r = cfRows[i]!;
    const cfStage = parseCodeforcesStage(r[1] ?? '');
    const problemNo = (r[2] ?? '').trim();
    const title = (r[3] ?? '').trim();
    const rawLink = (r[4] ?? '').trim();
    const rating = Number.parseInt(r[5] ?? '1000', 10);
    const rawTags = (r[6] ?? '')
      .split(',')
      .map((t) => normalizeTopicName(t))
      .filter(Boolean);
    const summary = (r[7] ?? '').trim();
    const { key, problemUrl: link } = extractCodeforcesRef(rawLink, problemNo);

    const keyErr = validateExternalProblemKey(SharedPlatform.CODEFORCES, key);
    const urlErr = validatePlatformProblemUrl(SharedPlatform.CODEFORCES, link);
    if (keyErr || urlErr) {
      throw new Error(`Invalid CF row ${i + 1} (${title}): ${keyErr ?? urlErr}`);
    }

    const problem: ParsedCsvProblem = {
      platform: Platform.CODEFORCES,
      externalProblemKey: key,
      problemUrl: link,
      title,
      difficulty: mapCfRatingDifficulty(rating),
      platformRating: Number.isFinite(rating) ? rating : null,
      description: summary,
      topics: Array.from(new Set(rawTags.length > 0 ? rawTags : ['Algorithms'])),
      cfStage,
      isPremium: false,
    };

    const mapKey = `CODEFORCES:${key}`;
    if (!uniqueMap.has(mapKey)) {
      uniqueMap.set(mapKey, problem);
      cfProblems.push(problem);
    }
  }

  // Parse LeetCode CSV (S.No,Pattern #,Pattern,Order,LC #,Problem Title,LeetCode Link,Difficulty,...)
  for (let i = 1; i < lcRows.length; i += 1) {
    const r = lcRows[i]!;
    const patternNumber = Number.parseInt(r[1] ?? '0', 10);
    const patternName = normalizeTopicName(r[2] ?? 'Algorithms');
    const patternOrder = Number.parseInt(r[3] ?? '0', 10);
    const title = (r[5] ?? '').trim();
    const link = (r[6] ?? '').trim();
    const difficulty = mapDifficulty(r[7] ?? 'Medium');
    const summary = (r[8] ?? '').trim();
    const focus = (r[11] ?? '').trim();
    const isPremium = (r[12] ?? '').trim().toLowerCase() === 'yes';
    const slug = extractLeetCodeSlug(link);

    const keyErr = validateExternalProblemKey(SharedPlatform.LEETCODE, slug);
    const urlErr = validatePlatformProblemUrl(SharedPlatform.LEETCODE, link);
    if (keyErr || urlErr) {
      throw new Error(`Invalid LC row ${i + 1} (${title}): ${keyErr ?? urlErr}`);
    }

    const description = [
      summary,
      focus ? `Key idea: ${focus}` : '',
      isPremium ? '(LeetCode Premium problem)' : '',
    ]
      .filter(Boolean)
      .join(' — ');

    const mapKey = `LEETCODE:${slug}`;
    let existing = uniqueMap.get(mapKey);
    if (!existing) {
      existing = {
        platform: Platform.LEETCODE,
        externalProblemKey: slug,
        problemUrl: link,
        title,
        difficulty,
        platformRating: null,
        description,
        topics: [patternName],
        patternNumber,
        patternName,
        patternOrder,
        isPremium,
      };
      uniqueMap.set(mapKey, existing);
    } else if (!existing.topics.includes(patternName)) {
      existing.topics.push(patternName);
    }

    const bucket = lcByPattern.get(patternNumber) ?? [];
    bucket.push(existing);
    lcByPattern.set(patternNumber, bucket);
  }

  const lcUniqueFree = Array.from(uniqueMap.values()).filter(
    (p) => p.platform === Platform.LEETCODE && !p.isPremium,
  );

  return {
    allProblems: Array.from(uniqueMap.values()),
    cfProblems,
    lcByPattern,
    lcUniqueFree,
  };
}

/**
 * Pattern pools aligned cleanly to CodeCrush's 5 Worlds:
 * - World 1 (1-20): Foundations, Hashing, Pointers, Windows, Prefix, Binary Search, Sort, Intervals, Basic Stack (LC ONLY)
 * - World 2 (21-40): Arrays Advanced, Linked Lists, Stacks & Queues, Binary Search Variants + CF Stage 1-2
 * - World 3 (41-60): Strings, KMP/Rabin-Karp/MinWindow, Design/Cache, Backtracking, Trees Intro + CF Stage 2-3
 * - World 4 (61-80): Trees Advanced, Heaps, Graphs, Shortest Paths, Union-Find, MST, Grid + CF Stage 3-4
 * - World 5 (81-100): Dynamic Programming, Divide & Conquer, Greedy, Placement Capstones + CF Stage 4-5
 */
const WORLD_PATTERN_BUCKETS: Record<number, readonly number[]> = {
  1: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 30, 33, 81, 83],
  2: [11, 21, 22, 23, 24, 25, 26, 28, 29, 31, 32, 34, 35, 36, 37, 39, 40, 41, 42],
  3: [16, 17, 18, 19, 20, 27, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 84],
  4: [38, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73],
  5: [74, 75, 76, 77, 78, 79, 80, 82, 83, 84, 71, 72],
};

function difficultyScore(d: Difficulty): number {
  if (d === Difficulty.EASY) return 1;
  if (d === Difficulty.MEDIUM) return 2;
  return 3;
}

function buildCurriculumPlan(
  cfProblems: ParsedCsvProblem[],
  lcByPattern: Map<number, ParsedCsvProblem[]>,
  lcUniqueFree: ParsedCsvProblem[],
): LevelSlotAssignment[] {
  const usedKeys = new Set<string>();
  const problemKey = (p: ParsedCsvProblem) => `${p.platform}:${p.externalProblemKey}`;

  // Sort Codeforces progressively by Stage (1..5), then Rating ascending
  const cfSorted = [...cfProblems].sort((a, b) => {
    const stageDiff = (a.cfStage ?? 1) - (b.cfStage ?? 1);
    if (stageDiff !== 0) return stageDiff;
    return (a.platformRating ?? 800) - (b.platformRating ?? 800);
  });

  // Allocate exact Codeforces quotas per World (0 in World 1, 200 total across Worlds 2-5)
  const cfPerLevelByWorld: Record<number, number[]> = {
    1: Array(20).fill(0) as number[], // 0 CF in Levels 1-20 (strict rule)
    2: Array(20).fill(2) as number[], // 40 CF in Levels 21-40
    3: Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? 3 : 2)), // 50 CF in Levels 41-60
    4: Array(20).fill(3) as number[], // 60 CF in Levels 61-80
    5: Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? 3 : 2)), // 50 CF in Levels 81-100
  };

  let cfCursor = 0;
  const takeCfForLevel = (worldNum: number, levelIdxInWorld: number): ParsedCsvProblem[] => {
    const count = cfPerLevelByWorld[worldNum]?.[levelIdxInWorld] ?? 0;
    const picked: ParsedCsvProblem[] = [];
    while (picked.length < count && cfCursor < cfSorted.length) {
      const candidate = cfSorted[cfCursor++]!;
      usedKeys.add(problemKey(candidate));
      picked.push(candidate);
    }
    return picked;
  };

  // Build progressive ordered LC list per World so every pattern (1..84) contributes first before filling remaining slots
  const worldLcPools = new Map<number, ParsedCsvProblem[]>();
  for (let w = 1; w <= 5; w += 1) {
    const patterns = WORLD_PATTERN_BUCKETS[w] ?? [];
    const pool: ParsedCsvProblem[] = [];

    // Round-robin through orders 1..8 so Easy/Medium problems across EVERY pattern in that world appear before Hard
    for (let round = 0; round < 8; round += 1) {
      for (const pNum of patterns) {
        const candidates = (lcByPattern.get(pNum) ?? []).filter((c) => !c.isPremium);
        const item = candidates[round];
        if (item && !pool.some((x) => problemKey(x) === problemKey(item))) {
          pool.push(item);
        }
      }
    }
    worldLcPools.set(w, pool);
  }

  // Track which primary patterns (1..84) already have a representative placed in the map
  const coveredPatterns = new Set<number>();

  // Reserve guaranteed seed representatives (prefer Easy/Medium, fallback Hard only if needed) so all 84 patterns appear
  const guaranteedForPattern = new Map<number, ParsedCsvProblem>();
  for (let pNum = 1; pNum <= 84; pNum += 1) {
    const candidates = (lcByPattern.get(pNum) ?? []).filter(
      (c) => !c.isPremium && c.patternNumber === pNum,
    );
    const nonHard = candidates.find((c) => c.difficulty !== Difficulty.HARD);
    const chosen =
      nonHard ?? candidates[0] ?? (lcByPattern.get(pNum) ?? []).find((c) => !c.isPremium);
    if (chosen) {
      guaranteedForPattern.set(pNum, chosen);
    }
  }

  // Also keep reserve free LC sorted gently (Easy -> Medium -> Hard) for overflow fallback
  const reserveLc = [...lcUniqueFree].sort(
    (a, b) => difficultyScore(a.difficulty) - difficultyScore(b.difficulty),
  );

  const pickLcSlot = (
    worldNum: number,
    maxDifficulty: Difficulty,
    preferDifficulty?: Difficulty,
  ): ParsedCsvProblem => {
    const pool = worldLcPools.get(worldNum) ?? [];
    const allow = (p: ParsedCsvProblem) =>
      !usedKeys.has(problemKey(p)) &&
      difficultyScore(p.difficulty) <= difficultyScore(maxDifficulty);

    let chosen: ParsedCsvProblem | undefined;
    // Prioritize placing at least one problem from every uncovered pattern belonging to this world
    const worldPatterns = WORLD_PATTERN_BUCKETS[worldNum] ?? [];
    for (const pNum of worldPatterns) {
      if (coveredPatterns.has(pNum)) continue;
      const g = guaranteedForPattern.get(pNum);
      if (
        g &&
        allow(g) &&
        (!preferDifficulty ||
          g.difficulty === preferDifficulty ||
          maxDifficulty === Difficulty.HARD)
      ) {
        chosen = g;
        break;
      }
    }
    if (!chosen) {
      for (const pNum of worldPatterns) {
        if (coveredPatterns.has(pNum)) continue;
        const g = guaranteedForPattern.get(pNum);
        if (g && allow(g)) {
          chosen = g;
          break;
        }
      }
    }
    if (!chosen && preferDifficulty) {
      chosen = pool.find((p) => allow(p) && p.difficulty === preferDifficulty);
    }
    if (!chosen) {
      chosen = pool.find(allow);
    }
    if (!chosen && preferDifficulty) {
      chosen = reserveLc.find((p) => allow(p) && p.difficulty === preferDifficulty);
    }
    if (!chosen) {
      chosen = reserveLc.find(allow) ?? reserveLc.find((p) => !usedKeys.has(problemKey(p)));
    }
    if (!chosen) {
      throw new Error(`Exhausted free LeetCode pool at world ${worldNum}`);
    }
    usedKeys.add(problemKey(chosen));
    if (chosen.patternNumber) {
      coveredPatterns.add(chosen.patternNumber);
    }
    return chosen;
  };

  const assignments: LevelSlotAssignment[] = [];

  for (let levelNumber = 1; levelNumber <= 100; levelNumber += 1) {
    const worldNum = Math.floor((levelNumber - 1) / 20) + 1;
    const idxInWorld = (levelNumber - 1) % 20;

    // 1) Take Codeforces problems for this level (0 in World 1)
    const cfPicked = takeCfForLevel(worldNum, idxInWorld);
    const lcNeeded = 6 - cfPicked.length;
    const lcPicked: ParsedCsvProblem[] = [];

    // 2) Apply strict difficulty smoothing ("don't take all hard problems, Medium-focused in higher levels")
    const maxHardAllowedInLevel =
      worldNum === 1
        ? 0
        : worldNum === 2
          ? idxInWorld === 19
            ? 1
            : 0
          : worldNum === 3
            ? 1
            : levelNumber === 100
              ? 2
              : 1;

    let hardCount = cfPicked.filter((p) => p.difficulty === Difficulty.HARD).length;

    for (let s = 0; s < lcNeeded; s += 1) {
      const canAddHard = hardCount < maxHardAllowedInLevel;
      let maxAllowed: Difficulty = canAddHard ? Difficulty.HARD : Difficulty.MEDIUM;
      let preferred: Difficulty | undefined;

      if (worldNum === 1) {
        maxAllowed = Difficulty.MEDIUM;
        if (levelNumber <= 10) {
          preferred = s < 4 ? Difficulty.EASY : Difficulty.MEDIUM;
        } else {
          preferred = s < 2 ? Difficulty.EASY : Difficulty.MEDIUM;
        }
      } else if (worldNum === 2) {
        preferred = s === 0 ? Difficulty.EASY : Difficulty.MEDIUM;
      } else if (worldNum === 3) {
        preferred =
          s === lcNeeded - 1 && canAddHard && idxInWorld >= 12
            ? Difficulty.HARD
            : Difficulty.MEDIUM;
      } else if (worldNum === 4) {
        preferred =
          s === lcNeeded - 1 && canAddHard && idxInWorld >= 14
            ? Difficulty.HARD
            : Difficulty.MEDIUM;
      } else {
        // World 5: keep Medium backbone, 1-2 Hard max at end of level, never all Hard!
        preferred = s === lcNeeded - 1 && canAddHard ? Difficulty.HARD : Difficulty.MEDIUM;
      }

      const item = pickLcSlot(worldNum, maxAllowed, preferred);
      if (item.difficulty === Difficulty.HARD) {
        hardCount += 1;
      }
      lcPicked.push(item);
    }

    // Order the 6 slots smoothly from gentler to harder inside the level
    const combined = [...lcPicked, ...cfPicked].sort((a, b) => {
      const diffDelta = difficultyScore(a.difficulty) - difficultyScore(b.difficulty);
      if (diffDelta !== 0) return diffDelta;
      if (a.platform !== b.platform) return a.platform === Platform.LEETCODE ? -1 : 1;
      return (a.platformRating ?? 0) - (b.platformRating ?? 0);
    });

    combined.forEach((problem, index) => {
      assignments.push({
        levelNumber,
        slotOrder: index + 1,
        problem,
      });
    });
  }

  return assignments;
}

function summarizePlan(assignments: LevelSlotAssignment[]): void {
  const byWorld: Record<
    number,
    { lc: number; cf: number; easy: number; medium: number; hard: number }
  > = {
    1: { lc: 0, cf: 0, easy: 0, medium: 0, hard: 0 },
    2: { lc: 0, cf: 0, easy: 0, medium: 0, hard: 0 },
    3: { lc: 0, cf: 0, easy: 0, medium: 0, hard: 0 },
    4: { lc: 0, cf: 0, easy: 0, medium: 0, hard: 0 },
    5: { lc: 0, cf: 0, easy: 0, medium: 0, hard: 0 },
  };
  const patternsCovered = new Set<number>();
  const uniqueSlotted = new Set<string>();

  for (const item of assignments) {
    const w = Math.floor((item.levelNumber - 1) / 20) + 1;
    const stats = byWorld[w]!;
    if (item.problem.platform === Platform.LEETCODE) stats.lc += 1;
    else stats.cf += 1;
    if (item.problem.difficulty === Difficulty.EASY) stats.easy += 1;
    else if (item.problem.difficulty === Difficulty.MEDIUM) stats.medium += 1;
    else stats.hard += 1;
    if (item.problem.patternNumber) patternsCovered.add(item.problem.patternNumber);
    uniqueSlotted.add(`${item.problem.platform}:${item.problem.externalProblemKey}`);
  }

  console.info('Curriculum Plan Summary:');
  console.info({
    totalAssignments: assignments.length,
    uniqueProblemsInSlots: uniqueSlotted.size,
    patternsCoveredCount: patternsCovered.size,
    byWorld,
  });
}

async function applyToDatabase(
  allProblems: ParsedCsvProblem[],
  assignments: LevelSlotAssignment[],
): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const admin = await prisma.user.findFirst({
      where: { role: UserRole.ADMIN, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });

    // 1) Upsert all normalized topics cleanly
    const topicNames = new Map<string, string>();
    for (const p of allProblems) {
      for (const t of p.topics) {
        const slug = normalizeTopicSlug(t);
        if (slug && !topicNames.has(slug)) {
          topicNames.set(slug, normalizeTopicName(t));
        }
      }
    }

    const existingTopics = await prisma.topic.findMany();
    const existingSlugs = new Set(existingTopics.map((t) => t.slug));
    const existingNames = new Set(existingTopics.map((t) => t.name.toLowerCase()));

    const newTopicRows: Array<{ name: string; slug: string; description: string }> = [];
    for (const [slug, name] of topicNames.entries()) {
      if (!existingSlugs.has(slug) && !existingNames.has(name.toLowerCase())) {
        existingSlugs.add(slug);
        existingNames.add(name.toLowerCase());
        newTopicRows.push({
          name,
          slug,
          description: `${name} coding pattern & algorithm practice`,
        });
      }
    }
    if (newTopicRows.length > 0) {
      await prisma.topic.createMany({ data: newTopicRows, skipDuplicates: true });
    }

    const topicIdBySlug = new Map<string, string>();
    for (const t of await prisma.topic.findMany()) {
      topicIdBySlug.set(t.slug, t.id);
    }

    // 2) Bulk insert/sync all ~851 unique problems cleanly
    await prisma.problem.createMany({
      data: allProblems.map((p) => ({
        platform: p.platform,
        title: p.title,
        externalProblemKey: p.externalProblemKey,
        problemUrl: p.problemUrl,
        difficulty: p.difficulty,
        platformRating: p.platformRating,
        description: p.description,
        isActive: true,
      })),
      skipDuplicates: true,
    });

    const problemIdByKey = new Map<string, string>();
    for (const row of await prisma.problem.findMany({
      select: { id: true, platform: true, externalProblemKey: true },
    })) {
      problemIdByKey.set(`${row.platform}:${row.externalProblemKey}`, row.id);
    }

    const topicLinkRows: Array<{ problemId: string; topicId: string }> = [];
    for (const p of allProblems) {
      const problemId = problemIdByKey.get(`${p.platform}:${p.externalProblemKey}`);
      if (!problemId) continue;
      for (const t of p.topics) {
        const topicId = topicIdBySlug.get(normalizeTopicSlug(t));
        if (topicId) {
          topicLinkRows.push({ problemId, topicId });
        }
      }
    }
    if (topicLinkRows.length > 0) {
      await prisma.problemTopic.createMany({ data: topicLinkRows, skipDuplicates: true });
    }

    // 3) Create & publish LevelRevisions across all 100 levels (6 slots each) in batches of 10
    const slotsByLevel = new Map<number, LevelSlotAssignment[]>();
    for (const item of assignments) {
      const arr = slotsByLevel.get(item.levelNumber) ?? [];
      arr.push(item);
      slotsByLevel.set(item.levelNumber, arr);
    }

    const existingLevels = await prisma.level.findMany({
      include: {
        revisions: {
          orderBy: { revisionNumber: 'desc' },
          take: 1,
          select: { revisionNumber: true },
        },
        publishedRevision: {
          include: {
            slots: { orderBy: { slotOrder: 'asc' }, select: { problemId: true } },
          },
        },
      },
    });
    const levelById = new Map(existingLevels.map((l) => [l.id, l]));

    const publishLevel = async (levelNumber: number) => {
      const levelId = `level-${levelNumber}`;
      const slots = slotsByLevel.get(levelNumber) ?? [];
      if (slots.length !== 6) {
        throw new Error(`Expected 6 slots for ${levelId}, got ${slots.length}`);
      }
      const level = levelById.get(levelId);
      if (!level) {
        throw new Error(`Missing level shell ${levelId}; run seed first.`);
      }

      const desiredProblemIds = slots.map((s) =>
        problemIdByKey.get(`${s.problem.platform}:${s.problem.externalProblemKey}`)!,
      );
      const currentSlotIds = level.publishedRevision?.slots.map((s) => s.problemId) ?? [];
      if (
        level.isPublished &&
        currentSlotIds.length === 6 &&
        currentSlotIds.every((id, idx) => id === desiredProblemIds[idx])
      ) {
        return;
      }

      const hardCount = slots.filter((s) => s.problem.difficulty === Difficulty.HARD).length;
      const easyCount = slots.filter((s) => s.problem.difficulty === Difficulty.EASY).length;
      const levelDifficulty =
        hardCount >= 2 ? Difficulty.HARD : easyCount >= 4 ? Difficulty.EASY : Difficulty.MEDIUM;
      const nextRevNumber = (level.revisions[0]?.revisionNumber ?? 0) + 1;

      await prisma.$transaction(
        async (tx) => {
          if (level.publishedRevisionId) {
            await tx.levelRevision.update({
              where: { id: level.publishedRevisionId },
              data: { status: RevisionStatus.ARCHIVED },
            });
          }

          const revision = await tx.levelRevision.create({
            data: {
              levelId,
              revisionNumber: nextRevNumber,
              status: RevisionStatus.PUBLISHED,
              title: level.title,
              description: level.description,
              difficulty: levelDifficulty,
              focusTopic: level.focusTopic,
              xpReward: level.xpReward,
              isMilestone: level.isMilestone,
              changeNote: 'Curated 84-pattern LC + 200-problem CF progressive curriculum import',
              createdById: admin?.id ?? null,
              publishedById: admin?.id ?? null,
              publishedAt: new Date(),
              slots: {
                create: desiredProblemIds.map((problemId, index) => ({
                  slotOrder: index + 1,
                  problemId,
                })),
              },
            },
          });

          await tx.level.update({
            where: { id: levelId },
            data: {
              difficulty: levelDifficulty,
              isPublished: true,
              publishedRevisionId: revision.id,
              draftRevisionId: null,
            },
          });
        },
        { maxWait: 10000, timeout: 15000 },
      );
    };

    for (let start = 1; start <= 100; start += 10) {
      const batch: Promise<void>[] = [];
      for (let ln = start; ln < start + 10 && ln <= 100; ln += 1) {
        batch.push(publishLevel(ln));
      }
      await Promise.all(batch);
    }

    await prisma.problemImportBatch.create({
      data: {
        uploadedById: admin?.id ?? null,
        fileName: 'codeforces-200.csv + leetcode-672.csv',
        format: ImportSourceFormat.CSV,
        status: ImportBatchStatus.COMMITTED,
        totalRows: 872,
        validRows: allProblems.length,
        invalidRows: 0,
        duplicateRows: 872 - allProblems.length,
        importedCount: allProblems.length,
        skippedCount: 0,
        warningCount: 0,
        previewJson: {
          levelsPublished: 100,
          totalSlots: assignments.length,
          world1CodeforcesCount: 0,
        },
        errorReportJson: [],
        committedAt: new Date(),
      },
    });

    await prisma.adminAuditLog.create({
      data: {
        actorId: admin?.id ?? null,
        action: 'CURRICULUM_CURATED_IMPORT',
        entityType: 'LEVEL_CATALOG',
        entityId: 'levels-1-100',
        summary: `Imported ${allProblems.length} curated LC/CF problems and published 600 slots across Levels 1-100 (0 CF in Levels 1-20).`,
      },
    });

    console.info(
      `Successfully imported ${allProblems.length} unique problems and published all 100 levels (600 problem slots)!`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  const verifyOnly = process.argv.includes('--verify-only');
  const dataDir = path.resolve(__dirname, '../../prisma/data');
  const { allProblems, cfProblems, lcByPattern, lcUniqueFree } = await loadCuratedDatasets(dataDir);
  const assignments = buildCurriculumPlan(cfProblems, lcByPattern, lcUniqueFree);

  summarizePlan(assignments);

  // Strict invariants check before touching any database
  const world1Cf = assignments.filter(
    (a) => a.levelNumber <= 20 && a.problem.platform === Platform.CODEFORCES,
  );
  if (world1Cf.length > 0) {
    throw new Error(`Invariant failed: found ${world1Cf.length} CF problems in Levels 1-20`);
  }
  if (assignments.length !== 600) {
    throw new Error(`Invariant failed: expected 600 assignments, got ${assignments.length}`);
  }

  console.info(
    `Loaded ${allProblems.length} unique catalog problems (${cfProblems.length} CF, ${allProblems.length - cfProblems.length} LC).`,
  );

  if (verifyOnly) {
    console.info('--verify-only set: skipping database writes.');
    return;
  }

  await applyToDatabase(allProblems, assignments);
}

main().catch((err) => {
  console.error('Curriculum import failed:', err);
  process.exit(1);
});
